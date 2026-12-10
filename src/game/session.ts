import { Sfx } from '../audio/sfx';
import { VoiceAudio } from '../audio/voiceAudio';
import type { ExplorerSim } from '../core/explorer';
import type { Grapple } from '../core/grapple';
import type { TenderSim } from '../core/tender';
import { getItemDef } from '../core/items';
import { SAVE_KEY, clearSave, loadGame, saveGame, type LoadResult, type SaveStorage } from '../core/save';
import { WorldStore, createInitialState } from '../core/state';
import { VoiceDirector } from '../core/voice/director';
import { SPEAKERS, VOICE_LINES } from '../core/voice/lines';
import type { Viewport } from '../core/viewport';
import { ensureSafePosition } from '../core/safety';
import type { CloakId } from '../core/identity';
import { DeathCard, type DeathCardInfo } from '../ui/deathCard';
import { EndCard } from '../ui/endCard';
import { Hud } from '../ui/hud';
import { OverlookView } from '../ui/overlook';
import { loadPrefs, savePrefs, type Prefs } from '../ui/prefs';
import { TitleScreen } from '../ui/title';
import { WorldLabels } from '../ui/worldLabels';
import { TalkController } from './talk';

/** Said once when this browser will not keep a save. */
export const UNSAVED_NOTICE = 'Progress will not be saved in this browser.';

/** Read-only views of far bank state the room scene publishes for the debug hook. */
export interface FarBankDebug {
  /** The turning boom: its angle, and how long the line from the explorer to `to` stays clear of it, ms. */
  sweep(to: { x: number; y: number }): { angle: number; clearMs: number };
  /** The allied tender on the far bank, if it is here. */
  companion(): { x: number; y: number; riding: boolean; walking: boolean; carries: number; gap: number | null } | null;
  /** Times the boom knocked the explorer back. */
  knockbacks(): number;
}

/**
 * Everything that outlives a room scene: world state, saving, voice playback,
 * pause and the HUD. Scenes hold a reference and stay thin.
 */
export class GameSession {
  readonly store: WorldStore;
  readonly director = new VoiceDirector(VOICE_LINES);
  readonly audio = new VoiceAudio();
  readonly sfx = new Sfx(() => this.audio.context);
  readonly hud: Hud;
  readonly loadResult: LoadResult;

  readonly talk: TalkController;
  private readonly endCard: EndCard;
  private readonly overlook: OverlookView;
  private readonly deathCard: DeathCard;
  private readonly title: TitleScreen;
  private prefs: Prefs;
  private unsavedWarned = false;
  /** Work that waits for play to begin (the title screen is up). */
  private readonly playWaiters = new Set<() => void>();
  /** A game is under way in this session (so the title can offer Continue even without a save). */
  private inProgress = false;
  private onOverlookClosed: (() => void) | null = null;
  private onDeathCardClosed: (() => void) | null = null;
  /** Name tags over things in the room (markers of the fallen). */
  readonly labels: WorldLabels;
  /**
   * During the death beat the world has already moved on to the successor
   * (saved as one step); the HUD keeps showing the one who fell until the
   * card is read.
   */
  private hudFrozen = false;

  /** Voice clock in ms. Advances only while the room scene runs, so pause holds lines. */
  private voiceClock = 0;
  private pausedFlag = false;
  private pauseListeners = new Set<(paused: boolean) => void>();
  private newGameListeners = new Set<() => void>();
  private triggerListeners = new Set<(trigger: string) => void>();

  /** Live data the room scene publishes for the debug hook. */
  explorer: ExplorerSim | null = null;
  tender: TenderSim | null = null;
  /** The camp's bridge works, while the camp is the room. */
  works: { readonly playing: string | null } | null = null;
  grapple: Grapple | null = null;
  farbank: FarBankDebug | null = null;
  prompt: string | null = null;
  transitioning = false;
  viewport: Viewport | null = null;
  lastRoomTitle: string | null = null;

  constructor(
    hudRoot: HTMLElement,
    private readonly storage: SaveStorage | null,
    options: { fresh: boolean; skipTitle?: boolean },
  ) {
    this.prefs = loadPrefs(storage);
    this.audio.muted = !this.prefs.sound;
    this.sfx.muted = !this.prefs.sound;
    this.hud = new Hud(hudRoot, {
      onResume: () => this.setPaused(false),
      onToggleSound: () => this.setSound(!this.prefs.sound),
      onQuitToTitle: () => this.quitToTitle(),
    });
    this.hud.setSound(this.prefs.sound);
    this.title = new TitleScreen(this.hud.element, {
      onContinue: () => this.closeTitle(),
      onNewGame: () => {
        this.newGame();
        this.closeTitle();
      },
      onToggleSound: () => this.setSound(!this.prefs.sound),
    });

    this.loadResult = options.fresh || !storage ? { ok: false, reason: 'empty' } : loadGame(storage);
    if (!this.loadResult.ok && this.loadResult.reason !== 'empty' && storage) {
      // Keep an unreadable save aside instead of silently overwriting it later.
      const raw = storage.getItem(SAVE_KEY);
      if (raw !== null) storage.setItem(`${SAVE_KEY}.unreadable`, raw);
    }
    const initial = this.loadResult.ok ? this.loadResult.state : createInitialState();
    // A reload restores a safe position (never over water or inside a solid).
    ensureSafePosition(initial);
    this.store = new WorldStore(initial);
    this.store.subscribe(() => this.refreshCarrying());
    this.refreshCarrying();

    this.talk = new TalkController(
      {
        store: this.store,
        save: () => this.save(),
        holdVoice: () => {
          this.director.hold(this.voiceClock);
          this.audio.stop();
          this.hud.hideSubtitle();
        },
        releaseVoice: () => this.director.release(this.voiceClock),
        speak: (line) => {
          this.store.update((s) => {
            s.voicePlayed[line.id] = (s.voicePlayed[line.id] ?? 0) + 1;
          });
          this.audio.play(line);
        },
        stopVoice: () => this.audio.stop(),
      },
      this.hud.element,
    );
    this.talk.onOpenChange((open) => {
      this.hud.setTalking(open);
      if (open) {
        this.prompt = null;
        this.hud.setPrompt(null);
      }
    });
    this.endCard = new EndCard(this.hud.element, {
      onKeepExploring: () => this.closeEndCard(),
      onNewGame: () => this.newGame(),
    });
    this.overlook = new OverlookView(this.hud.element, () => this.closeModal(() => this.onOverlookClosed));
    this.deathCard = new DeathCard(this.hud.element, () => this.closeModal(() => this.onDeathCardClosed));
    this.labels = new WorldLabels(this.hud.element);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerdown', this.unlockAudio);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.inProgress = this.loadResult.ok;
    if (!options.skipTitle && !options.fresh) this.openTitle();
    if (!storage) this.noticeUnsaved();
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  /** The world is stopped: the title, the pause menu, the end card, the overlook or the death card is up. */
  get halted(): boolean {
    return this.pausedFlag || this.modalOpen;
  }

  private get modalOpen(): boolean {
    return this.title.open || this.endCard.open || this.overlook.open || this.deathCard.open;
  }

  get titleOpen(): boolean {
    return this.title.open;
  }

  get soundOn(): boolean {
    return this.prefs.sound;
  }

  /** Sound on or off for effects and voice tones; remembered apart from the save. */
  setSound(on: boolean): void {
    this.prefs = { ...this.prefs, sound: on };
    this.audio.muted = !on;
    this.sfx.muted = !on;
    if (!on) this.audio.stop();
    this.hud.setSound(on);
    this.title.setSound(on);
    savePrefs(this.storage, this.prefs);
  }

  /** Whether the title should offer Continue: a save exists, or a game is under way here. */
  private canContinue(): boolean {
    if (this.storage) {
      try {
        return loadGame(this.storage).ok;
      } catch {
        return this.inProgress;
      }
    }
    return this.inProgress;
  }

  openTitle(): void {
    if (this.title.open) return;
    const wasHalted = this.halted;
    this.hud.hideFound();
    this.title.show(this.canContinue(), this.prefs.sound);
    if (!wasHalted) this.notifyHalted();
  }

  private closeTitle(): void {
    if (!this.title.open) return;
    this.title.hide();
    this.inProgress = true;
    // Audio may only start after a gesture; the click or key that got here is one.
    this.audio.unlock();
    if (!this.halted) this.notifyHalted();
    for (const run of [...this.playWaiters]) {
      this.playWaiters.delete(run);
      run();
    }
  }

  /** Run `fn` when play begins: now, or once the title screen is closed. Returns a canceller. */
  whenPlaying(fn: () => void): () => void {
    if (!this.title.open) {
      fn();
      return () => {};
    }
    this.playWaiters.add(fn);
    return () => this.playWaiters.delete(fn);
  }

  /** From the pause menu back to the title: save, stop what is playing, keep the world as it is. */
  quitToTitle(): void {
    this.save();
    this.talk.close();
    this.cutVoice();
    this.hud.setCue(null);
    this.hud.setPrompt(null);
    this.prompt = null;
    // The title goes up while the world is still stopped by the menu, so it never runs in between.
    this.openTitle();
    this.pausedFlag = false;
    this.hud.setPaused(false);
  }

  /** The explorer leaves the room: lines that belong to its places go quiet. */
  leaveRoom(): void {
    const ended = this.director.leaveRoom(this.voiceClock);
    if (ended) {
      this.audio.stop();
      this.hud.hideSubtitle();
    }
  }

  /** Tell the player once that nothing will be kept. */
  private noticeUnsaved(): void {
    if (this.unsavedWarned) return;
    this.unsavedWarned = true;
    if (this.title.open) this.title.setNote(UNSAVED_NOTICE);
    else this.hud.showNotice(UNSAVED_NOTICE);
  }

  get endCardOpen(): boolean {
    return this.endCard.open;
  }

  get overlookOpen(): boolean {
    return this.overlook.open;
  }

  get deathCardOpen(): boolean {
    return this.deathCard.open;
  }

  /** The overlook illustration, over a stopped world; any key returns to play. */
  showOverlook(cloak: CloakId, onClose: () => void): void {
    if (this.modalOpen) return;
    const wasHalted = this.halted;
    this.onOverlookClosed = onClose;
    this.cutVoice();
    this.hud.hideFound();
    this.overlook.show(cloak);
    if (!wasHalted) this.notifyHalted();
  }

  /** The death card, naming the one who fell; any key goes on as the successor. */
  showDeathCard(info: DeathCardInfo, onClose: () => void): void {
    if (this.modalOpen) return;
    const wasHalted = this.halted;
    this.onDeathCardClosed = onClose;
    this.cutVoice();
    this.hud.hideFound();
    this.deathCard.show(info);
    if (!wasHalted) this.notifyHalted();
  }

  private closeModal(take: () => (() => void) | null): void {
    const done = take();
    this.onOverlookClosed = null;
    this.onDeathCardClosed = null;
    if (!this.halted) this.notifyHalted();
    done?.();
  }

  /** Hold the HUD's health and carrying as they are (the death beat). */
  freezeHud(frozen: boolean): void {
    this.hudFrozen = frozen;
    if (!frozen) this.refreshCarrying();
  }

  get voiceTime(): number {
    return this.voiceClock;
  }

  /** Send a trigger (zone:, event:) to the voice director and to room features. */
  emit(trigger: string): void {
    this.director.trigger(trigger, this.store.get(), this.voiceClock);
    for (const listener of this.triggerListeners) listener(trigger);
  }

  /** Stop the line playing and drop queued ones (the world just changed under them). */
  cutVoice(): void {
    this.director.hold(this.voiceClock);
    this.director.release(this.voiceClock);
    this.audio.stop();
    this.hud.hideSubtitle();
  }

  onTrigger(listener: (trigger: string) => void): () => void {
    this.triggerListeners.add(listener);
    return () => this.triggerListeners.delete(listener);
  }

  /** The end card, over a stopped world. Play continues after it. */
  showEndCard(summary: readonly string[]): void {
    if (this.endCard.open) return;
    const wasHalted = this.halted;
    this.hud.hideFound();
    this.endCard.show(summary);
    if (!wasHalted) this.notifyHalted();
  }

  private closeEndCard(): void {
    if (!this.endCard.open) return;
    this.endCard.hide();
    if (!this.halted) this.notifyHalted();
  }

  private notifyHalted(): void {
    for (const listener of this.pauseListeners) listener(this.halted);
  }

  /** Called every frame by the running room scene. */
  tick(dtMs: number): void {
    this.voiceClock += dtMs;
    this.talk.update(dtMs);
    const events = this.director.tick(this.voiceClock, (line) => {
      this.store.update((s) => {
        s.voicePlayed[line.id] = (s.voicePlayed[line.id] ?? 0) + 1;
      });
    });
    for (const e of events) {
      if (e.type === 'start') {
        const speaker = SPEAKERS[e.line.speaker];
        this.hud.showSubtitle(speaker.name, speaker.color, e.line.text);
        this.audio.play(e.line);
      } else {
        this.hud.hideSubtitle();
      }
    }
  }

  skipLine(): void {
    if (this.director.skip(this.voiceClock)) {
      this.audio.stop();
      this.hud.hideSubtitle();
    }
  }

  save(): void {
    if (!this.storage) return;
    try {
      saveGame(this.storage, this.store.snapshot());
    } catch {
      // Storage full or blocked: the game keeps running, and says so once.
      this.noticeUnsaved();
    }
  }

  setPaused(paused: boolean): void {
    if (paused === this.pausedFlag) return;
    // The title screen is already a stopped world with its own menu.
    if (paused && this.title.open) return;
    const wasHalted = this.halted;
    this.pausedFlag = paused;
    this.hud.setPaused(paused);
    if (this.halted !== wasHalted) this.notifyHalted();
  }

  /** Called with true when the world stops (pause or end card) and false when it runs again. */
  onPause(listener: (paused: boolean) => void): () => void {
    this.pauseListeners.add(listener);
    return () => this.pauseListeners.delete(listener);
  }

  onNewGame(listener: () => void): () => void {
    this.newGameListeners.add(listener);
    return () => this.newGameListeners.delete(listener);
  }

  newGame(): void {
    if (this.storage) clearSave(this.storage);
    this.talk.close();
    this.director.reset();
    this.audio.stop();
    this.hud.hideSubtitle();
    this.hud.setCue(null);
    this.store.replace(createInitialState());
    this.lastRoomTitle = null;
    this.endCard.hide();
    this.overlook.hide();
    this.deathCard.hide();
    this.onOverlookClosed = null;
    this.onDeathCardClosed = null;
    this.labels.clear();
    this.freezeHud(false);
    this.setPaused(false);
    this.notifyHalted();
    for (const listener of this.newGameListeners) listener();
  }

  private refreshCarrying(): void {
    if (this.hudFrozen) return;
    const state = this.store.get();
    const names = state.inventory.map((i) => getItemDef(i.defId)?.name ?? i.defId);
    this.hud.setCarrying(names);
    this.hud.setHealth(state.explorer.health, state.explorer.maxHealth);
  }

  private readonly unlockAudio = (): void => {
    this.audio.unlock();
  };

  private readonly onBlur = (): void => {
    this.setPaused(true);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.audio.unlock();
    // The title screen: its own buttons take Enter and Space; arrows move between them.
    if (this.title.open) {
      this.title.handleKey(event);
      return;
    }
    if (this.pausedFlag) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.setPaused(false);
      } else {
        this.hud.handlePauseKey(event);
      }
      return;
    }
    if (this.overlook.open) {
      this.overlook.handleKey(event);
      return;
    }
    if (this.deathCard.open) {
      this.deathCard.handleKey(event);
      return;
    }
    if (this.endCard.open) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeEndCard();
      } else {
        this.endCard.handleKey(event);
      }
      return;
    }
    if (this.talk.handleKey(event)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.setPaused(true);
    } else if (event.key === 'Enter') {
      this.skipLine();
    }
  };

  private readonly onVisibility = (): void => {
    if (document.hidden) this.setPaused(true);
  };
}

/** localStorage when the browser allows it, otherwise no saving. */
export function browserStorage(): SaveStorage | null {
  try {
    const probe = '__atr_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

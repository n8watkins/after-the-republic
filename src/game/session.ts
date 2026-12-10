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
import { EndCard } from '../ui/endCard';
import { Hud } from '../ui/hud';
import { TalkController } from './talk';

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
  prompt: string | null = null;
  transitioning = false;
  viewport: Viewport | null = null;
  lastRoomTitle: string | null = null;

  constructor(
    hudRoot: HTMLElement,
    private readonly storage: SaveStorage | null,
    options: { fresh: boolean },
  ) {
    this.hud = new Hud(hudRoot, {
      onResume: () => this.setPaused(false),
      onNewGame: () => this.newGame(),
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

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerdown', this.unlockAudio);
    window.addEventListener('blur', this.onBlur);
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  /** The world is stopped: the pause menu or the end card is up. */
  get halted(): boolean {
    return this.pausedFlag || this.endCard.open;
  }

  get endCardOpen(): boolean {
    return this.endCard.open;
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
  showEndCard(summary: string): void {
    if (this.endCard.open) return;
    const wasHalted = this.halted;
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
      /* Storage full or blocked: the game keeps running without saving. */
    }
  }

  setPaused(paused: boolean): void {
    if (paused === this.pausedFlag) return;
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
    this.setPaused(false);
    this.notifyHalted();
    for (const listener of this.newGameListeners) listener();
  }

  private refreshCarrying(): void {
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
    if (!this.pausedFlag && this.endCard.open) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeEndCard();
      } else {
        this.endCard.handleKey(event);
      }
      return;
    }
    if (!this.pausedFlag && this.talk.handleKey(event)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.setPaused(!this.pausedFlag);
    } else if (event.key === 'Enter' && !this.pausedFlag) {
      this.skipLine();
    }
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

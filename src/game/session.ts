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
import { Hud } from '../ui/hud';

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

  /** Voice clock in ms. Advances only while the room scene runs, so pause holds lines. */
  private voiceClock = 0;
  private pausedFlag = false;
  private pauseListeners = new Set<(paused: boolean) => void>();
  private newGameListeners = new Set<() => void>();

  /** Live data the room scene publishes for the debug hook. */
  explorer: ExplorerSim | null = null;
  tender: TenderSim | null = null;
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
    this.store = new WorldStore(this.loadResult.ok ? this.loadResult.state : createInitialState());
    this.store.subscribe(() => this.refreshCarrying());
    this.refreshCarrying();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerdown', this.unlockAudio);
    window.addEventListener('blur', this.onBlur);
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  get voiceTime(): number {
    return this.voiceClock;
  }

  /** Send a trigger (zone:, interact:, event:) to the voice director. */
  emit(trigger: string): void {
    this.director.trigger(trigger, this.store.get(), this.voiceClock);
  }

  /** Called every frame by the running room scene. */
  tick(dtMs: number): void {
    this.voiceClock += dtMs;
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
    this.pausedFlag = paused;
    this.hud.setPaused(paused);
    for (const listener of this.pauseListeners) listener(paused);
  }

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
    this.director.reset();
    this.audio.stop();
    this.hud.hideSubtitle();
    this.store.replace(createInitialState());
    this.lastRoomTitle = null;
    this.setPaused(false);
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

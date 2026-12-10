import type Phaser from 'phaser';
import { isInvulnerable } from '../core/explorer';
import type { WorldState } from '../core/state';
import type { GameSession } from './session';

/**
 * Read-only view of the running game for automated tests and bug reports:
 * window.__atr. It never changes game state.
 */
export interface DebugHook {
  ready: boolean;
  state(): WorldState;
  explorer(): {
    x: number;
    y: number;
    facing: string;
    moving: boolean;
    dodging: boolean;
    invulnerable: boolean;
    attacking: boolean;
    attackAngle: number | null;
    dodges: number;
    attacks: number;
    lastAttackAngle: number | null;
  } | null;
  subtitle(): { speaker: string; text: string } | null;
  tones(): { lineId: string; speaker: string; kind: string }[];
  prompt(): string | null;
  paused(): boolean;
  transitioning(): boolean;
  /** Whether the room scene is updating (false while paused). */
  sceneRunning(): boolean;
  viewport(): { width: number; height: number; cssZoom: number; deviceZoom: number } | null;
  /** Window (client) coordinates of a room point, for aiming the mouse. */
  roomToClient(x: number, y: number): { x: number; y: number } | null;
}

declare global {
  interface Window {
    __atr?: DebugHook;
  }
}

export function installDebugHook(session: GameSession, game: Phaser.Game): DebugHook {
  const hook: DebugHook = {
    ready: false,
    state: () => session.store.snapshot(),
    explorer: () => {
      const s = session.explorer;
      if (!s) return null;
      return {
        x: s.x,
        y: s.y,
        facing: s.facing,
        moving: s.moving,
        dodging: s.dodge !== null,
        invulnerable: isInvulnerable(s),
        attacking: s.attack !== null,
        attackAngle: s.attack?.angle ?? null,
        dodges: s.dodges,
        attacks: s.attacks,
        lastAttackAngle: s.lastAttackAngle,
      };
    },
    subtitle: () => {
      const current = session.director.current;
      return current ? { speaker: current.line.speaker, text: current.line.text } : null;
    },
    tones: () => session.audio.played.map((r) => ({ lineId: r.lineId, speaker: r.speaker, kind: r.kind })),
    prompt: () => session.prompt,
    paused: () => session.paused,
    transitioning: () => session.transitioning,
    sceneRunning: () => game.scene.isActive('room'),
    viewport: () => (session.viewport ? { ...session.viewport } : null),
    roomToClient: (x, y) => {
      const scene = game.scene.getScene('room');
      const v = session.viewport;
      if (!scene || !v) return null;
      const cam = scene.cameras.main;
      const rect = game.canvas.getBoundingClientRect();
      return { x: rect.left + (x - cam.worldView.x) * v.cssZoom, y: rect.top + (y - cam.worldView.y) * v.cssZoom };
    },
  };
  window.__atr = hook;
  return hook;
}

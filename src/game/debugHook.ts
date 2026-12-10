import type Phaser from 'phaser';
import { isInvulnerable } from '../core/explorer';
import { slabRect, slabWalkable, slackOpen } from '../core/tender';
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
    knockedBack: boolean;
    hurts: number;
  } | null;
  /** The cable tender in this room, if any. */
  tender(): {
    mode: string;
    phase: string;
    health: number;
    warned: boolean;
    warning: boolean;
    facing: number;
    drift: number;
    slab: { x: number; y: number; w: number; h: number };
    slabWalkable: boolean;
    spool: { phase: string; x: number; y: number; anchorId: string | null };
    lane: { fromX: number; fromY: number; dirX: number; dirY: number; length: number; blocked: boolean } | null;
    launches: number;
    hitsTaken: number;
    home: { x: number; y: number };
    offered: boolean;
    slackOpen: boolean;
    slackOffers: number;
    slabHeld: boolean;
    nudges: number;
  } | null;
  /** The open conversation, if any. */
  talk(): { id: string; speaker: string | null; mood: string; text: string; revealed: boolean; choices: string[]; focus: number } | null;
  /** The large on-screen cue (the slack interval), if shown. */
  cue(): string | null;
  endCardOpen(): boolean;
  titleOpen(): boolean;
  soundOn(): boolean;
  overlookOpen(): boolean;
  deathCardOpen(): boolean;
  /** Name tags shown over markers of the fallen. */
  labels(): string[];
  /** The far bank's turning boom: its angle, and how long a line from the explorer to (x, y) stays clear, ms. */
  sweep(x: number, y: number): { angle: number; clearMs: number } | null;
  /** The allied tender on the far bank. */
  companion(): { x: number; y: number; riding: boolean; walking: boolean; carries: number; gap: number | null } | null;
  /** Times the boom knocked the explorer back, in this visit to the far bank. */
  knockbacks(): number;
  /** The camp's short scene playing now: 'salvage', 'alliance' or null. */
  campScene(): string | null;
  /** The explorer's own spool. */
  spool(): { phase: string; x: number; y: number; anchorId: string | null; crossings: number; launches: number } | null;
  /** Names of recent sound effects, oldest first. */
  sfx(): string[];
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
        knockedBack: s.knockback !== null,
        hurts: s.hurts,
      };
    },
    tender: () => {
      const t = session.tender;
      if (!t) return null;
      return {
        mode: t.mode,
        phase: t.phase,
        health: t.health,
        warned: t.warned,
        warning: t.warnMs > 0,
        facing: t.facing,
        drift: t.drift,
        slab: slabRect(t),
        slabWalkable: slabWalkable(t),
        spool: { phase: t.spool.phase, x: t.spool.tip.x, y: t.spool.tip.y, anchorId: t.spool.anchorId },
        lane: t.lane
          ? {
              fromX: t.lane.from.x,
              fromY: t.lane.from.y,
              dirX: t.lane.dir.x,
              dirY: t.lane.dir.y,
              length: t.lane.length,
              blocked: t.lane.blocked,
            }
          : null,
        launches: t.launches,
        hitsTaken: t.hitsTaken,
        home: { ...t.setup.home },
        offered: t.offered,
        slackOpen: slackOpen(t),
        slackOffers: t.slackOffers,
        slabHeld: t.slabHeld,
        nudges: t.nudges,
      };
    },
    talk: () => session.talk.view,
    cue: () => {
      const el = document.querySelector<HTMLElement>('#hud .cue');
      return el && !el.hidden ? (el.querySelector('.cue-label')?.textContent ?? '') : null;
    },
    endCardOpen: () => session.endCardOpen,
    titleOpen: () => session.titleOpen,
    soundOn: () => session.soundOn,
    overlookOpen: () => session.overlookOpen,
    deathCardOpen: () => session.deathCardOpen,
    labels: () => [...document.querySelectorAll('#hud .world-label-text')].map((el) => el.textContent ?? ''),
    sweep: (x, y) => session.farbank?.sweep({ x, y }) ?? null,
    companion: () => session.farbank?.companion() ?? null,
    knockbacks: () => session.farbank?.knockbacks() ?? 0,
    campScene: () => session.works?.playing ?? null,
    spool: () => {
      const g = session.grapple;
      if (!g) return null;
      return {
        phase: g.spool.phase,
        x: g.spool.tip.x,
        y: g.spool.tip.y,
        anchorId: g.spool.anchorId,
        crossings: g.crossings,
        launches: g.spool.launches,
      };
    },
    sfx: () => session.sfx.played.map((r) => r.name),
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

import { createExplorerSim, type ExplorerSim } from './explorer';
import { distance, type Rect, type Vec } from './geometry';
import { createGrapple, fireGrapple, stepGrapple, type Grapple, type GrappleEvent } from './grapple';
import { regionAt } from './death';
import type { CarryInteractable, RoomDef } from './rooms/types';
import { SPOOL, type Anchor } from './spool';

/**
 * The alliance route over the far bank. The allied tender travels the far
 * bank by its own cable run along the north wall and keeps to the ledge the
 * explorer is on. Asked at a gap, it takes the explorer in front of its
 * arch, fires its own line at a run post across, and reels the two of them
 * over: the same spool and the same reel as the explorer's own crossings
 * (src/core/grapple.ts), with the tender as the one holding the spool.
 */
export const CARRY = {
  /** The explorer rides this far in front of (south of) the tender's feet. */
  seat: 12,
  /** Walking speed along a ledge to the station nearest the explorer, px/s. */
  walkSpeed: 90,
  /** Stepping onto the tender before it fires, ms. */
  boardMs: 380,
  /** Being set down on the far side, ms. */
  setDownMs: 320,
} as const;

export type RidePhase = 'board' | 'ride' | 'set-down';

export interface Ride {
  phase: RidePhase;
  phaseMs: number;
  /** Where the explorer stood when they asked. */
  from: Vec;
  gap: number;
  post: Anchor;
  grapple: Grapple;
  /** The tender's feet as the reel moves them. */
  holder: ExplorerSim;
}

export interface Companion {
  /** The tender's feet. */
  at: Vec;
  /** 1 faces east, -1 west. */
  facing: 1 | -1;
  walking: boolean;
  ride: Ride | null;
  /** Crossings made, for tests and the debug hook. */
  carries: number;
}

export type CarryEvent =
  | { type: 'boarded'; gap: number }
  | { type: 'set-down'; gap: number }
  | { type: 'spool'; event: GrappleEvent };

function carries(room: RoomDef): CarryInteractable[] {
  return room.interactables.filter((i): i is CarryInteractable => i.kind === 'carry');
}

/** The tender's station on the explorer's ledge that is nearest them, if any. */
export function nearestStation(room: RoomDef, ex: Vec): CarryInteractable | null {
  const ledge = regionAt(room.id, ex)?.id;
  let best: CarryInteractable | null = null;
  let bestD = Infinity;
  for (const c of carries(room)) {
    if (regionAt(room.id, c.station)?.id !== ledge) continue;
    const d = distance(c, ex);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** On arriving (or a reload), the tender is already at the station nearest the explorer. */
export function createCompanion(room: RoomDef, ex: Vec): Companion {
  const station = nearestStation(room, ex) ?? carries(room)[0];
  const at = station ? { ...station.station } : { x: ex.x, y: ex.y };
  return { at, facing: station && station.station.x > ex.x ? -1 : 1, walking: false, ride: null, carries: 0 };
}

/** Whether the tender is at this lift's station and free to take the explorer. */
export function readyAt(c: Companion, i: CarryInteractable): boolean {
  return c.ride === null && distance(c.at, i.station) < 1;
}

/** Walk along the ledge to the station nearest the explorer. */
export function stepCompanion(c: Companion, room: RoomDef, ex: Vec, dtMs: number): void {
  if (c.ride) return;
  const station = nearestStation(room, ex);
  c.walking = false;
  if (!station) return;
  const d = distance(c.at, station.station);
  if (d < 1) {
    c.at = { ...station.station };
    // Face the gap this station crosses.
    const post = room.runPosts?.find((p) => p.id === station.post);
    if (post) c.facing = post.x > c.at.x ? 1 : -1;
    return;
  }
  const stepLen = Math.min(d, (CARRY.walkSpeed * dtMs) / 1000);
  c.facing = station.station.x > c.at.x ? 1 : -1;
  c.at = { x: c.at.x + ((station.station.x - c.at.x) / d) * stepLen, y: c.at.y + ((station.station.y - c.at.y) / d) * stepLen };
  c.walking = true;
}

/** Asked at a lift: start the crossing if the tender is there. */
export function startRide(c: Companion, room: RoomDef, i: CarryInteractable, ex: Vec): boolean {
  if (!readyAt(c, i)) return false;
  const post = room.runPosts?.find((p) => p.id === i.post);
  if (!post) return false;
  c.facing = post.x > c.at.x ? 1 : -1;
  c.ride = {
    phase: 'board',
    phaseMs: 0,
    from: { x: ex.x, y: ex.y },
    gap: i.gap,
    post,
    grapple: createGrapple(c.at),
    holder: createExplorerSim(c.at.x, c.at.y, c.facing > 0 ? 'right' : 'left'),
  };
  return true;
}

/** Where the explorer rides, in front of the tender. */
export function seatOf(at: Vec): Vec {
  return { x: at.x, y: at.y + CARRY.seat };
}

/**
 * Advance a crossing. Moves the tender (by the reel) and the explorer with it.
 * `solids` are the room's walk solids (for the landing spot).
 */
export function stepRide(c: Companion, ex: ExplorerSim, dtMs: number, solids: readonly Rect[]): CarryEvent[] {
  const r = c.ride;
  if (!r) return [];
  const events: CarryEvent[] = [];
  r.phaseMs += dtMs;
  const seat = seatOf(c.at);
  switch (r.phase) {
    case 'board': {
      const u = Math.min(1, r.phaseMs / CARRY.boardMs);
      ex.x = r.from.x + (seat.x - r.from.x) * u;
      ex.y = r.from.y + (seat.y - r.from.y) * u;
      if (u >= 1) {
        // Its own line, at its own post: the spool's flight, latch, taut and reel.
        const aim = { x: r.post.x, y: r.post.y - SPOOL.carryHeight };
        for (const e of fireGrapple(r.grapple, r.holder, aim, [r.post], [])) events.push({ type: 'spool', event: e });
        r.phase = 'ride';
        r.phaseMs = 0;
        events.push({ type: 'boarded', gap: r.gap });
      }
      break;
    }
    case 'ride': {
      for (const e of stepGrapple(r.grapple, r.holder, dtMs, [r.post], solids)) {
        events.push({ type: 'spool', event: e });
        if (e.type === 'arrived') {
          r.phase = 'set-down';
          r.phaseMs = 0;
        }
      }
      c.at = { x: r.holder.x, y: r.holder.y };
      const s = seatOf(c.at);
      ex.x = s.x;
      ex.y = s.y;
      // A shot that somehow did not latch winds back and is fired again.
      if (r.phase === 'ride' && r.grapple.spool.phase === 'stowed') {
        r.phase = 'board';
        r.phaseMs = CARRY.boardMs;
      }
      break;
    }
    case 'set-down':
      // Let the spool wind home while the explorer steps off.
      for (const e of stepGrapple(r.grapple, r.holder, dtMs, [r.post], solids)) events.push({ type: 'spool', event: e });
      if (r.phaseMs >= CARRY.setDownMs && r.grapple.spool.phase === 'stowed') {
        c.ride = null;
        c.carries += 1;
        events.push({ type: 'set-down', gap: r.gap });
      }
      break;
  }
  ex.facing = c.facing > 0 ? 'right' : 'left';
  return events;
}

import { distance, distanceToSegment, normalize, rayRect, type Rect, type Vec } from './geometry';

/**
 * The magnetic spool. One behavior, used by the tender (its routine and its
 * attack) and by the explorer once they carry it: fire along a straight line
 * with a short travel arc, latch onto a marked anchor or strike a target or
 * stop at cover, go taut, reel, hold, and retract.
 *
 * Positions are floor points. The spool flies `SPOOL.carryHeight` px above the
 * floor plus the arc, which is what the presentation draws.
 */
export const SPOOL = {
  /** Flight speed, px/s. */
  speed: 430,
  /** Longest throw, px. Reaches a far anchor from anywhere along the water's edge. */
  range: 260,
  /** Peak of the travel arc for a full-range throw, px; shorter throws arc less. */
  arcHeight: 14,
  /** Height above the floor where the spool is carried and latches, px. */
  carryHeight: 16,
  /** How close the line has to pass to an anchor for the shot to snap onto it. */
  latchRadius: 16,
  /** The line twangs taut for this long before the reel starts. */
  tautMs: 150,
  /** Line pulled in per second while reeling, px/s. */
  reelSpeed: 250,
  /** Default speed back to the holder, px/s. */
  retractSpeed: 380,
} as const;

export interface Anchor {
  id: string;
  x: number;
  y: number;
}

/** Something the spool can strike in flight (the explorer, for the tender). */
export interface SpoolTarget {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export type SpoolPhase =
  /** Carried by its holder. */
  | 'stowed'
  | 'flying'
  /** Latched; the line has just gone tight. */
  | 'taut'
  | 'reeling'
  /** Latched and tight, not reeling. */
  | 'holding'
  /** Latched, the line sagging. */
  | 'slack'
  | 'retracting';

export type FlightEnd = 'anchor' | 'blocked' | 'range';

export interface SpoolSim {
  phase: SpoolPhase;
  phaseMs: number;
  /** The holder's floor point; the caller updates it every step. */
  mount: Vec;
  tip: Vec;
  dir: Vec;
  from: Vec;
  /** Flight length decided at launch. */
  planned: number;
  traveled: number;
  end: FlightEnd;
  anchorId: string | null;
  retractSpeed: number;
  launches: number;
}

export type SpoolEvent =
  | { type: 'launch'; dir: Vec; planned: number; end: FlightEnd }
  | { type: 'latched'; anchorId: string }
  | { type: 'taut' }
  | { type: 'reel-start' }
  | { type: 'blocked'; at: Vec }
  | { type: 'missed' }
  | { type: 'struck'; targetId: string; at: Vec; dir: Vec }
  | { type: 'stowed' };

export interface CastPlan {
  dir: Vec;
  planned: number;
  end: FlightEnd;
  anchorId: string | null;
}

export function createSpool(mount: Vec): SpoolSim {
  return {
    phase: 'stowed',
    phaseMs: 0,
    mount: { ...mount },
    tip: { ...mount },
    dir: { x: 1, y: 0 },
    from: { ...mount },
    planned: 0,
    traveled: 0,
    end: 'range',
    anchorId: null,
    retractSpeed: SPOOL.retractSpeed,
    launches: 0,
  };
}

/** Distance to the first blocker along a ray, or `range` if none. */
export function clearDistance(from: Vec, dir: Vec, range: number, blockers: readonly Rect[]): { dist: number; blocked: boolean } {
  let dist = range;
  let blocked = false;
  for (const b of blockers) {
    const t = rayRect(from, dir, b, dist);
    if (t !== null && t < dist) {
      dist = t;
      blocked = true;
    }
  }
  return { dist, blocked };
}

/**
 * Where a throw from `from` toward `toward` goes. An anchor near the line and
 * in range pulls the shot onto itself (a little aim assist), as long as
 * nothing blocks the way to it.
 */
export function planCast(
  from: Vec,
  toward: Vec,
  anchors: readonly Anchor[],
  blockers: readonly Rect[],
  range: number = SPOOL.range,
): CastPlan {
  const aimDir = normalize({ x: toward.x - from.x, y: toward.y - from.y });
  const dir = aimDir.x === 0 && aimDir.y === 0 ? { x: 1, y: 0 } : aimDir;
  const straight = clearDistance(from, dir, range, blockers);

  let best: { anchor: Anchor; dist: number } | null = null;
  for (const a of anchors) {
    const along = (a.x - from.x) * dir.x + (a.y - from.y) * dir.y;
    if (along <= 0 || along > range) continue;
    const off = distanceToSegment(a, from, { x: from.x + dir.x * range, y: from.y + dir.y * range });
    if (off > SPOOL.latchRadius) continue;
    const d = distance(from, a);
    if (d > range || (best && d >= best.dist)) continue;
    const toAnchor = normalize({ x: a.x - from.x, y: a.y - from.y });
    if (clearDistance(from, toAnchor, d, blockers).blocked) continue;
    best = { anchor: a, dist: d };
  }
  if (best) {
    return {
      dir: normalize({ x: best.anchor.x - from.x, y: best.anchor.y - from.y }),
      planned: best.dist,
      end: 'anchor',
      anchorId: best.anchor.id,
    };
  }
  return { dir, planned: straight.dist, end: straight.blocked ? 'blocked' : 'range', anchorId: null };
}

function setPhase(sim: SpoolSim, phase: SpoolPhase): void {
  sim.phase = phase;
  sim.phaseMs = 0;
}

/** Fire along a plan. Only from the holder's hand. */
export function fireSpool(sim: SpoolSim, plan: CastPlan): SpoolEvent[] {
  if (sim.phase !== 'stowed') return [];
  sim.from = { ...sim.mount };
  sim.tip = { ...sim.mount };
  sim.dir = { ...plan.dir };
  sim.planned = plan.planned;
  sim.traveled = 0;
  sim.end = plan.end;
  sim.anchorId = plan.anchorId;
  sim.launches += 1;
  setPhase(sim, 'flying');
  return [{ type: 'launch', dir: { ...plan.dir }, planned: plan.planned, end: plan.end }];
}

export interface SpoolStep {
  events: SpoolEvent[];
  /** Line pulled in this step while reeling, px. The holder decides what moves. */
  pull: number;
}

/** Advance the spool by dtMs. `mount` is where the holder holds it now. */
export function stepSpool(sim: SpoolSim, dtMs: number, mount: Vec, targets: readonly SpoolTarget[] = []): SpoolStep {
  sim.mount = { ...mount };
  sim.phaseMs += dtMs;
  const events: SpoolEvent[] = [];
  let pull = 0;

  switch (sim.phase) {
    case 'stowed':
      sim.tip = { ...mount };
      break;
    case 'flying': {
      const prev = { ...sim.tip };
      sim.traveled = Math.min(sim.planned, sim.traveled + (SPOOL.speed * dtMs) / 1000);
      sim.tip = { x: sim.from.x + sim.dir.x * sim.traveled, y: sim.from.y + sim.dir.y * sim.traveled };
      const struck = targets.find((t) => distanceToSegment(t, prev, sim.tip) <= t.radius);
      if (struck) {
        events.push({ type: 'struck', targetId: struck.id, at: { ...sim.tip }, dir: { ...sim.dir } });
        setPhase(sim, 'retracting');
        break;
      }
      if (sim.traveled >= sim.planned) {
        if (sim.end === 'anchor' && sim.anchorId) {
          events.push({ type: 'latched', anchorId: sim.anchorId }, { type: 'taut' });
          setPhase(sim, 'taut');
        } else if (sim.end === 'blocked') {
          events.push({ type: 'blocked', at: { ...sim.tip } });
          setPhase(sim, 'retracting');
        } else {
          events.push({ type: 'missed' });
          setPhase(sim, 'retracting');
        }
      }
      break;
    }
    case 'taut':
      if (sim.phaseMs >= SPOOL.tautMs) {
        setPhase(sim, 'reeling');
        events.push({ type: 'reel-start' });
      }
      break;
    case 'reeling':
      pull = (SPOOL.reelSpeed * dtMs) / 1000;
      break;
    case 'holding':
    case 'slack':
      break;
    case 'retracting': {
      const d = distance(sim.tip, mount);
      const stepLen = (sim.retractSpeed * dtMs) / 1000;
      if (d <= stepLen || d < 1) {
        sim.tip = { ...mount };
        sim.anchorId = null;
        sim.retractSpeed = SPOOL.retractSpeed;
        setPhase(sim, 'stowed');
        events.push({ type: 'stowed' });
      } else {
        sim.tip = { x: sim.tip.x + ((mount.x - sim.tip.x) / d) * stepLen, y: sim.tip.y + ((mount.y - sim.tip.y) / d) * stepLen };
      }
      break;
    }
  }
  return { events, pull };
}

export function isLatched(sim: SpoolSim): boolean {
  return sim.phase === 'taut' || sim.phase === 'reeling' || sim.phase === 'holding' || sim.phase === 'slack';
}

/** Stop reeling and hold the line tight. */
export function holdSpool(sim: SpoolSim): void {
  if (isLatched(sim)) setPhase(sim, 'holding');
}

/** Let the held line sag. */
export function slackenSpool(sim: SpoolSim): void {
  if (sim.phase === 'holding') setPhase(sim, 'slack');
}

/** Tighten a latched line again and reel. */
export function reelSpool(sim: SpoolSim): SpoolEvent[] {
  if (sim.phase !== 'holding' && sim.phase !== 'slack') return [];
  setPhase(sim, 'taut');
  return [{ type: 'taut' }];
}

/** Unlatch (or cut a flight short) and wind back to the holder. */
export function releaseSpool(sim: SpoolSim, speed: number = SPOOL.retractSpeed): void {
  if (sim.phase === 'stowed') return;
  sim.retractSpeed = speed;
  if (sim.phase !== 'retracting') setPhase(sim, 'retracting');
}

/** Latched and holding at an anchor already (restoring a saved state, no flight). */
export function latchNow(sim: SpoolSim, anchor: Anchor): void {
  sim.from = { ...sim.mount };
  sim.tip = { x: anchor.x, y: anchor.y };
  sim.anchorId = anchor.id;
  sim.dir = normalize({ x: anchor.x - sim.mount.x, y: anchor.y - sim.mount.y });
  sim.planned = distance(sim.mount, anchor);
  sim.traveled = sim.planned;
  sim.end = 'anchor';
  setPhase(sim, 'holding');
}

/** Put the spool straight back in the holder's hand (it was dropped). */
export function stowNow(sim: SpoolSim): void {
  sim.tip = { ...sim.mount };
  sim.anchorId = null;
  sim.retractSpeed = SPOOL.retractSpeed;
  setPhase(sim, 'stowed');
}

/** Height of the spool above the floor: the carry height plus the travel arc. */
export function spoolHeight(sim: SpoolSim): number {
  if (sim.phase !== 'flying' || sim.planned <= 0) return SPOOL.carryHeight;
  const u = sim.traveled / sim.planned;
  return SPOOL.carryHeight + SPOOL.arcHeight * Math.min(1, sim.planned / SPOOL.range) * Math.sin(Math.PI * u);
}

/** Whether the line between holder and spool is drawn tight (vs sagging). */
export function lineIsTight(sim: SpoolSim): boolean {
  return sim.phase === 'taut' || sim.phase === 'reeling' || sim.phase === 'holding';
}

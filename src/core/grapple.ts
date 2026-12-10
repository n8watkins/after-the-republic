import { footBox, type ExplorerSim } from './explorer';
import { distance, normalize, rectsOverlap, type Rect, type Vec } from './geometry';
import {
  SPOOL,
  createSpool,
  fireSpool,
  planCast,
  releaseSpool,
  stepSpool,
  type Anchor,
  type SpoolEvent,
  type SpoolSim,
} from './spool';

/** The explorer's use of the spool: the same spool behavior the tender has. */
export const GRAPPLE = {
  /** Stop this far short of the anchor post. */
  landOffset: 16,
} as const;

export interface Grapple {
  spool: SpoolSim;
  /** Where the reel will set the explorer down, once latched. */
  landing: Vec | null;
  crossings: number;
}

export type GrappleEvent = SpoolEvent | { type: 'arrived'; at: Vec };

export function createGrapple(at: Vec): Grapple {
  return { spool: createSpool(at), landing: null, crossings: 0 };
}

/** While the spool is out and pulling, the explorer cannot walk, dodge or swing. */
export function grappleLocks(g: Grapple): boolean {
  return g.spool.phase === 'flying' || g.spool.phase === 'taut' || g.spool.phase === 'reeling';
}

/**
 * Fire toward a point on screen. The spool flies at carry height, so the
 * aim is lowered to the floor by that much: pointing at an anchor's head
 * aims at the anchor.
 */
export function fireGrapple(
  g: Grapple,
  sim: Pick<ExplorerSim, 'x' | 'y'>,
  aimOnScreen: Vec,
  anchors: readonly Anchor[],
  blockers: readonly Rect[],
): SpoolEvent[] {
  if (g.spool.phase !== 'stowed') return [];
  g.spool.mount = { x: sim.x, y: sim.y };
  const plan = planCast({ x: sim.x, y: sim.y }, { x: aimOnScreen.x, y: aimOnScreen.y + SPOOL.carryHeight }, anchors, blockers);
  g.landing = null;
  return fireSpool(g.spool, plan);
}

/**
 * A free floor spot just short of the anchor, on the line from where the
 * explorer stood. Never in water or a wall: steps back along the line until
 * the explorer's feet fit.
 */
export function landingFor(from: Vec, anchor: Vec, solids: readonly Rect[]): Vec {
  const dir = normalize({ x: anchor.x - from.x, y: anchor.y - from.y });
  const total = distance(from, anchor);
  for (let back = GRAPPLE.landOffset; back < total; back += 2) {
    const p = { x: anchor.x - dir.x * back, y: anchor.y - dir.y * back };
    if (!solids.some((s) => rectsOverlap(footBox(p.x, p.y), s))) return p;
  }
  return { ...from };
}

/** Advance the spool; while it reels, pull the explorer along the line. */
export function stepGrapple(
  g: Grapple,
  sim: ExplorerSim,
  dtMs: number,
  anchors: readonly Anchor[],
  solids: readonly Rect[],
): GrappleEvent[] {
  const { events, pull } = stepSpool(g.spool, dtMs, { x: sim.x, y: sim.y });
  const out: GrappleEvent[] = [...events];
  for (const e of events) {
    if (e.type !== 'latched') continue;
    const anchor = anchors.find((a) => a.id === e.anchorId);
    if (anchor) g.landing = landingFor(g.spool.from, anchor, solids);
    sim.facing = Math.abs(g.spool.dir.x) >= Math.abs(g.spool.dir.y) ? (g.spool.dir.x < 0 ? 'left' : 'right') : g.spool.dir.y < 0 ? 'up' : 'down';
  }
  if (g.spool.phase === 'reeling' && g.landing) {
    const d = distance(sim, g.landing);
    if (d <= pull || d < 0.5) {
      sim.x = g.landing.x;
      sim.y = g.landing.y;
      out.push({ type: 'arrived', at: { ...g.landing } });
      g.landing = null;
      g.crossings += 1;
      releaseSpool(g.spool);
    } else {
      sim.x += ((g.landing.x - sim.x) / d) * pull;
      sim.y += ((g.landing.y - sim.y) / d) * pull;
    }
  } else if (g.spool.phase === 'reeling') {
    releaseSpool(g.spool);
  }
  return out;
}

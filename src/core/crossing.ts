import { FOOT, footBox } from './explorer';
import { rectsOverlap, subtractRect, type Rect, type Vec } from './geometry';
import { isGapKind, type Collider } from './rooms/types';

/**
 * What the explorer's feet collide with: the room's colliders, with a held
 * slab cut out of the water, plus any extra solids (the tender's body).
 */
export function walkSolids(colliders: readonly Collider[], slab: Rect | null, extra: readonly Rect[] = []): Rect[] {
  const out: Rect[] = [];
  for (const c of colliders) {
    if (c.kind === 'water' && slab) out.push(...subtractRect(c, slab));
    else out.push(c);
  }
  out.push(...extra);
  return out;
}

/** What stops a flying spool: walls, cover and props, but not gaps (water, drops) or the anchors it latches onto. */
export function spoolBlockers(colliders: readonly Collider[], anchorIds: readonly string[], extra: readonly Rect[] = []): Rect[] {
  return [...colliders.filter((c) => !isGapKind(c.kind) && !anchorIds.includes(c.id)), ...extra];
}

/** The gap (water or drop) the explorer's feet are over, if any. */
export function gapUnder(pos: Vec, colliders: readonly Collider[]): Collider | null {
  const box = footBox(pos.x, pos.y);
  return colliders.find((c) => isGapKind(c.kind) && rectsOverlap(box, c)) ?? null;
}

/** The water collider the explorer's feet are over, if any. */
export function waterUnder(pos: Vec, colliders: readonly Collider[]): Collider | null {
  const box = footBox(pos.x, pos.y);
  return colliders.find((c) => c.kind === 'water' && rectsOverlap(box, c)) ?? null;
}

/** The closest dry spot on either bank of a channel, at the same height. */
export function nearestBank(pos: Vec, water: Rect): Vec {
  const west = water.x - FOOT.w / 2 - 1;
  const east = water.x + water.w + FOOT.w / 2 + 1;
  return { x: pos.x - west <= east - pos.x ? west : east, y: pos.y };
}

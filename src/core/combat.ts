import { closestPointInRect, type Rect, type Vec } from './geometry';

/** A pry bar swing, as returned by attackArc(). */
export interface SwingArc {
  x: number;
  y: number;
  angle: number;
  reach: number;
  halfArc: number;
}

function angleBetween(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

/**
 * Does the swing reach the box? The nearest point of the box must be within
 * reach and inside the arc (or the box's center must be inside the arc, for
 * boxes wider than the swing).
 */
export function swingHitsRect(arc: SwingArc, box: Rect): boolean {
  const origin: Vec = { x: arc.x, y: arc.y };
  const near = closestPointInRect(origin, box);
  const d = Math.hypot(near.x - origin.x, near.y - origin.y);
  if (d > arc.reach) return false;
  if (d < 0.5) return true;
  const toNear = Math.atan2(near.y - origin.y, near.x - origin.x);
  if (angleBetween(toNear, arc.angle) <= arc.halfArc) return true;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return angleBetween(Math.atan2(cy - origin.y, cx - origin.x), arc.angle) <= arc.halfArc;
}

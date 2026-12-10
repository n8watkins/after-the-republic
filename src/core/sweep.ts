import { distanceToSegment, type Vec } from './geometry';

/**
 * The far bank's third gap is timed against moving machinery: a long boom on
 * a capstan in the water, turning at a steady rate, its tip lamp lit. When it
 * swings through the line between the explorer and the far anchor it knocks a
 * flying spool aside (time lost) or knocks a reeling explorer back to the
 * ledge they fired from (one point of health). It never reaches the ledges,
 * so standing and waiting is always safe. Engine-free and driven by the
 * caller's clock, so it is unit-tested and reads the same muted.
 */
export interface Sweep {
  /** Capstan center, a floor point in the water. */
  hub: Vec;
  /** Boom length from the hub, px. */
  length: number;
  /** One full turn, ms. */
  periodMs: number;
  /** Angle at time 0, radians (0 points east; positive turns clockwise on screen). */
  phase0: number;
}

export const SWEEP: Sweep = {
  hub: { x: 824, y: 283 },
  length: 52,
  periodMs: 4800,
  phase0: -Math.PI / 2,
};

/** Half the width of what the boom strikes: the explorer's body, or a taut line. */
export const SWEEP_PAD = 6;

export function sweepAngle(s: Sweep, tMs: number): number {
  return s.phase0 + (2 * Math.PI * tMs) / s.periodMs;
}

/** The boom's segment, hub to tip, at a time. */
export function boomAt(s: Sweep, tMs: number): [Vec, Vec] {
  const a = sweepAngle(s, tMs);
  return [{ ...s.hub }, { x: s.hub.x + Math.cos(a) * s.length, y: s.hub.y + Math.sin(a) * s.length }];
}

function cross(o: Vec, a: Vec, b: Vec): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

export function segmentsIntersect(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function segmentDistance(a: Vec, b: Vec, c: Vec, d: Vec): number {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b));
}

/** Whether the boom is on the segment a-b now (within `pad` of it). */
export function boomCrosses(s: Sweep, tMs: number, a: Vec, b: Vec, pad = SWEEP_PAD): boolean {
  const [h, tip] = boomAt(s, tMs);
  return segmentDistance(h, tip, a, b) <= pad;
}

/**
 * How long from now the line a-b stays clear of the boom, ms (0 if it is on
 * the line now; the full period if it never comes round to it).
 */
export function clearFor(s: Sweep, tMs: number, a: Vec, b: Vec, stepMs = 20): number {
  for (let dt = 0; dt < s.periodMs; dt += stepMs) {
    if (boomCrosses(s, tMs + dt, a, b)) return dt;
  }
  return s.periodMs;
}

/** Axis-aligned rectangle in room pixels. x,y is the top-left corner. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Vec {
  x: number;
  y: number;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInRect(p: Vec, r: Rect): boolean {
  return p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
}

export function rectCenter(r: Rect): Vec {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Normalize a direction; returns {0,0} for a zero vector. */
export function normalize(v: Vec): Vec {
  const len = Math.hypot(v.x, v.y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

/** Closest point of a rectangle to p (p itself when inside). */
export function closestPointInRect(p: Vec, r: Rect): Vec {
  return { x: Math.min(Math.max(p.x, r.x), r.x + r.w), y: Math.min(Math.max(p.y, r.y), r.y + r.h) };
}

/**
 * Distance along a ray (origin + dir * t, dir normalized) to the first point
 * inside the rectangle, or null if the ray misses it within maxDist. A ray
 * starting inside the rectangle hits at 0.
 */
export function rayRect(origin: Vec, dir: Vec, r: Rect, maxDist: number): number | null {
  let tMin = 0;
  let tMax = maxDist;
  for (const axis of ['x', 'y'] as const) {
    const o = origin[axis];
    const d = dir[axis];
    const lo = axis === 'x' ? r.x : r.y;
    const hi = lo + (axis === 'x' ? r.w : r.h);
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }
  return tMin;
}

/** Shortest distance from point p to the segment a-b. */
export function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

/** The parts of rect r outside the hole, as up to four rectangles. */
export function subtractRect(r: Rect, hole: Rect): Rect[] {
  if (!rectsOverlap(r, hole)) return [r];
  const out: Rect[] = [];
  const top = hole.y - r.y;
  const bottom = r.y + r.h - (hole.y + hole.h);
  if (top > 0) out.push({ x: r.x, y: r.y, w: r.w, h: top });
  if (bottom > 0) out.push({ x: r.x, y: hole.y + hole.h, w: r.w, h: bottom });
  const y0 = Math.max(r.y, hole.y);
  const y1 = Math.min(r.y + r.h, hole.y + hole.h);
  const left = hole.x - r.x;
  const right = r.x + r.w - (hole.x + hole.w);
  if (left > 0) out.push({ x: r.x, y: y0, w: left, h: y1 - y0 });
  if (right > 0) out.push({ x: hole.x + hole.w, y: y0, w: right, h: y1 - y0 });
  return out;
}

/**
 * Move a box by (dx, dy) against solid rectangles, one axis at a time, so the
 * box slides along walls instead of sticking. Returns the resolved offset.
 * Callers keep per-call movement smaller than the thinnest solid to avoid
 * tunnelling (see MAX_STEP in explorer.ts).
 */
export function moveAndSlide(box: Rect, dx: number, dy: number, solids: readonly Rect[]): Vec {
  let x = box.x;
  let y = box.y;

  if (dx !== 0) {
    x += dx;
    for (const s of solids) {
      if (rectsOverlap({ x, y, w: box.w, h: box.h }, s)) {
        x = dx > 0 ? s.x - box.w : s.x + s.w;
      }
    }
  }
  if (dy !== 0) {
    y += dy;
    for (const s of solids) {
      if (rectsOverlap({ x, y, w: box.w, h: box.h }, s)) {
        y = dy > 0 ? s.y - box.h : s.y + s.h;
      }
    }
  }
  return { x: x - box.x, y: y - box.y };
}

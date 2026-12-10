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

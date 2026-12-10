/**
 * A tiny pixel buffer for code-drawn placeholder art. Everything is drawn
 * pixel by pixel with no anti-aliasing, so placeholders stay crisp at any
 * integer zoom and match the eventual pixel-art style.
 */
export class PixelCanvas {
  readonly data: Uint8ClampedArray;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  /** Blend one pixel over what is there. Colors are '#RRGGBB'. */
  px(x: number, y: number, hex: string, alpha = 1): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const i = (y * this.width + x) * 4;
    const [r, g, b] = rgb(hex);
    const a0 = (this.data[i + 3] ?? 0) / 255;
    const a = Math.min(1, alpha);
    const outA = a + a0 * (1 - a);
    const mix = (src: number, dst: number) => (src * a + dst * a0 * (1 - a)) / outA;
    this.data[i] = mix(r, this.data[i] ?? 0);
    this.data[i + 1] = mix(g, this.data[i + 1] ?? 0);
    this.data[i + 2] = mix(b, this.data[i + 2] ?? 0);
    this.data[i + 3] = outA * 255;
  }

  alphaAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.data[(y * this.width + x) * 4 + 3] ?? 0;
  }

  rect(x: number, y: number, w: number, h: number, hex: string, alpha = 1): void {
    for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) this.px(xx, yy, hex, alpha);
  }

  hline(x0: number, x1: number, y: number, hex: string, alpha = 1): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) this.px(x, y, hex, alpha);
  }

  vline(x: number, y0: number, y1: number, hex: string, alpha = 1): void {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) this.px(x, y, hex, alpha);
  }

  /** Bresenham line. */
  line(x0: number, y0: number, x1: number, y1: number, hex: string, alpha = 1): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, hex, alpha);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Filled ellipse sampled at pixel centers. */
  ellipse(cx: number, cy: number, rx: number, ry: number, hex: string, alpha = 1): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.px(x, y, hex, alpha);
      }
    }
  }

  /** Filled shape bounded per row by a function returning [left, right] or null. */
  rows(y0: number, y1: number, span: (y: number) => [number, number] | null, hex: string, alpha = 1): void {
    for (let y = y0; y <= y1; y += 1) {
      const s = span(y);
      if (s) this.hline(Math.round(s[0]), Math.round(s[1]), y, hex, alpha);
    }
  }

  /** Recolor opaque pixels inside a rect that match a predicate on x,y. */
  tint(x: number, y: number, w: number, h: number, hex: string, alpha: number, where: (x: number, y: number) => boolean): void {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        if (this.alphaAt(xx, yy) > 0 && where(xx, yy)) this.px(xx, yy, hex, alpha);
      }
    }
  }

  /** 1 px outline on transparent pixels that touch opaque ones (4-neighborhood). */
  outline(hex: string, region?: { x: number; y: number; w: number; h: number }): void {
    const r = region ?? { x: 0, y: 0, w: this.width, h: this.height };
    const marks: [number, number][] = [];
    for (let y = r.y; y < r.y + r.h; y += 1) {
      for (let x = r.x; x < r.x + r.w; x += 1) {
        if (this.alphaAt(x, y) > 0) continue;
        const inside = (xx: number, yy: number) =>
          xx >= r.x && yy >= r.y && xx < r.x + r.w && yy < r.y + r.h && this.alphaAt(xx, yy) > 128;
        if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) marks.push([x, y]);
      }
    }
    for (const [x, y] of marks) this.px(x, y, hex);
  }

  /** Copy another buffer in, optionally mirrored. */
  blit(src: PixelCanvas, dx: number, dy: number, flipX = false): void {
    for (let y = 0; y < src.height; y += 1) {
      for (let x = 0; x < src.width; x += 1) {
        const i = (y * src.width + x) * 4;
        const a = src.data[i + 3] ?? 0;
        if (a === 0) continue;
        const hex = `#${[src.data[i], src.data[i + 1], src.data[i + 2]].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`;
        this.px(dx + (flipX ? src.width - 1 - x : x), dy + y, hex, a / 255);
      }
    }
  }
}

const rgbCache = new Map<string, [number, number, number]>();

function rgb(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) {
    c = [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
    rgbCache.set(hex, c);
  }
  return c;
}

/** Deterministic random numbers so placeholders look the same every boot. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

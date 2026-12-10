import { CHARACTER_FRAME, EXPLORER_FRAME_COUNT, RIGGER_FRAME_COUNT } from '../../core/artIds';
import { CLOAKS, type CloakColors, type CloakId } from '../../core/identity';
import { PALETTE as P, SHADES as S } from '../../core/palette';
import { PixelCanvas } from '../pixels';

const W = CHARACTER_FRAME.w;
const H = CHARACTER_FRAME.h;

/** The scarf is sea glass, except on a sea-glass cloak, where it is ochre so it still reads. */
function scarfFor(cloak: CloakId): string {
  return cloak === 'sea' ? S.ochreShade : S.seaGlassDeep;
}

/** Explorer: a small figure in a short rain mantle with a hood, in their cloak's dye. */
function explorerFrame(view: 'down' | 'up' | 'side', step: 0 | 1, k: CloakColors, scarf: string): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const bob = step;
  const top = 15 + bob;
  const bottom = 34;
  const t = (y: number) => (y - top) / (bottom - top);

  // Boots under the hem.
  if (view === 'side') {
    if (step === 0) c.rect(10, 35, 5, 2, S.inkLift);
    else {
      c.rect(7, 35, 3, 2, S.inkLift);
      c.rect(14, 35, 4, 2, S.inkLift);
    }
  } else if (step === 0) {
    c.rect(8, 35, 3, 2, S.inkLift);
    c.rect(13, 35, 3, 2, S.inkLift);
  } else {
    c.rect(7, 35, 3, 2, S.inkLift);
    c.rect(14, 34, 3, 2, S.inkLift);
  }

  // Mantle.
  if (view === 'side') {
    c.rows(top, bottom, (y) => [12 - (4 + t(y) * 5), 12 + (3 + t(y) * 2)], k.base);
    c.tint(0, top, W, bottom - top + 1, k.shade, 1, (x, y) => x <= 12 - (2 + t(y) * 5));
    c.tint(0, top, W, 6, k.light, 1, (x) => x >= 13 && x <= 14);
  } else {
    c.rows(top, bottom, (y) => [12 - (5 + t(y) * 4), 11 + (5 + t(y) * 4)], k.base);
    c.tint(0, top, W, bottom - top + 1, k.shade, 1, (x, y) => x >= 10 + (5 + t(y) * 4));
    c.tint(0, top + 1, W, 12, k.light, 1, (x, y) => x === Math.round(12 - (5 + t(y) * 4)));
    c.vline(12, top + 8, bottom - 2, k.shade);
  }
  // Hem and its stitch line.
  c.tint(0, bottom - 1, W, 2, k.deep, 1, () => true);
  for (let x = 4; x < 21; x += 2) if (c.alphaAt(x, bottom - 3) > 0) c.px(x, bottom - 3, k.deep);

  // Back view: bedroll and pack.
  if (view === 'up') {
    c.rect(8, top + 3, 8, 8, P.slate);
    c.hline(8, 15, top + 3, S.slateLift);
    c.hline(8, 15, top + 6, S.ochreDeep);
    c.rect(7, top + 1, 10, 2, S.porcelainShade);
  }
  if (view === 'side') {
    c.rect(4, top + 3, 4, 8, P.slate);
    c.vline(4, top + 3, top + 10, S.slateLift);
  }

  // Hood.
  const hx = view === 'side' ? 11.5 : 12;
  c.ellipse(hx, 9 + bob, 6.5, 6.5, k.base);
  if (view === 'side') {
    c.px(5, 5 + bob, k.base);
    c.px(4, 6 + bob, k.base);
    c.tint(0, 2 + bob, 9, 14, k.shade, 1, () => true);
  } else {
    c.tint(15, 2 + bob, 6, 14, k.shade, 1, () => true);
  }
  c.tint(7, 2 + bob, 6, 2, k.light, 1, () => true);

  if (view === 'down') {
    c.ellipse(12, 11 + bob, 3.6, 3.2, S.inkDeep);
    c.px(10, 11 + bob, S.porcelainBright);
    c.px(13, 11 + bob, S.porcelainBright);
  } else if (view === 'side') {
    c.ellipse(15.5, 10.5 + bob, 2.6, 3, S.inkDeep);
    c.px(16, 10 + bob, S.porcelainBright);
  } else {
    c.px(12, 2 + bob, k.base);
    c.vline(12, 3 + bob, 13 + bob, k.shade);
  }

  // Scarf under the hood, porcelain clasp in front.
  if (view === 'side') c.rect(10, 14 + bob, 7, 2, scarf);
  else c.rect(8, 14 + bob, 8, 2, scarf);
  if (view === 'down') {
    c.px(11, 16 + bob, P.porcelain);
    c.px(12, 16 + bob, P.porcelain);
  }

  c.outline(P.ink);
  return c;
}

function explorerDodge(k: CloakColors, scarf: string): PixelCanvas {
  const c = new PixelCanvas(W, H);
  c.rect(6, 35, 3, 2, S.inkLift);
  c.rect(15, 35, 3, 2, S.inkLift);
  c.ellipse(12, 29, 9, 7.5, k.base);
  c.tint(12, 22, 12, 16, k.shade, 1, (x, y) => x + y > 44);
  c.tint(0, 35, W, 3, k.deep, 1, () => true);
  c.ellipse(15, 24.5, 4.5, 4, k.base);
  c.hline(15, 18, 25, S.inkDeep);
  c.rect(9, 27, 6, 2, scarf);
  c.tint(4, 22, 6, 4, k.light, 1, () => true);
  c.outline(P.ink);
  return c;
}

/**
 * Lying still on one side, hood to the west, the mantle spread over the
 * body and the boots showing at the east end. Anchored at the feet line like
 * every frame, so a body sits where the explorer stood.
 */
function explorerFallen(k: CloakColors, scarf: string): PixelCanvas {
  const c = new PixelCanvas(W, H);
  // Boots, past the hem.
  c.rect(19, 32, 4, 2, S.inkLift);
  c.rect(19, 35, 4, 2, S.inkLift);
  // Mantle, spread and settled over the body.
  c.rows(30, 36, (y) => {
    const dy = (y - 33) / 3.6;
    const half = Math.sqrt(Math.max(0, 1 - dy * dy)) * 6.5;
    return [13 - half, 13 + half];
  }, k.base);
  c.tint(6, 34, 14, 3, k.shade, 1, () => true);
  c.tint(8, 30, 10, 1, k.light, 1, () => true);
  c.tint(18, 30, 3, 7, k.deep, 1, () => true);
  // The pack, still strapped on.
  c.rect(10, 29, 6, 3, P.slate);
  c.hline(10, 15, 29, S.slateLift);
  // Hood, face turned to the floor.
  c.ellipse(4.5, 33, 4, 3.6, k.base);
  c.tint(0, 34, 9, 3, k.shade, 1, () => true);
  c.tint(2, 29, 5, 1, k.light, 1, () => true);
  c.px(1, 34, S.inkDeep);
  c.px(1, 35, S.inkDeep);
  // Scarf at the neck.
  c.rect(8, 31, 2, 5, scarf);
  // An open hand on the floor.
  c.rect(10, 36, 2, 1, S.skinShade);
  c.outline(P.ink);
  return c;
}

export function drawExplorerSheet(cloak: CloakId = 'ochre'): PixelCanvas {
  const k = CLOAKS[cloak];
  const scarf = scarfFor(cloak);
  const frames = [
    explorerFrame('down', 0, k, scarf),
    explorerFrame('down', 1, k, scarf),
    explorerFrame('up', 0, k, scarf),
    explorerFrame('up', 1, k, scarf),
    explorerFrame('side', 0, k, scarf),
    explorerFrame('side', 1, k, scarf),
    explorerDodge(k, scarf),
    explorerFallen(k, scarf),
  ];
  if (frames.length !== EXPLORER_FRAME_COUNT) throw new Error('explorer frame count mismatch');
  return strip(frames);
}

/**
 * The explorer from the overlook: a few pixels tall, hood and mantle in their
 * cloak, seen from behind, looking out. Drawn into the illustration's layer.
 */
export function drawTinyExplorer(c: PixelCanvas, x: number, y: number, cloak: CloakId): void {
  const k = CLOAKS[cloak];
  // Feet at (x, y); about 6 px wide and 11 px tall.
  c.rect(x - 2, y - 1, 2, 1, S.inkDeep);
  c.rect(x + 1, y - 1, 2, 1, S.inkDeep);
  c.rows(y - 7, y - 2, (yy) => {
    const w = 1.5 + (yy - (y - 7)) * 0.5;
    return [x - w, x + w - 1];
  }, k.base);
  c.tint(x, y - 7, 4, 6, k.shade, 1, () => true);
  c.rect(x - 2, y - 10, 4, 3, k.base);
  c.px(x - 2, y - 10, k.light);
  c.px(x - 1, y - 11, k.light);
  c.px(x, y - 11, k.base);
  c.rect(x - 1, y - 8, 3, 1, scarfFor(cloak));
  c.rect(x - 1, y - 6, 2, 2, P.slate);
}

/** The rigger: slate work coat, mended ochre collar, single-ear receiver. Faces right. */
function riggerFrame(tilt: 0 | 1): PixelCanvas {
  const c = new PixelCanvas(W, H);
  c.rect(8, 35, 3, 2, S.inkLift);
  c.rect(13, 35, 4, 2, S.inkLift);
  c.rect(9, 28, 7, 7, S.slateDeep);
  c.rows(16, 30, (y) => [7 - (y > 26 ? 1 : 0), 16 + (y > 26 ? 1 : 0)], P.slate);
  c.tint(15, 16, 3, 15, S.slateDeep, 1, () => true);
  c.hline(7, 16, 25, S.timberDeep);
  c.px(13, 25, S.porcelainShade);
  // Arm reaching out to the cable.
  c.rect(15, 19 + tilt, 6, 3, P.slate);
  c.rect(21, 19 + tilt, 2, 2, S.skin);
  // Collar with orderly porcelain stitches.
  c.rows(14, 17, (y) => [6 + (17 - y) / 2, 18 - (17 - y) / 2], P.ochre);
  c.hline(7, 17, 17, S.ochreDeep);
  for (let x = 7; x <= 17; x += 2) c.px(x, 16, P.porcelain);
  // Head, cap, eye, receiver.
  c.ellipse(12.5, 9 + tilt, 4.5, 5, S.skin);
  c.tint(8, 4 + tilt, 9, 11, S.skinShade, 1, (x, y) => x <= 10 && y >= 9 + tilt);
  c.rows(3 + tilt, 7 + tilt, (y) => (y === 3 + tilt ? [10, 15] : [8, 17]), P.ink);
  c.hline(14, 18, 7 + tilt, S.inkLift);
  c.px(15, 10 + tilt, P.ink);
  c.rect(8, 9 + tilt, 2, 3, P.porcelain);
  c.px(8, 10 + tilt, P.coral);
  c.vline(9, 12 + tilt, 15, S.inkLift);
  c.outline(P.ink);
  return c;
}

export function drawRiggerSheet(): PixelCanvas {
  const frames = [riggerFrame(0), riggerFrame(1)];
  if (frames.length !== RIGGER_FRAME_COUNT) throw new Error('rigger frame count mismatch');
  return strip(frames);
}

export function drawShadow(): PixelCanvas {
  const c = new PixelCanvas(20, 6);
  c.ellipse(10, 3, 10, 3, P.ink, 0.45);
  return c;
}

function strip(frames: PixelCanvas[]): PixelCanvas {
  const out = new PixelCanvas(W * frames.length, H);
  frames.forEach((f, i) => out.blit(f, i * W, 0));
  return out;
}

import { PALETTE as P, SHADES as S } from '../../core/palette';
import type { PortraitMood } from '../../core/talk/conversation';
import { PixelCanvas } from '../pixels';

/**
 * Speaking portraits (ART_DIRECTION.md prompts 5 and 9), 64x64 on a flat dark
 * background, facing left into the dialogue text. Readable at 128 px.
 * The tender's three moods move only the horn and the lens aperture.
 */
export const PORTRAIT_SIZE = 64;

function onBackground(figure: PixelCanvas, glow?: string): PixelCanvas {
  const c = new PixelCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  c.rect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE, S.inkDeep);
  if (glow) {
    // Warm light from below, in soft bands.
    for (let y = 40; y < PORTRAIT_SIZE; y += 1) c.hline(0, PORTRAIT_SIZE - 1, y, glow, ((y - 40) / 24) * 0.22);
  }
  c.blit(figure, 0, 0);
  return c;
}

/** Horn angle in radians (screen space, y down) and aperture radius per mood. */
const TENDER_MOODS: Record<PortraitMood, { horn: number; aperture: number; lamp: string }> = {
  // Pointed into the dialogue, a little down: routine attention.
  neutral: { horn: Math.PI * 0.96, aperture: 3, lamp: P.seaGlass },
  // Raised toward the listener, lens wide open.
  attentive: { horn: Math.PI * 1.12, aperture: 4.6, lamp: P.seaGlass },
  // Pulled back and up, lens stopped down to a point.
  alarmed: { horn: Math.PI * 1.42, aperture: 1.6, lamp: P.coral },
};

export function drawTenderPortrait(mood: PortraitMood): PixelCanvas {
  const m = TENDER_MOODS[mood];
  const f = new PixelCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);

  // The dorsal arch behind the cowl, with its pulley at the crown.
  for (let x = 30; x <= 62; x += 1) {
    const u = (x - 46) / 16;
    const y0 = Math.round(3 + 11 * u * u);
    f.vline(x, y0, y0 + 3, P.porcelain);
    f.px(x, y0, S.porcelainBright);
    f.px(x, y0 + 4, S.iron);
  }
  f.ellipse(46, 4, 3, 3, S.iron);
  f.px(46, 4, S.porcelainBright);

  // Iron underframe across the bottom.
  f.rect(4, 52, 58, 12, S.iron);
  f.hline(4, 61, 52, S.ironLift);
  for (let x = 8; x < 60; x += 7) f.vline(x, 53, 63, S.ironLift);

  // The three-rib spool at the edge of frame.
  const sx = 59;
  const sy = 46;
  f.ellipse(sx, sy, 13, 13, S.inkLift);
  f.ellipse(sx, sy, 10.5, 10.5, P.slate);
  for (let a = 0; a < Math.PI * 2; a += 0.06) f.px(sx + Math.cos(a) * 7.5, sy + Math.sin(a) * 7.5, S.slateLift);
  for (const deg of [-90, 30, 150]) {
    const r = (deg * Math.PI) / 180;
    for (let d = 3; d <= 12; d += 0.5) {
      f.px(sx + Math.cos(r) * d, sy + Math.sin(r) * d, S.porcelainBright);
      f.px(sx + Math.cos(r) * d + Math.cos(r + Math.PI / 2), sy + Math.sin(r) * d + Math.sin(r + Math.PI / 2), P.porcelain);
    }
  }
  f.ellipse(sx, sy, 3, 3, P.porcelain);
  for (let a = 2.2; a < 3.9; a += 0.04) f.px(sx + Math.cos(a) * 13, sy + Math.sin(a) * 13, P.ochre);

  // The cowl: chalky ceramic, its front sloping toward the dialogue.
  f.rows(12, 53, (y) => {
    const left = y < 30 ? 24 - (y - 12) * 0.62 : 13 - (y - 30) * 0.12;
    const right = y < 16 ? 44 - (16 - y) * 2 : 47;
    return [left, right];
  }, P.porcelain);
  f.rows(12, 14, (y) => [24 - (y - 12) * 0.62, 44 - (16 - y) * 2], S.porcelainBright);
  f.tint(40, 12, 8, 42, S.porcelainShade, 1, () => true);
  // Plate seams.
  f.line(30, 13, 26, 52, S.slateDeep);
  f.line(40, 13, 40, 52, S.slateDeep);
  // One freshly fired plate.
  f.rows(14, 36, (y) => [Math.round(31 - (y - 14) * 0.1), 39], S.porcelainBright);
  // Hairline fractures in the old plates.
  f.line(34, 39, 37, 44, S.slateDeep);
  f.line(37, 44, 36, 48, S.slateDeep);
  f.line(43, 22, 45, 27, S.slateDeep);

  // Cheek plate below the lens, with a hand-sized repair held by stitch rivets.
  f.rows(38, 50, (y) => [14 - (y - 38) * 0.1, 29], S.porcelainShade);
  f.hline(14, 29, 38, S.slateDeep);
  f.rect(16, 41, 9, 6, S.porcelainBright);
  for (let x = 16; x <= 24; x += 2) {
    f.px(x, 40, P.ink);
    f.px(x, 47, P.ink);
  }
  f.px(15, 43, P.ink);
  f.px(15, 45, P.ink);
  f.px(25, 43, P.ink);
  f.px(25, 45, P.ink);

  // The recessed amber aperture.
  const lx = 22;
  const ly = 28;
  f.ellipse(lx, ly, 7.5, 7.5, S.ironLift);
  f.ellipse(lx, ly, 6, 6, S.abyss);
  if (mood === 'alarmed') f.ellipse(lx, ly, 3.4, 3.4, S.coralDeep, 0.7);
  f.ellipse(lx, ly, m.aperture, m.aperture, mood === 'alarmed' ? P.coral : P.ochre);
  if (m.aperture > 2) f.ellipse(lx, ly, m.aperture * 0.45, m.aperture * 0.45, S.ochreDeep);
  f.px(lx - Math.ceil(m.aperture * 0.5), ly - Math.ceil(m.aperture * 0.5), S.ochreLight);
  // Iris blades at the ring.
  for (const a of [0.3, 1.9, 3.5, 5.1]) f.px(lx + Math.cos(a) * 6.5, ly + Math.sin(a) * 6.5, S.slateLift);

  // Status lamp on the cowl's flank.
  f.rect(41, 30, 4, 3, m.lamp);

  // The little voice horn: a stem from its mount, flaring to a dark mouth.
  const hx = 27;
  const hy = 13;
  const dir = { x: Math.cos(m.horn), y: Math.sin(m.horn) };
  const n = { x: -dir.y, y: dir.x };
  f.ellipse(hx, hy, 2.5, 2.5, S.slateLift);
  for (let d = 0; d <= 14; d += 0.5) {
    const half = d < 6 ? 1 : 1 + (d - 6) * 0.45;
    for (let w = -half; w <= half; w += 0.5) {
      const edge = Math.abs(w) > half - 0.6;
      const color = d < 6 ? S.slateLift : d > 13 ? S.porcelainBright : edge ? S.porcelainShade : P.porcelain;
      f.px(hx + dir.x * d + n.x * w, hy + dir.y * d + n.y * w, color);
    }
  }
  // Dark mouth.
  for (let w = -3; w <= 3; w += 0.5) f.px(hx + dir.x * 14.5 + n.x * w, hy + dir.y * 14.5 + n.y * w, S.inkDeep);

  f.outline(P.ink);
  return onBackground(f);
}

/**
 * The bridge rigger: listening through a handmade single-ear receiver,
 * looking down at a cable just outside the frame; an ochre waterproof collar
 * mended with orderly contrasting stitches; warm light from below.
 */
export function drawRiggerPortrait(): PixelCanvas {
  const f = new PixelCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);

  // Work coat at the shoulders.
  f.rows(50, 63, (y) => [8 - (y - 50) * 0.5, 58 + (y - 50) * 0.4], P.slate);
  f.tint(40, 50, 24, 14, S.slateDeep, 1, (x, y) => x > 44 + (y - 50) * 0.2);
  f.hline(30, 33, 58, S.porcelainShade);
  f.px(31, 61, S.porcelainShade);

  // Neck.
  f.rect(26, 36, 11, 10, S.skinShade);

  // The ochre collar, high around the neck.
  f.rows(42, 55, (y) => [14 - (y - 42) * 0.3, 50 + (y - 42) * 0.2], P.ochre);
  f.rows(42, 43, (y) => [16 - (y - 42), 48], S.ochreLight);
  f.tint(36, 42, 20, 14, S.ochreShade, 1, (x, y) => x > 40 + (y - 42) * 0.1);
  f.hline(12, 53, 55, S.ochreDeep);
  // A mended tear: a darker patch inside a box of porcelain stitches.
  f.rect(18, 46, 11, 6, S.ochreDeep);
  for (let x = 17; x <= 29; x += 2) {
    f.px(x, 45, P.porcelain);
    f.px(x, 52, P.porcelain);
  }
  for (let y = 47; y <= 50; y += 2) {
    f.px(17, y, P.porcelain);
    f.px(29, y, P.porcelain);
  }
  // Stitch line along the collar's seam.
  for (let x = 32; x <= 48; x += 2) f.px(x, 49, S.ochreDeep);

  // Head, three-quarter to the left, tipped down to listen.
  f.ellipse(31, 25, 11, 13, S.skin);
  f.tint(20, 10, 26, 30, S.skinShade, 1, (x, y) => x > 34 + (y - 25) * 0.15);
  // Nose and the jaw line on the near side.
  f.rect(19, 25, 2, 4, S.skin);
  f.px(19, 29, S.skinShade);
  f.hline(22, 30, 37, S.skinShade);
  // Warm light from below catching the chin and cheek.
  f.tint(20, 30, 14, 8, S.ochreLight, 0.35, (x, y) => y >= 31 && x < 32);
  // Eye looking down-left, with a heavy lid; brow.
  f.hline(22, 26, 21, S.inkLift);
  f.hline(23, 26, 24, S.skinShade);
  f.px(23, 25, P.ink);
  f.px(24, 25, P.ink);
  f.px(25, 25, S.inkLift);
  // Lines at the eye (restrained concentration) and the mouth.
  f.px(27, 26, S.skinShade);
  f.hline(22, 25, 32, S.skinShade);

  // Knit cap with ribbing, and grey at the temple.
  f.rows(9, 18, (y) => [21 + Math.max(0, 13 - y) * 0.6, 42 - Math.max(0, 13 - y) * 0.6], P.ink);
  for (let x = 24; x <= 40; x += 3) f.vline(x, 12, 18, S.inkLift);
  f.hline(21, 42, 18, S.slateDeep);
  f.vline(37, 19, 23, S.porcelainShade);
  f.vline(36, 20, 22, S.porcelainShade);

  // The handmade receiver over the far ear: a porcelain cup with a coral
  // signal dot, a band over the cap and a cord down into the collar.
  f.rows(10, 22, (y) => [40 - Math.max(0, 14 - y) * 0.3, 42], S.inkLift);
  f.ellipse(40, 27, 4, 5, P.porcelain);
  f.ellipse(41, 27, 2.6, 3.6, S.porcelainShade);
  f.px(40, 27, P.coral);
  f.px(41, 27, P.coral);
  f.px(38, 24, S.porcelainBright);
  f.line(42, 32, 45, 43, P.ink);
  f.line(43, 32, 46, 43, S.slateLift);

  f.outline(P.ink);
  return onBackground(f, P.ochre);
}

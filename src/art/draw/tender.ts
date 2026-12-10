import { PALETTE as P, SHADES as S } from '../../core/palette';
import { PixelCanvas } from '../pixels';

/*
 * The cable tender, built from parts that code moves (ART_DIRECTION.md,
 * "Machine work"): a low asymmetrical body, one bridge-like dorsal arch, six
 * legs, a little voice horn and a side-mounted spool with three bright ribs.
 * Drawn facing east (toward the water); the scene mirrors it. About 78x58 px
 * assembled.
 */

/** Body: iron underframe under chalky ceramic shell plates, rear low, front high. */
export function drawTenderBody(): PixelCanvas {
  const W = 64;
  const c = new PixelCanvas(W, 30);
  // Underframe: deep blue-green iron with ribs.
  c.rect(4, 19, 56, 8, S.iron);
  c.hline(4, 59, 19, S.ironLift);
  for (let x = 8; x < 58; x += 7) c.vline(x, 20, 25, S.ironLift);
  c.rect(3, 26, 58, 3, S.inkLift);

  // Shell: column by column, the top line rising from the low rear to the front.
  const top = (x: number) => Math.round(13 - (8 * x) / (W - 1));
  for (let x = 1; x < 52; x += 1) {
    const y0 = top(x);
    c.vline(x, y0, 19, P.porcelain);
    c.px(x, y0, S.porcelainBright);
    c.vline(x, 16, 19, S.porcelainShade);
  }
  // Plate seams, and one freshly fired plate.
  for (const x of [13, 26, 39]) c.vline(x, top(x) + 1, 19, S.slateDeep);
  for (let x = 27; x < 39; x += 1) c.vline(x, top(x) + 1, 15, S.porcelainBright);
  // Hairline fractures in the old plates.
  c.line(4, 13, 7, 16, S.slateDeep);
  c.line(7, 16, 10, 15, S.slateDeep);
  c.line(43, 8, 45, 11, S.slateDeep);
  c.line(45, 11, 44, 15, S.slateDeep);
  c.line(17, 11, 21, 12, S.porcelainShade);

  // Front cowl, set a little apart: the asymmetry, and the amber aperture.
  c.rect(52, 3, 10, 17, S.porcelainShade);
  c.rect(52, 3, 10, 2, S.porcelainBright);
  c.vline(52, 3, 19, S.slateDeep);
  c.rect(55, 7, 6, 6, S.inkDeep);
  c.rect(57, 9, 3, 2, P.ochre);
  c.px(57, 9, S.ochreLight);

  // Spool socket on the flank: an iron-rimmed recess the spool sits in.
  c.ellipse(44, 21, 6, 5, S.ironLift);
  c.ellipse(44, 21, 4.5, 3.8, S.abyss);
  // Lamp socket (the lamp itself is drawn in code so it can change color).
  c.rect(19, 8, 5, 4, S.inkDeep);

  c.outline(P.ink);
  return c;
}

/** The single dorsal arch, like a small bridge, with a cable pulley at its crown. */
export function drawTenderArch(): PixelCanvas {
  const W = 44;
  const H = 22;
  const c = new PixelCanvas(W, H);
  const crown = (x: number) => 3 + Math.round(12 * ((x - W / 2) / (W / 2)) ** 2);
  for (let x = 2; x < W - 2; x += 1) {
    const y0 = crown(x);
    c.vline(x, y0, y0 + 3, P.porcelain);
    c.px(x, y0, S.porcelainBright);
    c.px(x, y0 + 4, S.iron);
  }
  // Feet of the arch.
  c.rect(1, 15, 6, 6, S.porcelainShade);
  c.rect(W - 7, 15, 6, 6, S.porcelainShade);
  c.hline(1, 6, 15, P.porcelain);
  c.hline(W - 7, W - 2, 15, P.porcelain);
  // Pulley at the crown and a hand-sized repair plate.
  c.ellipse(W / 2, 3, 3, 3, S.iron);
  c.px(W / 2, 3, S.porcelainBright);
  c.rect(9, 9, 4, 3, S.porcelainBright);
  c.line(30, 6, 32, 9, S.slateDeep);
  c.outline(P.ink);
  return c;
}

/** One leg, hip at the top: iron thigh, ceramic knee, thin shin, pale foot. */
export function drawTenderLeg(): PixelCanvas {
  const c = new PixelCanvas(9, 22);
  // Thigh.
  c.rect(3, 4, 4, 8, S.iron);
  c.vline(3, 4, 11, S.ironLift);
  // Hip joint.
  c.ellipse(4.5, 3, 3, 3, S.porcelainShade);
  c.px(3, 1, P.porcelain);
  c.px(4, 1, P.porcelain);
  // Knee cap.
  c.ellipse(4.5, 12.5, 2.6, 2.3, P.porcelain);
  c.px(3, 11, S.porcelainBright);
  // Shin and a pale foot.
  c.rect(3, 14, 3, 5, S.slateLift);
  c.vline(3, 14, 18, S.porcelainShade);
  c.rect(2, 19, 6, 2, P.porcelain);
  c.hline(2, 7, 20, S.porcelainShade);
  c.outline(P.ink);
  return c;
}

/** The little voice horn, pivot at its left end. */
export function drawTenderHorn(): PixelCanvas {
  const c = new PixelCanvas(13, 10);
  c.rect(1, 4, 5, 3, S.slateLift);
  c.hline(1, 5, 4, S.porcelainShade);
  c.rows(1, 9, (y) => {
    const half = Math.abs(y - 5);
    return half <= 4 ? [6 + Math.max(0, 3 - half), 11] : null;
  }, P.porcelain);
  c.vline(11, 1, 9, S.porcelainBright);
  c.rect(10, 3, 2, 5, S.inkDeep);
  c.outline(P.ink);
  return c;
}

/**
 * The magnetic spool: dark ceramic housing, wound line, three bright ribs and
 * a crescent attachment shoe. One piece: on the tender's flank, in flight,
 * lying where the tender fell, and in the explorer's hands.
 */
export function drawSpool(): PixelCanvas {
  const c = new PixelCanvas(17, 17);
  const cx = 8.5;
  const cy = 8.5;
  c.ellipse(cx, cy, 7.5, 7.5, S.inkLift);
  c.ellipse(cx, cy, 6, 6, P.slate);
  // Concentric wear on the wound line.
  for (let a = 0; a < Math.PI * 2; a += 0.12) c.px(cx + Math.cos(a) * 4.3, cy + Math.sin(a) * 4.3, S.slateLift);
  // Three bright ribs.
  for (const deg of [-90, 30, 150]) {
    const r = (deg * Math.PI) / 180;
    for (let d = 2; d <= 7; d += 0.5) {
      c.px(cx + Math.cos(r) * d, cy + Math.sin(r) * d, S.porcelainBright);
      c.px(cx + Math.cos(r) * d + Math.cos(r + Math.PI / 2) * 0.8, cy + Math.sin(r) * d + Math.sin(r + Math.PI / 2) * 0.8, P.porcelain);
    }
  }
  // Hub.
  c.ellipse(cx, cy, 2, 2, P.porcelain);
  c.px(8, 8, P.ink);
  // Crescent shoe along the lower left edge.
  for (let a = 1.9; a < 3.5; a += 0.08) c.px(cx + Math.cos(a) * 7.6, cy + Math.sin(a) * 7.6, P.ochre);
  c.outline(P.ink);
  return c;
}

/**
 * The slab the tender calls "the road": worn pale paving on an iron raft,
 * with a yellow step on its west edge and an eye for the line.
 * Top face 96x36 (the slab lane), 8 px front face below it.
 */
export function drawSlab(): PixelCanvas {
  const c = new PixelCanvas(96, 44);
  c.rect(0, 0, 96, 36, S.porcelainShade);
  for (let x = 0; x < 96; x += 1) c.px(x, 0, P.porcelain);
  for (const x of [32, 64]) c.vline(x, 1, 35, S.slateLift);
  c.hline(1, 94, 18, S.slateLift, 0.6);
  // Worn middle where feet cross.
  c.rect(6, 12, 84, 12, '#B9C6BA');
  // Cracks.
  c.line(12, 4, 17, 9, S.slateLift);
  c.line(70, 26, 76, 31, S.slateLift);
  c.line(76, 31, 79, 30, S.slateLift);
  // The yellow step on the near edge.
  for (let y = 1; y < 36; y += 1) c.hline(0, 3, y, Math.floor(y / 5) % 2 === 0 ? P.ochre : S.ochreDeep);
  // Line eye at the middle of the north edge.
  c.ellipse(48, 3, 3, 2, S.iron);
  c.px(48, 3, S.abyss);
  // Iron front face with a dark waterline.
  c.rect(0, 36, 96, 8, S.iron);
  c.hline(0, 95, 36, S.ironLift);
  c.rect(0, 41, 96, 3, S.inkDeep);
  for (let x = 6; x < 96; x += 12) c.vline(x, 37, 40, S.ironLift);
  c.outline(P.ink);
  return c;
}

/** A small bright spark, for hits and the spool striking cover. */
export function drawSpark(): PixelCanvas {
  const c = new PixelCanvas(7, 7);
  c.hline(0, 6, 3, P.coral);
  c.vline(3, 0, 6, P.coral);
  c.hline(1, 5, 3, P.porcelain);
  c.vline(3, 1, 5, P.porcelain);
  c.px(3, 3, S.porcelainBright);
  return c;
}

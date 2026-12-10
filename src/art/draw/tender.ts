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
  const W = 60;
  const c = new PixelCanvas(W, 26);
  // Underframe.
  c.rect(4, 15, 52, 8, S.iron);
  c.hline(4, 55, 15, S.ironLift);
  c.hline(4, 55, 22, S.inkLift);
  for (let x = 8; x < 54; x += 8) c.vline(x, 16, 21, S.ironLift);
  c.rect(2, 21, 56, 3, S.inkLift);

  // Shell: one column at a time, the top line rising toward the front.
  const top = (x: number) => Math.round(10 - (6 * x) / (W - 1));
  for (let x = 1; x < W - 1; x += 1) {
    const y0 = top(x);
    c.vline(x, y0, 15, P.porcelain);
    c.px(x, y0, S.porcelainBright);
    c.vline(x, 13, 15, S.porcelainShade);
  }
  // Plate seams, and one freshly fired plate.
  for (const x of [12, 24, 36, 47]) c.vline(x, top(x) + 1, 15, S.slateDeep);
  for (let x = 25; x < 36; x += 1) c.vline(x, top(x) + 1, 12, S.porcelainBright);
  // Hairline fractures in the old plates.
  c.line(5, 10, 8, 13, S.slateDeep);
  c.line(8, 13, 10, 12, S.slateDeep);
  c.line(40, 6, 42, 9, S.slateDeep);
  c.line(42, 9, 41, 12, S.slateDeep);
  c.line(17, 9, 20, 10, S.porcelainShade);

  // Spool socket on the flank: a dark recess the spool sits in.
  c.ellipse(42, 17, 6, 5, S.abyss);
  // Lamp socket (the lamp itself is drawn in code so it can change color).
  c.rect(19, 6, 4, 3, S.inkDeep);
  // Recessed amber aperture at the front.
  c.rect(53, 6, 5, 6, S.inkDeep);
  c.rect(55, 8, 2, 2, P.ochre);
  c.px(55, 8, S.ochreLight);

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
  const c = new PixelCanvas(8, 20);
  c.rect(3, 3, 3, 8, S.iron);
  c.vline(3, 3, 10, S.ironLift);
  c.ellipse(4, 2.5, 2.6, 2.6, S.porcelainShade);
  c.px(3, 1, P.porcelain);
  c.ellipse(4.5, 11.5, 2.2, 2, P.porcelain);
  c.rect(4, 13, 2, 5, S.slateLift);
  c.rect(2, 17, 5, 2, P.porcelain);
  c.hline(2, 6, 18, S.porcelainShade);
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

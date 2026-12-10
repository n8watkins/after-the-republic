import { PALETTE as P, SHADES as S } from '../../core/palette';
import { PixelCanvas, seededRandom } from '../pixels';

/** Pry bar lying flat, handle on the left. Also used, rotated, for the swing. */
export function drawPryBar(): PixelCanvas {
  const c = new PixelCanvas(24, 8);
  // Ceramic end cap and ochre cloth-wrapped handle.
  c.rect(1, 3, 2, 3, P.porcelain);
  c.rect(3, 3, 6, 3, P.ochre);
  for (let x = 4; x < 9; x += 2) c.vline(x, 3, 5, S.ochreDeep);
  // Iron shaft with a bright top edge.
  c.rect(9, 3, 11, 2, S.slateLift);
  c.hline(9, 19, 3, S.porcelainShade);
  // Split claw bent upward.
  c.rect(19, 2, 2, 3, S.slateLift);
  c.px(21, 1, S.slateLift);
  c.px(22, 1, S.porcelainShade);
  c.px(21, 4, S.slateLift);
  c.outline(P.ink);
  return c;
}

/** The swing smear: a crescent pointing right, fading toward its tail. */
export function drawSwing(): PixelCanvas {
  const size = 64;
  const c = new PixelCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const deg = (a * 180) / Math.PI;
      if (deg < -55 || deg > 55) continue;
      if (r < 16 || r > 29) continue;
      // Leading edge (positive angle) bright, tail transparent.
      const along = (deg + 55) / 110;
      const edge = r > 26 ? 1 : 0.55;
      c.px(x, y, r > 26 ? S.porcelainBright : P.porcelain, along * along * edge * 0.95);
    }
  }
  return c;
}

export function drawDust(): PixelCanvas {
  const c = new PixelCanvas(10, 6);
  c.ellipse(5, 3, 4.5, 2.5, S.porcelainShade, 0.7);
  c.ellipse(4, 2.5, 2, 1.5, S.porcelainBright, 0.6);
  return c;
}

/** Tileable shimmer streaks laid over dark water and scrolled in code. */
export function drawWaterShimmer(): PixelCanvas {
  const c = new PixelCanvas(64, 32);
  const rnd = seededRandom(7);
  for (let i = 0; i < 9; i += 1) {
    const x = Math.floor(rnd() * 64);
    const y = Math.floor(rnd() * 32);
    const len = 3 + Math.floor(rnd() * 7);
    for (let k = 0; k < len; k += 1) c.px((x + k) % 64, y, k === 1 ? P.porcelain : P.seaGlass, k === 0 || k === len - 1 ? 0.25 : 0.45);
  }
  return c;
}

/** Lift platform seen from above, entry edge at the top. Floor layer. */
export function drawLift(): PixelCanvas {
  const c = new PixelCanvas(96, 88);
  // Deck with grating.
  c.rect(4, 6, 88, 78, S.inkLift);
  for (let y = 10; y < 82; y += 4) c.hline(8, 87, y, S.slateDeep);
  for (let x = 10; x < 88; x += 8) c.vline(x, 8, 81, S.inkDeep);
  // Ceramic rails on both sides.
  c.rect(0, 2, 5, 84, P.porcelain);
  c.rect(91, 2, 5, 84, P.porcelain);
  c.vline(4, 2, 85, S.porcelainShade);
  c.vline(95, 2, 85, S.porcelainShade);
  for (let y = 10; y < 84; y += 12) {
    c.hline(0, 4, y, S.porcelainShade);
    c.hline(91, 95, y, S.porcelainShade);
  }
  // Yellow step at the entry edge, worn in the middle.
  for (let x = 5; x < 91; x += 1) {
    const stripe = Math.floor((x - 5) / 6) % 2 === 0;
    c.vline(x, 2, 6, stripe ? P.ochre : S.inkDeep);
  }
  c.rect(38, 3, 20, 3, S.ochreDeep, 0.6);
  // Signal lamps.
  c.rect(1, 78, 3, 3, P.coral);
  c.rect(92, 78, 3, 3, P.coral);
  // Hoist cables at the far edge.
  c.rect(30, 82, 4, 4, P.ink);
  c.rect(62, 82, 4, 4, P.ink);
  c.outline(P.ink);
  return c;
}

/** Ceramic-plated pier: low cover in the gallery. Anchor bottom-center. */
export function drawPier(): PixelCanvas {
  const c = new PixelCanvas(48, 64);
  // Front face: deep blue-green iron with vertical ribs.
  c.rect(2, 18, 44, 44, S.iron);
  for (let x = 6; x < 44; x += 8) {
    c.vline(x, 19, 60, S.ironLift);
    c.vline(x + 1, 19, 60, S.inkLift);
  }
  // One band of ceramic shell plates, one plate freshly fired.
  c.rect(2, 30, 44, 12, S.porcelainShade);
  for (let x = 2; x < 46; x += 11) {
    c.vline(x, 30, 41, S.slateDeep);
    c.hline(x + 1, Math.min(45, x + 10), 30, P.porcelain);
  }
  c.rect(25, 31, 9, 10, S.porcelainBright);
  c.line(9, 32, 11, 36, P.ink);
  c.line(11, 36, 10, 39, P.ink);
  // Dark foot where water once stood.
  c.rect(2, 54, 44, 8, S.inkLift);
  c.hline(2, 45, 54, S.seaGlassDeep);
  // Top face, a little lighter than the sides, with a bolted cap.
  c.rect(0, 6, 48, 13, S.ironLift);
  c.hline(0, 47, 6, P.seaGlass);
  c.hline(0, 47, 18, S.inkLift);
  c.rect(17, 9, 14, 6, S.iron);
  for (const x of [4, 42]) c.rect(x, 10, 2, 2, S.porcelainShade);
  c.outline(P.ink);
  return c;
}

/** Jammed counterweight in its alcove, with the bent retaining pin. */
export function drawCounterweight(): PixelCanvas {
  const c = new PixelCanvas(48, 56);
  // Guide rails.
  c.rect(4, 0, 4, 56, S.iron);
  c.rect(40, 0, 4, 56, S.iron);
  c.vline(5, 0, 55, S.ironLift);
  c.vline(41, 0, 55, S.ironLift);
  // Chain.
  for (let y = 0; y < 18; y += 3) c.rect(22, y, 4, 2, S.slateLift);
  // The weight.
  c.rect(8, 16, 32, 34, P.slate);
  c.rect(8, 16, 32, 4, S.slateLift);
  c.rect(10, 22, 28, 26, S.slateDeep);
  for (const [x, y] of [
    [12, 24],
    [34, 24],
    [12, 44],
    [34, 44],
  ] as const)
    c.rect(x, y, 2, 2, S.porcelainShade);
  // Scraped paint showing the direction of travel.
  c.vline(16, 26, 42, P.ochre, 0.8);
  c.vline(17, 28, 40, P.ochre, 0.5);
  c.px(16, 25, P.ochre);
  c.px(15, 26, P.ochre);
  c.px(17, 26, P.ochre);
  // Bent retaining pin.
  c.rect(40, 30, 6, 3, P.coral);
  c.px(46, 29, P.coral);
  c.px(47, 28, P.coral);
  c.outline(P.ink);
  return c;
}

/** Anchor post with a coral marker band. */
export function drawAnchor(): PixelCanvas {
  const c = new PixelCanvas(16, 30);
  c.ellipse(8, 27, 7, 3, S.iron);
  c.rect(5, 4, 6, 24, S.iron);
  c.vline(5, 4, 27, S.ironLift);
  c.rect(5, 9, 6, 4, P.coral);
  c.hline(5, 10, 9, S.porcelainBright);
  c.ellipse(8, 4, 4, 2.5, P.porcelain);
  c.outline(P.ink);
  return c;
}

/** Hand-built cable winch: timber frame, iron drum, ceramic crank. */
export function drawWinch(): PixelCanvas {
  const c = new PixelCanvas(40, 34);
  c.rect(3, 10, 4, 24, S.timber);
  c.rect(33, 10, 4, 24, S.timber);
  c.vline(3, 10, 33, S.timberLift);
  c.vline(33, 10, 33, S.timberLift);
  c.rect(1, 28, 38, 5, S.timberDeep);
  // Drum wound with rope.
  c.rect(7, 12, 26, 14, S.iron);
  for (let x = 8; x < 33; x += 2) c.vline(x, 13, 24, x % 4 === 0 ? S.porcelainShade : S.ochreDeep);
  c.hline(7, 32, 12, S.ironLift);
  // Crank with a polished ceramic handle.
  c.rect(37, 15, 2, 8, S.slateLift);
  c.rect(37, 6, 3, 9, P.porcelain);
  // Lashings on the frame.
  c.hline(2, 7, 20, P.ochre);
  c.hline(32, 37, 20, P.ochre);
  c.outline(P.ink);
  return c;
}

/** Handwoven rain shelter. */
export function drawShelter(): PixelCanvas {
  const c = new PixelCanvas(128, 76);
  // Back wall and dark interior.
  c.rect(10, 26, 108, 46, S.inkLift);
  c.rect(14, 34, 100, 38, S.inkDeep);
  // Things inside: a bench and drying rope.
  c.rect(22, 58, 30, 5, S.timber);
  c.hline(60, 104, 40, S.porcelainShade);
  for (let x = 64; x < 104; x += 10) c.vline(x, 41, 46, P.ochre);
  // Poles.
  c.rect(8, 20, 4, 54, S.timber);
  c.rect(116, 20, 4, 54, S.timber);
  c.rect(62, 22, 4, 52, S.timberDeep);
  // Woven roof: ochre canvas with orderly stitched seams.
  c.rows(0, 30, (y) => [6 - y / 6, 121 + y / 6], P.ochre);
  for (let x = 10; x < 120; x += 16) c.vline(x, 1, 29, S.ochreShade);
  for (let y = 4; y < 30; y += 6) for (let x = 4; x < 124; x += 3) if (c.alphaAt(x, y) > 0) c.px(x, y, S.ochreDeep);
  c.hline(0, 127, 30, S.ochreDeep);
  c.hline(2, 125, 31, S.ochreDeep);
  c.rect(2, 0, 124, 2, S.ochreLight);
  // Pegs with rope.
  c.rect(124, 46, 3, 2, S.timberLift);
  c.vline(125, 48, 56, S.porcelainShade);
  c.outline(P.ink);
  return c;
}

export function drawCrate(): PixelCanvas {
  const c = new PixelCanvas(38, 26);
  c.rect(1, 0, 36, 9, S.timberLift);
  c.rect(1, 9, 36, 16, S.timber);
  for (let y = 13; y < 25; y += 4) c.hline(1, 36, y, S.timberDeep);
  c.vline(1, 0, 24, S.timberDeep);
  c.vline(36, 0, 24, S.timberDeep);
  c.hline(1, 36, 9, S.timberDeep);
  for (const x of [1, 35]) {
    c.rect(x, 0, 2, 2, P.porcelain);
    c.rect(x, 23, 2, 2, P.porcelain);
  }
  c.outline(P.ink);
  return c;
}

/** The replacement span, stranded on the far shore. Floor layer. */
export function drawSpan(): PixelCanvas {
  const c = new PixelCanvas(112, 40);
  c.rect(0, 8, 112, 26, S.timberDeep);
  for (let x = 2; x < 110; x += 6) {
    c.rect(x, 9, 5, 24, (x / 6) % 3 === 0 ? S.timberLift : S.timber);
  }
  c.hline(0, 111, 8, S.porcelainShade);
  c.hline(0, 111, 33, S.porcelainShade);
  for (let x = 6; x < 110; x += 20) {
    c.rect(x, 7, 2, 28, P.ochre);
  }
  // Loose rope ends.
  c.line(111, 12, 104, 2, S.porcelainShade);
  c.line(0, 30, 6, 38, S.porcelainShade);
  c.outline(P.ink);
  return c;
}

/** Stub of the broken footbridge, splintered end on the right. Floor layer. */
export function drawFootbridge(): PixelCanvas {
  const c = new PixelCanvas(80, 30);
  const rnd = seededRandom(31);
  for (let x = 0; x < 80; x += 6) {
    const broken = x > 60;
    const len = broken ? 4 + Math.floor(rnd() * 14) : 24;
    const top = broken ? 3 + Math.floor((24 - len) * rnd()) : 3;
    c.rect(x, top, 5, len, x % 12 === 0 ? S.timberLift : S.timber);
  }
  c.hline(0, 62, 2, S.porcelainShade);
  c.hline(0, 62, 27, S.porcelainShade);
  c.rect(0, 0, 3, 30, S.timberDeep);
  c.rect(30, 0, 3, 30, S.timberDeep);
  c.outline(P.ink);
  return c;
}

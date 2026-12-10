import { PALETTE as P, SHADES as S } from '../../core/palette';
import { PixelCanvas } from '../pixels';

/**
 * The keepsake: a ceramic gear tooth worn to a slope on its loaded face,
 * chipped at the root where it broke from the ring. 14x12.
 */
export function drawTooth(): PixelCanvas {
  const c = new PixelCanvas(14, 12);
  // Root block, where it sat in the ring.
  c.rect(2, 7, 10, 4, S.porcelainShade);
  c.hline(2, 11, 10, S.slateLift);
  // The tooth itself: a trapezoid, the right face worn down to a slope.
  c.rows(1, 7, (y) => [3 + (7 - y) * 0.35, 10 - (7 - y) * 0.75], P.porcelain);
  c.tint(0, 1, 14, 7, S.porcelainShade, 1, (x, y) => x >= 9 - (7 - y) * 0.75);
  // A polished contact band on the worn face, and old hairline cracks.
  c.px(8, 3, S.porcelainBright);
  c.px(9, 4, S.porcelainBright);
  c.px(9, 5, S.porcelainBright);
  c.line(5, 2, 6, 5, S.slateLift);
  c.px(4, 9, S.inkLift);
  c.px(10, 8, S.inkLift);
  c.outline(P.ink);
  return c;
}

/**
 * A fallen explorer's marker: a pry-bar-thin iron stake with a short strip of
 * pale cloth tied on. The cloth is drawn porcelain so the game can tint it
 * with the fallen explorer's cloak. 12x22.
 */
export function drawMarker(): PixelCanvas {
  const c = new PixelCanvas(12, 22);
  c.ellipse(6, 20, 4, 1.5, S.slateDeep);
  // A few stones at the foot.
  c.rect(2, 18, 3, 2, S.slateLift);
  c.rect(7, 18, 3, 2, P.slate);
  c.px(5, 19, S.porcelainShade);
  // Stake.
  c.rect(5, 2, 2, 17, S.ironLift);
  c.vline(5, 2, 18, S.porcelainShade);
  // Cloth strip, knotted, hanging to one side.
  c.rect(6, 4, 4, 3, S.porcelainBright);
  c.rect(8, 7, 2, 4, S.porcelainBright);
  c.px(9, 11, S.porcelainBright);
  c.px(7, 5, P.porcelain);
  c.outline(P.ink);
  return c;
}

/** The rigger's bench: timber top, a coil of line and a ceramic-handled awl. 40x22. */
export function drawBench(): PixelCanvas {
  const c = new PixelCanvas(40, 22);
  // Legs.
  c.rect(3, 9, 3, 12, S.timberDeep);
  c.rect(34, 9, 3, 12, S.timberDeep);
  // Top.
  c.rect(1, 5, 38, 5, S.timber);
  c.hline(1, 38, 5, S.timberLift);
  c.hline(1, 38, 9, S.timberDeep);
  // A coil of line at the west end.
  c.ellipse(8, 4, 5, 2.5, S.porcelainShade);
  c.ellipse(8, 4, 2.5, 1, S.timber);
  // An awl with a ceramic handle.
  c.rect(28, 3, 5, 2, P.porcelain);
  c.hline(33, 37, 4, S.slateLift);
  // Lashing on a leg.
  c.hline(3, 5, 14, P.ochre);
  c.outline(P.ink);
  return c;
}

/**
 * The capstan of the turning boom, standing in the water: an iron drum with
 * pale ceramic collars and a coral warning band. The boom is drawn in code.
 * 30x30, anchored at its foot in the water.
 */
export function drawCapstan(): PixelCanvas {
  const c = new PixelCanvas(30, 30);
  // Wake ring where it stands in the water.
  c.ellipse(15, 26, 14, 4, S.inkLift);
  c.ellipse(15, 26, 11, 3, S.abyss);
  // Drum.
  c.rect(6, 6, 18, 20, S.iron);
  c.vline(6, 6, 25, S.ironLift);
  c.vline(23, 6, 25, S.inkLift);
  for (let y = 9; y < 24; y += 5) c.hline(7, 22, y, S.inkLift);
  // Ceramic collars and the coral band.
  c.rect(5, 18, 20, 3, P.porcelain);
  c.hline(5, 24, 20, S.porcelainShade);
  c.rect(5, 12, 20, 2, P.coral);
  // Cap.
  c.ellipse(15, 6, 9, 3.5, S.porcelainShade);
  c.ellipse(15, 5.5, 7, 2.5, P.porcelain);
  c.ellipse(15, 5.5, 2.5, 1, S.inkLift);
  c.outline(P.ink);
  return c;
}

/**
 * One of the two stone piers that frame the turning boom: a long block
 * standing in the water, capped in worn ceramic, its north-south length seen
 * from above with a short front face. 48 wide; `depth` is its footprint
 * north to south. Anchored at the foot of its front face.
 */
export function drawBoomPier(depth: number): PixelCanvas {
  const face = 10;
  const c = new PixelCanvas(48, depth + face);
  // Top: a dark iron housing, bolted plates, not a floor anyone stands on.
  c.rect(0, 0, 48, depth, S.iron);
  for (let y = 6; y < depth - 4; y += 18) {
    c.hline(3, 44, y, S.inkLift);
    for (const x of [6, 41]) c.rect(x, y + 3, 2, 2, S.porcelainShade);
  }
  c.vline(24, 2, depth - 3, S.inkLift);
  c.hline(0, 47, 0, S.ironLift);
  c.vline(0, 0, depth - 1, S.ironLift);
  c.vline(47, 0, depth - 1, S.inkLift);
  // Front face, wet at the waterline.
  c.rect(0, depth, 48, face, S.iron);
  c.hline(0, 47, depth, S.inkLift);
  for (let x = 5; x < 48; x += 9) c.vline(x, depth + 1, depth + face - 1, S.inkLift);
  c.rect(0, depth + face - 3, 48, 3, S.seaGlassDeep, 0.8);
  // Coral warning chevrons along both ends that face the boom.
  for (const y of [1, depth - 4]) {
    for (let x = 2; x < 46; x += 6) {
      c.rect(x, y, 3, 3, P.coral);
      c.px(x + 3, y + 1, P.coral);
    }
  }
  c.outline(P.ink);
  return c;
}

/**
 * The tender's run post: a squat iron bollard with a ring, no coral band (it
 * is not the explorer's to latch onto). 14x20.
 */
export function drawRunPost(): PixelCanvas {
  const c = new PixelCanvas(14, 20);
  c.ellipse(7, 18, 6, 2, S.iron);
  c.rect(4, 6, 6, 13, S.iron);
  c.vline(4, 6, 18, S.ironLift);
  // The ring its line latches through.
  c.ellipse(7, 5, 4, 3, S.seaGlassDeep);
  c.ellipse(7, 5, 2, 1.5, S.abyss);
  c.hline(5, 9, 2, P.seaGlass);
  c.outline(P.ink);
  return c;
}

/**
 * The railing along the overlook's lip: iron stanchions and two worn rails,
 * running north to south. Anchored at its south foot. 12x330.
 */
export function drawRailing(): PixelCanvas {
  const h = 330;
  const c = new PixelCanvas(12, h);
  for (let y = 10; y < h; y += 40) {
    c.rect(4, y, 3, 14, S.ironLift);
    c.vline(4, y, y + 13, S.porcelainShade);
  }
  c.rect(5, 4, 2, h - 6, S.iron);
  c.vline(5, 4, h - 3, S.porcelainShade);
  c.rect(8, 6, 1, h - 10, S.inkLift);
  c.outline(P.ink);
  return c;
}

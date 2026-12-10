import { PALETTE as P, SHADES as S } from '../../core/palette';
import { PixelCanvas, seededRandom } from '../pixels';

/** The illustration's frame: the game's logical frame. */
export const OVERLOOK_SIZE = { w: 640, h: 360 } as const;

/**
 * Where the explorer stands in the illustration (feet), on the ledge's lip in
 * the bottom quarter. The game draws them there in their own cloak.
 */
export const OVERLOOK_EXPLORER = { x: 122, y: 302 } as const;

/**
 * The winding drum, seen from the west across the hall: its end face is a tall
 * ellipse (foreshortened), the drum's body runs away east into the dark.
 */
const DRUM = { x: 318, y: 132, rx: 96, ry: 236, teeth: 84, tooth: 0.07 } as const;
/** The one fresh tooth, low on the near rim, at the explorer's eye line. */
const FRESH_ANGLE = (146 * Math.PI) / 180;

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Shading is painted in a few flat bands, as pixel art is, never as a smooth
 * ramp: `t` (0 to 1) is snapped to `n` equal steps.
 */
const band = (t: number, n: number) => Math.round(Math.min(1, Math.max(0, t)) * n) / n;

/**
 * The overlook (ART_DIRECTION.md prompt 4, from the far bank's lip): a winding
 * drum the size of a building, wound with cable, running off into the dark;
 * on its end a gear ring of worn ceramic teeth with one freshly made tooth,
 * chalk-white, catching the warm light from the pit below. The surface line
 * leaves the drum for the dark above. The explorer is small on the lip in the
 * bottom quarter, by a guide rope with one hand-made splice: the only human
 * repair in the frame.
 */
export function drawOverlook(): PixelCanvas {
  const { w: W, h: H } = OVERLOOK_SIZE;
  const c = new PixelCanvas(W, H);
  const rnd = seededRandom(4242);

  // The hall's air: near black, a little blue-green low down, and a warm
  // glow rising from the pit under the drum.
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      c.px(x, y, '#04080B');
      const low = smooth(140, 360, y);
      if (low > 0) c.px(x, y, '#0B1715', band(low, 4) * 0.86);
      const glow = Math.max(0, 1 - Math.hypot((x - 360) / 320, (y - 410) / 150));
      if (glow > 0) c.px(x, y, S.ochreDeep, band(glow * glow, 5) * 0.46);
    }
  }
  // Far piers of the hall, barely there, and one arch.
  for (const [px, w] of [
    [34, 14],
    [118, 9],
  ] as const) {
    c.rect(px, 0, w, H, '#0C171B');
    c.vline(px, 0, H - 1, S.inkLift, 0.7);
    for (let y = 24; y < H; y += 52) c.hline(px, px + w - 1, y, S.inkLift, 0.6);
  }
  for (let x = 30; x < 136; x += 1) c.px(x, Math.round(96 - Math.sin(((x - 30) / 106) * Math.PI) * 34), S.inkLift, 0.8);

  drawDrum(c, rnd);

  // The drum goes on up out of sight, and off into the dark to the east.
  for (let y = 0; y < H; y += 1) {
    const dark = 1 - smooth(-20, 250, y);
    if (dark > 0) c.rect(0, y, W, 1, '#020507', band(dark, 6) * 0.93);
  }
  for (let x = 430; x < W; x += 1) {
    const dark = smooth(430, 660, x);
    c.rect(x, 0, 1, H, '#020507', band(dark, 8) * 0.86);
  }
  // Dust in the light: whole pixels at one of two strengths.
  for (let i = 0; i < 110; i += 1) {
    const x = 160 + rnd() * 380;
    const y = 170 + rnd() * 190;
    c.px(x, y, rnd() < 0.7 ? S.porcelainShade : S.ochreLight, rnd() < 0.5 ? 0.2 : 0.35);
  }

  drawLedge(c);
  return c;
}

function drawDrum(c: PixelCanvas, rnd: () => number): void {
  const { x: cx, y: cy, rx, ry, teeth, tooth } = DRUM;
  const pitch = (Math.PI * 2) / teeth;
  const freshK = Math.round(FRESH_ANGLE / pitch);
  const wear = Array.from({ length: teeth }, () => rnd());
  const wrapW = 5;

  for (let y = 0; y < c.height; y += 1) {
    const v = (y - cy) / ry;
    // Lit from below and a little from the west, falling away upward.
    const warm = band(smooth(-0.25, 0.95, v), 4);
    for (let x = 0; x < c.width; x += 1) {
      const u = (x - cx) / rx;
      const d = Math.hypot(u, v);
      const a = Math.atan2(v, u);

      // The drum's body, east of its face: cable wound round and round.
      if (d > 1 && u > 0 && Math.abs(v) <= 1) {
        const edge = cx + rx * Math.sqrt(1 - v * v);
        const s = x - edge;
        const wrap = Math.floor(s / wrapW);
        const inWrap = s - wrap * wrapW;
        // Each turn of cable is round: bright on its crown, dark in the gaps.
        let col = inWrap < 1 ? '#081013' : inWrap < 2.5 ? '#3E4F4C' : '#2C3B3A';
        if (Math.abs(v) > 0.96) col = '#0B1417';
        c.px(x, y, col);
        if (inWrap >= 1 && inWrap < 2) c.px(x, y, S.porcelainShade, 0.35 * warm);
        c.px(x, y, S.ochreShade, warm * 0.32);
        // The underside of the drum is in its own shadow.
        if (v > 0.8) c.px(x, y, '#05090B', band(smooth(0.8, 1, v), 3) * 0.7);
        continue;
      }

      if (d <= 1) {
        // The end face: iron in courses of ceramic plates, the outer course
        // the gear ring's seat.
        const r = 1 - d;
        const course = Math.floor(r / 0.085);
        const inCourse = r - course * 0.085;
        const segs = course < 2 ? 56 : 28;
        const segF = ((a + Math.PI) / (Math.PI * 2)) * segs + course * 0.37;
        const plate = Math.floor(segF);
        // Old plates, each a slightly different grey-green; a few replaced.
        const shade = (plate * 7 + course * 13) % 5;
        let col: string = ['#1B2E31', '#1D3134', '#192B2E', '#1F3336', '#1B2F30'][shade] ?? '#1B2E31';
        if ((plate * 11 + course * 3) % 37 === 0 && course > 0) col = '#2B403F';
        if (course === 0) col = inCourse < 0.012 ? '#6E7F77' : inCourse > 0.07 ? '#152422' : '#4D605B';
        if (inCourse < 0.005 && course > 0) col = '#101D20';
        if (segF - plate < 0.05 && course > 0 && course < 4) col = '#101D20';
        c.px(x, y, col);
        c.px(x, y, S.ochreShade, warm * 0.38);
        // The near (west) rim catches cool light off the water far below.
        if (u < 0) c.px(x, y, P.seaGlass, band(smooth(0.6, 1, -u), 3) * 0.14);
        continue;
      }

      // Teeth round the rim: worn, uneven, the loaded flank dark.
      if (d > 1 + tooth + 0.01) continue;
      const k = Math.round(a / pitch);
      const off = a - k * pitch;
      const i = ((k % teeth) + teeth) % teeth;
      const isFresh = i === ((freshK % teeth) + teeth) % teeth;
      const h = (d - 1) / tooth;
      const tall = isFresh ? 1 : 1 - (wear[i] ?? 0) * 0.35;
      const half = pitch * (0.34 - h * 0.12);
      if (h > tall || Math.abs(off) > half) continue;
      if (isFresh) {
        // Chalk-white, square-edged, fired not long ago.
        c.px(x, y, off > half * 0.45 ? P.porcelain : S.porcelainBright);
      } else {
        const loaded = off > 0;
        c.px(x, y, h > tall - 0.18 ? (loaded ? '#4E5E58' : '#78897E') : loaded ? '#34443F' : '#5A6B62');
        c.px(x, y, S.ochreShade, warm * 0.42);
      }
    }
  }

  // The fresh tooth's glow, so it reads at a glance, and chalk dust under it.
  const fa = freshK * pitch;
  const fx = cx + Math.cos(fa) * rx * (1 + tooth / 2);
  const fy = cy + Math.sin(fa) * ry * (1 + tooth / 2);
  for (let r = 24; r >= 6; r -= 6) c.ellipse(fx, fy, r, r, S.porcelainBright, 0.07);
  for (let i = 0; i < 12; i += 1) c.px(fx - 2 + rnd() * 6, fy + 4 + rnd() * 14, S.porcelainBright, 0.3);
}

/** The far bank's lip in the foreground: dark paving, a railing, the guide rope and its splice. */
function drawLedge(c: PixelCanvas): void {
  const lip = (x: number) => 298 + Math.round(x * 0.035);
  const end = 248;
  c.rows(290, 359, (y) => (y >= lip(0) ? [0, Math.min(639, end + (y - lip(end)) * 0.45)] : null), '#091215');
  for (let x = 0; x <= end; x += 1) {
    const y = lip(x);
    c.px(x, y, S.porcelainShade);
    c.px(x, y + 1, S.slateDeep);
    if (x % 26 === 0) c.vline(x, y + 2, y + 14, '#13232A');
  }
  // Its front edge, dropping into the dark.
  for (let y = lip(end); y < 360; y += 1) c.px(end + (y - lip(end)) * 0.45, y, S.slateDeep);
  // Railing: stanchions and a top rail.
  for (let x = 8; x < end - 4; x += 40) c.rect(x, lip(x) - 15, 2, 15, '#22363B');
  for (let x = 6; x < end - 4; x += 1) c.px(x, lip(x) - 15, S.slateLift);
  // The guide rope, slung between stanchions, with one hand-made splice in ochre.
  const ropeY = (x: number) => lip(x) - 9 + Math.sin((((x - 8) % 40) / 40) * Math.PI) * 2;
  for (let x = 8; x < end - 4; x += 1) c.px(x, ropeY(x), S.porcelainShade, 0.8);
  for (let x = 172; x < 186; x += 1) {
    c.px(x, ropeY(x), P.ochre);
    c.px(x, ropeY(x) + 1, x % 3 === 0 ? S.ochreDeep : S.ochreShade);
  }
}

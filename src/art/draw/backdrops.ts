import { PALETTE as P, SHADES as S } from '../../core/palette';
import type { Area, RoomDef } from '../../core/rooms/types';
import { PixelCanvas, seededRandom } from '../pixels';

/** Height of a wall's visible front face, in pixels. */
const FACE = 24;
const TILE = 32;

/**
 * Placeholder backdrop painted from the room's areas. A painted image with the
 * same art ID replaces this without touching room data or game code.
 */
export function drawRoomBackdrop(room: RoomDef): PixelCanvas {
  const c = new PixelCanvas(room.width, room.height);
  const rnd = seededRandom(room.id.length * 977 + room.width);
  c.rect(0, 0, room.width, room.height, room.mood === 'deep' ? S.abyss : S.inkDeep);

  const byKind = (...kinds: Area['kind'][]) => room.areas.filter((a) => kinds.includes(a.kind));

  // Floors stay low-contrast so walls, water and characters carry the eye.
  for (const a of byKind('floor')) tiles(c, a, '#2A3F48', '#2C434C', '#243840', rnd);
  for (const a of byKind('alcove')) tiles(c, a, S.inkLift, '#20333B', '#18292F', rnd);
  for (const a of byKind('far-bank')) {
    tiles(c, a, '#223D3C', '#24403E', '#1B3232', rnd);
    // Cool reflected light near the water edge.
    for (let x = 0; x < 24; x += 1) c.rect(a.x + x, a.y, 1, a.h, P.seaGlass, 0.09 * (1 - x / 24));
  }
  for (const a of byKind('tender-bay')) tenderBay(c, a, rnd);
  for (const a of byKind('ground')) ground(c, a, S.moss, rnd);
  for (const a of byKind('far-shore')) {
    ground(c, a, S.mossDeep, rnd);
    for (let i = 0; i < 10; i += 1) {
      c.ellipse(a.x + 20 + rnd() * (a.w - 40), a.y + 20 + rnd() * (a.h - 40), 3 + rnd() * 4, 2 + rnd() * 2, S.slateDeep);
    }
  }
  for (const a of byKind('path')) path(c, a, rnd);
  for (const a of byKind('ledge')) ledge(c, a, rnd, room);
  for (const a of byKind('hall')) hall(c, a, rnd);
  for (const a of byKind('water')) water(c, a, rnd);
  for (const a of byKind('drop')) drop(c, a, rnd);
  for (const a of byKind('river')) river(c, a, rnd);
  // The slab itself is drawn in code; the backdrop shows where it belongs.
  for (const a of byKind('slab-lane')) slabLandings(c, a);
  if (room.mood === 'deep') darkenAwayFromLight(c, room);
  for (const a of byKind('wall')) wall(c, a, room, rnd);
  for (const a of byKind('cliff')) cliff(c, a, room, rnd);
  for (const a of byKind('doorway')) {
    if (a.y + a.h >= room.height) southDoorway(c, a);
    else doorway(c, a);
  }
  if (byKind('ledge').length > 0) cableRun(c, room);
  return c;
}

function tiles(c: PixelCanvas, a: Area, base: string, alt: string, grout: string, rnd: () => number): void {
  for (let ty = Math.floor(a.y / TILE); ty * TILE < a.y + a.h; ty += 1) {
    for (let tx = Math.floor(a.x / TILE); tx * TILE < a.x + a.w; tx += 1) {
      const x0 = Math.max(a.x, tx * TILE);
      const y0 = Math.max(a.y, ty * TILE);
      const x1 = Math.min(a.x + a.w, (tx + 1) * TILE);
      const y1 = Math.min(a.y + a.h, (ty + 1) * TILE);
      c.rect(x0, y0, x1 - x0, y1 - y0, (tx * 7 + ty * 3) % 5 === 0 ? alt : base);
      if (tx * TILE >= a.x) c.vline(tx * TILE, y0, y1 - 1, grout);
      if (ty * TILE >= a.y) c.hline(x0, x1 - 1, ty * TILE, grout);
      // Sparse wear: specks and an occasional hairline crack.
      for (let i = 0; i < 3; i += 1) c.px(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), S.slateLift, 0.6);
      if (rnd() < 0.12) {
        const sx = x0 + 6 + rnd() * 18;
        const sy = y0 + 6 + rnd() * 18;
        c.line(sx, sy, sx + 4 + rnd() * 5, sy + 2 + rnd() * 4, grout);
      }
    }
  }
}

function tenderBay(c: PixelCanvas, a: Area, rnd: () => number): void {
  // Leg scrapes in the floor and a cable groove running to the water.
  for (let i = 0; i < 14; i += 1) {
    const x = a.x + 10 + rnd() * (a.w - 30);
    const y = a.y + 10 + rnd() * (a.h - 20);
    c.line(x, y, x + 6 + rnd() * 8, y + (rnd() - 0.5) * 4, P.seaGlass, 0.22);
  }
  // A dark docking recess behind and under the tender, so its pale shell
  // plates never merge with the floor (ART_DIRECTION.md, Ceramic Depths).
  const rx = a.x + 20;
  const ry = a.y + 20;
  const rw = a.w - 30;
  const rh = a.h - 46;
  const r = 7;
  const span = (y: number): [number, number] => {
    // Rounded corners.
    const dy = y < ry + r ? ry + r - y : y > ry + rh - r ? y - (ry + rh - r) : 0;
    const inset = dy > 0 ? r - Math.round(Math.sqrt(r * r - dy * dy)) : 0;
    return [rx + inset, rx + rw - 1 - inset];
  };
  c.rows(ry - 2, ry + rh + 1, (y) => {
    const [l, rr] = span(Math.min(ry + rh, Math.max(ry, y)));
    return [l - 2, rr + 2];
  }, S.inkDeep, 0.7);
  c.rows(ry, ry + rh, span, S.abyss);
  // The far inner wall, lit faintly, with iron ribs.
  c.rows(ry, ry + 8, span, S.iron);
  c.rows(ry, ry, span, S.ironLift);
  for (let x = rx + 10; x < rx + rw - 6; x += 12) c.vline(x, ry + 2, ry + 7, S.inkLift);
  c.rows(ry + 9, ry + 10, span, S.inkDeep);
  // Near lip catches the light.
  const [l0, r0] = span(ry + rh);
  c.hline(l0, r0, ry + rh, S.porcelainShade);
  c.hline(l0, r0, ry + rh + 1, S.slateDeep);
  // Polished contact points where its feet always stand.
  for (const fx of [0.22, 0.42, 0.6, 0.8]) c.ellipse(rx + rw * fx, ry + rh - 8, 5, 2, S.inkLift, 0.9);
  // Cable groove from the recess out to the water.
  const gy = ry + Math.round(rh * 0.55);
  c.hline(rx + rw, a.x + a.w + 16, gy, S.inkDeep);
  c.hline(rx + rw, a.x + a.w + 16, gy + 1, S.slateLift, 0.5);
}

/**
 * Worn landing plates on both curbs where the slab's ends rest, each with a
 * yellow step, so an empty lane reads as a crossing that is missing.
 */
function slabLandings(c: PixelCanvas, a: Area): void {
  for (const [x, w] of [
    [a.x - 14, 14],
    [a.x + a.w, 14],
  ] as const) {
    c.rect(x, a.y, w, a.h, S.porcelainShade);
    c.hline(x, x + w - 1, a.y, P.porcelain);
    c.hline(x, x + w - 1, a.y + a.h - 1, S.slateDeep);
    c.vline(x + Math.floor(w / 2), a.y + 1, a.y + a.h - 2, S.slateLift);
    // Yellow step at the water's edge.
    const edge = x < a.x ? x + w - 3 : x;
    for (let y = a.y + 1; y < a.y + a.h - 1; y += 1) c.hline(edge, edge + 2, y, Math.floor((y - a.y) / 5) % 2 === 0 ? P.ochre : S.ochreDeep);
    c.line(x + 3, a.y + 8, x + 6, a.y + 12, S.slateLift);
  }
}

/**
 * Underground light: lamps at the lift and cold light off the water; the rest
 * falls into shadow. Baked into the placeholder; a painted backdrop brings its own.
 */
function darkenAwayFromLight(c: PixelCanvas, room: RoomDef): void {
  // Each light is a rect (a point when w = h = 0) with a falloff radius.
  const lights: { x: number; y: number; w: number; h: number; r: number }[] = [];
  for (const a of room.areas) {
    if (a.kind === 'lift-pad') lights.push({ x: a.x + a.w / 2, y: a.y + a.h / 2, w: 0, h: 0, r: 210 });
    if (a.kind === 'alcove') lights.push({ x: a.x + a.w / 2, y: a.y + a.h, w: 0, h: 0, r: 120 });
    if (a.kind === 'water') lights.push({ x: a.x + a.w / 2, y: a.y, w: 0, h: a.h, r: 200 });
    if (a.kind === 'tender-bay') lights.push({ x: a.x + a.w / 2, y: a.y + a.h / 2, w: 0, h: 0, r: 170 });
    // The hall beyond the far bank's lip gives off a faint glow from below.
    if (a.kind === 'hall') lights.push({ x: a.x, y: 96, w: 0, h: a.h - 128, r: 260 });
    if (a.kind === 'doorway' && a.y + a.h >= room.height) lights.push({ x: a.x + a.w / 2, y: a.y, w: 0, h: 0, r: 130 });
  }
  for (let y = 0; y < c.height; y += 1) {
    for (let x = 0; x < c.width; x += 1) {
      let lit = 0;
      for (const l of lights) {
        const dx = Math.max(l.x - x, 0, x - (l.x + l.w));
        const dy = Math.max(l.y - y, 0, y - (l.y + l.h));
        const d = Math.hypot(dx, dy) / l.r;
        if (d < 1) lit = Math.max(lit, 1 - d * d);
      }
      // Fine steps: coarse bands showed as rings on the quiet floor.
      const shade = Math.round((1 - lit) * 24) / 24;
      if (shade > 0) c.px(x, y, '#060C0F', shade * 0.4);
    }
  }
}

function water(c: PixelCanvas, a: Area, rnd: () => number): void {
  c.rect(a.x, a.y, a.w, a.h, S.abyss);
  // Darker toward the banks, a faint cold band down the middle.
  for (let x = 0; x < 6; x += 1) {
    c.vline(a.x + x, a.y, a.y + a.h - 1, '#060C0F', 0.7 - x * 0.1);
    c.vline(a.x + a.w - 1 - x, a.y, a.y + a.h - 1, '#060C0F', 0.7 - x * 0.1);
  }
  c.rect(a.x + a.w / 2 - 10, a.y, 20, a.h, S.inkDeep, 0.6);
  for (let i = 0; i < a.h / 6; i += 1) {
    const x = a.x + 8 + rnd() * (a.w - 20);
    c.hline(x, x + 2 + rnd() * 6, a.y + rnd() * a.h, S.inkLift, 0.8);
  }
  // Ceramic curb along both banks.
  c.rect(a.x - 3, a.y, 3, a.h, S.porcelainShade);
  c.vline(a.x - 3, a.y, a.y + a.h - 1, P.porcelain);
  c.vline(a.x - 1, a.y, a.y + a.h - 1, S.iron);
  c.rect(a.x + a.w, a.y, 3, a.h, S.porcelainShade);
  c.vline(a.x + a.w, a.y, a.y + a.h - 1, S.iron);
  c.vline(a.x + a.w + 2, a.y, a.y + a.h - 1, S.ironLift);
  for (let y = a.y + 10; y < a.y + a.h; y += 16) {
    c.hline(a.x - 3, a.x - 2, y, S.iron);
    c.hline(a.x + a.w + 1, a.x + a.w + 2, y, S.inkLift);
  }
}

function river(c: PixelCanvas, a: Area, rnd: () => number): void {
  c.rect(a.x, a.y, a.w, a.h, S.river);
  for (let x = 0; x < 10; x += 1) {
    c.vline(a.x + x, a.y, a.y + a.h - 1, S.riverDeep, 0.8 - x * 0.08);
    c.vline(a.x + a.w - 1 - x, a.y, a.y + a.h - 1, S.riverDeep, 0.8 - x * 0.08);
  }
  // Flow streaks running downstream.
  for (let i = 0; i < a.h / 5; i += 1) {
    const x = a.x + 12 + rnd() * (a.w - 24);
    const y = a.y + rnd() * a.h;
    c.vline(x, y, y + 3 + rnd() * 8, S.seaGlassDeep, 0.55);
  }
  // Earth banks with a muddy lip, and reeds along both edges.
  c.rect(a.x - 3, a.y, 3, a.h, S.dirtDeep);
  c.vline(a.x - 3, a.y, a.y + a.h - 1, S.dirt);
  c.rect(a.x + a.w, a.y, 3, a.h, S.dirtDeep);
  c.vline(a.x + a.w + 2, a.y, a.y + a.h - 1, S.dirt);
  for (let y = a.y + 4; y < a.y + a.h - 8; y += 3 + Math.floor(rnd() * 9)) {
    for (const [bx, dir] of [
      [a.x - 5, -1],
      [a.x + a.w + 4, 1],
    ] as const) {
      const hgt = 3 + Math.floor(rnd() * 5);
      c.vline(bx, y, y + hgt, S.mossLift);
      c.px(bx + dir, y + 1, S.mossLift);
      c.px(bx - dir, y + hgt, S.mossDeep);
    }
  }
}

function ground(c: PixelCanvas, a: Area, base: string, rnd: () => number): void {
  c.rect(a.x, a.y, a.w, a.h, base);
  // Broad patches of darker and lighter growth break up the flat field.
  for (let i = 0; i < (a.w * a.h) / 5000; i += 1) {
    const x = a.x + rnd() * a.w;
    const y = a.y + rnd() * a.h;
    const rx = 10 + rnd() * 26;
    const ry = rx * (0.4 + rnd() * 0.3);
    c.ellipse(x, y, rx, ry, rnd() < 0.6 ? S.mossDeep : S.mossLift, 0.45);
  }
  for (let y = a.y; y < a.y + a.h; y += 1) {
    for (let x = a.x; x < a.x + a.w; x += 1) {
      const r = rnd();
      if (r < 0.035) c.px(x, y, S.mossDeep);
      else if (r < 0.05) c.px(x, y, S.mossLift);
    }
  }
  // Grass tufts.
  for (let i = 0; i < (a.w * a.h) / 900; i += 1) {
    const x = Math.floor(a.x + rnd() * (a.w - 4));
    const y = Math.floor(a.y + 2 + rnd() * (a.h - 4));
    c.px(x, y, S.mossLift);
    c.px(x + 1, y - 1, S.mossLift);
    c.px(x + 2, y, S.mossLift);
    c.px(x + 1, y, S.mossDeep);
  }
}

function path(c: PixelCanvas, a: Area, rnd: () => number): void {
  // Ragged edges so it reads as trodden earth, not a rectangle.
  for (let y = a.y; y < a.y + a.h; y += 1) {
    const l = a.x + Math.floor(rnd() * 3);
    const r = a.x + a.w - 1 - Math.floor(rnd() * 3);
    c.hline(l, r, y, S.dirt);
  }
  for (let i = 0; i < (a.w * a.h) / 20; i += 1) {
    c.px(a.x + 2 + rnd() * (a.w - 4), a.y + rnd() * a.h, rnd() < 0.5 ? S.dirtDeep : S.dirtLift);
  }
  // A few pebbles.
  for (let i = 0; i < (a.w * a.h) / 900; i += 1) {
    const x = a.x + 4 + rnd() * (a.w - 8);
    const y = a.y + 3 + rnd() * (a.h - 6);
    c.rect(x, y, 2, 1, S.porcelainShade, 0.8);
    c.px(x, y + 1, S.dirtDeep);
  }
}

function wall(c: PixelCanvas, a: Area, room: RoomDef, rnd: () => number): void {
  const hasFace = a.y + a.h < room.height && a.w > a.h / 2;
  const faceTop = hasFace ? a.y + a.h - FACE : a.y + a.h;
  // Wall top: dark iron mass with faint seams and rivets.
  c.rect(a.x, a.y, a.w, faceTop - a.y, S.inkDeep);
  const horizontal = a.w >= a.h;
  if (horizontal) {
    for (let y = a.y + 16; y < faceTop - 6; y += 22) c.hline(a.x, a.x + a.w - 1, y, S.inkLift);
  } else {
    for (let y = a.y + 20; y < a.y + a.h - 4; y += 48) c.hline(a.x, a.x + a.w - 1, y, S.inkLift);
  }
  for (let i = 0; i < (a.w * (faceTop - a.y)) / 700; i += 1) {
    c.px(a.x + 2 + rnd() * (a.w - 4), a.y + 2 + rnd() * Math.max(1, faceTop - a.y - 4), S.iron);
  }
  // Sea-glass rim where the top meets the room.
  if (hasFace) c.hline(a.x, a.x + a.w - 1, faceTop - 1, P.seaGlass);
  else if (a.y >= room.height - a.h) c.hline(a.x, a.x + a.w - 1, a.y, P.seaGlass);
  else if (a.x === 0) c.vline(a.x + a.w - 1, a.y, a.y + a.h - 1, P.seaGlass);
  else c.vline(a.x, a.y, a.y + a.h - 1, P.seaGlass);

  if (!hasFace) return;
  // Front face: ceramic plates on iron, with fractures and one fresh plate.
  c.rect(a.x, faceTop, a.w, FACE, S.iron);
  for (let row = 0; row < 2; row += 1) {
    const y = faceTop + 1 + row * 11;
    const offset = row % 2 === 0 ? 0 : 9;
    for (let x = a.x - offset; x < a.x + a.w; x += 18) {
      const x0 = Math.max(a.x, x + 1);
      const x1 = Math.min(a.x + a.w - 1, x + 16);
      if (x1 <= x0) continue;
      const fresh = rnd() < 0.05;
      c.rect(x0, y, x1 - x0 + 1, 10, fresh ? S.porcelainBright : P.porcelain);
      c.hline(x0, x1, y + 9, S.porcelainShade);
      c.hline(x0, x1, y, S.porcelainBright, 0.6);
      if (!fresh && rnd() < 0.25) {
        const cx = x0 + 3 + rnd() * 8;
        c.line(cx, y + 1, cx + 2, y + 5, P.ink);
        c.line(cx + 2, y + 5, cx + 1, y + 8, P.ink);
      }
    }
  }
  c.hline(a.x, a.x + a.w - 1, a.y + a.h - 1, P.ink);
  // Contact shadow on the floor below.
  for (let i = 0; i < 6; i += 1) c.rect(a.x, a.y + a.h + i, a.w, 1, P.ink, 0.4 - i * 0.06);
}

function cliff(c: PixelCanvas, a: Area, room: RoomDef, rnd: () => number): void {
  const hasFace = a.y + a.h < room.height && a.w > a.h / 2;
  const faceTop = hasFace ? a.y + a.h - FACE : a.y + a.h;
  // Rock top with a moss fringe toward the camp.
  c.rect(a.x, a.y, a.w, faceTop - a.y, S.slateDeep);
  for (let i = 0; i < (a.w * (faceTop - a.y)) / 40; i += 1) {
    c.px(a.x + rnd() * a.w, a.y + rnd() * (faceTop - a.y), rnd() < 0.5 ? P.slate : S.inkLift);
  }
  const blobs = Math.min(400, Math.floor((a.w * (faceTop - a.y)) / 260));
  for (let i = 0; i < blobs; i += 1) {
    c.ellipse(a.x + rnd() * a.w, a.y + rnd() * (faceTop - a.y), 2 + rnd() * 3, 1 + rnd() * 2, S.moss, 0.85);
  }
  const rim = (x0: number, y0: number, w: number, h: number) => c.rect(x0, y0, w, h, S.mossLift);
  if (hasFace) rim(a.x, faceTop - 2, a.w, 2);
  else if (a.y >= room.height - a.h) rim(a.x, a.y, a.w, 2);
  else if (a.x === 0) rim(a.x + a.w - 2, a.y, 2, a.h);
  else rim(a.x, a.y, 2, a.h);

  if (!hasFace) return;
  c.rect(a.x, faceTop, a.w, FACE, P.slate);
  for (let x = a.x; x < a.x + a.w; x += 1) {
    const r = rnd();
    if (r < 0.18) c.vline(x, faceTop + 2 + rnd() * 6, faceTop + 10 + rnd() * 12, S.slateDeep);
    else if (r < 0.26) c.vline(x, faceTop + 1, faceTop + 4 + rnd() * 8, S.slateLift);
  }
  c.hline(a.x, a.x + a.w - 1, a.y + a.h - 1, S.inkLift);
  for (let i = 0; i < 5; i += 1) c.rect(a.x, a.y + a.h + i, a.w, 1, P.ink, 0.3 - i * 0.05);
}

function doorway(c: PixelCanvas, a: Area): void {
  const r = Math.min(a.w / 2, 12);
  c.rows(a.y, a.y + a.h - 1, (y) => {
    const dy = y - a.y;
    if (dy >= r) return [a.x, a.x + a.w - 1];
    const inset = r - Math.sqrt(r * r - (r - dy) * (r - dy));
    return [a.x + inset, a.x + a.w - 1 - inset];
  }, S.porcelainShade);
  c.rows(a.y + 2, a.y + a.h - 1, (y) => {
    const dy = y - a.y - 2;
    const rr = r - 2;
    const x0 = a.x + 2;
    const x1 = a.x + a.w - 3;
    if (dy >= rr) return [x0, x1];
    const inset = rr - Math.sqrt(rr * rr - (rr - dy) * (rr - dy));
    return [x0 + inset, x1 - inset];
  }, '#05090B');
}

/**
 * A doorway through a south wall, seen from above: a dark gap with porcelain
 * jambs and a worn threshold, the way back.
 */
function southDoorway(c: PixelCanvas, a: Area): void {
  c.rect(a.x, a.y, a.w, a.h, '#05090B');
  c.rect(a.x - 4, a.y, 4, a.h, S.porcelainShade);
  c.vline(a.x - 4, a.y, a.y + a.h - 1, P.porcelain);
  c.rect(a.x + a.w, a.y, 4, a.h, S.porcelainShade);
  c.vline(a.x + a.w + 3, a.y, a.y + a.h - 1, S.slateLift);
  // Threshold, worn pale in the middle where feet go.
  c.rect(a.x, a.y, a.w, 3, S.slateLift);
  c.rect(a.x + 12, a.y, a.w - 24, 2, S.porcelainShade);
  c.hline(a.x, a.x + a.w - 1, a.y + 3, P.ink);
}

/** A far bank ledge: old ceramic paving over iron, cooler than the gallery floor. */
function ledge(c: PixelCanvas, a: Area, rnd: () => number, room: RoomDef): void {
  tiles(c, a, '#233B3D', '#25403F', '#1B3032', rnd);
  // Each plate a little lighter or darker than its neighbors, in whole steps.
  for (let ty = Math.floor(a.y / TILE); ty * TILE < a.y + a.h; ty += 1) {
    for (let tx = Math.floor(a.x / TILE); tx * TILE < a.x + a.w; tx += 1) {
      const step = ((tx * 5 + ty * 11 + (tx * ty) % 3) % 4) - 1.5;
      const x0 = Math.max(a.x, tx * TILE) + 1;
      const y0 = Math.max(a.y, ty * TILE) + 1;
      const w = Math.min(a.x + a.w, (tx + 1) * TILE) - x0;
      const h = Math.min(a.y + a.h, (ty + 1) * TILE) - y0;
      if (step > 0) c.rect(x0, y0, w, h, S.seaGlassDeep, 0.05 * step);
      else if (step < 0) c.rect(x0, y0, w, h, '#060C0F', -0.09 * step);
    }
  }
  const gapWest = room.areas.some((g) => (g.kind === 'water' || g.kind === 'drop') && g.x + g.w === a.x);
  const gapEast = room.areas.some((g) => (g.kind === 'water' || g.kind === 'drop') && g.x === a.x + a.w);

  // A worn track down the middle where something has walked for years: an
  // inlaid strip of long plates, rivets at the joints, scuffed along its middle.
  const mid = Math.round(a.x + a.w / 2);
  c.rect(mid - 12, a.y, 24, a.h, '#1D3436');
  c.vline(mid - 12, a.y, a.y + a.h - 1, S.slateDeep);
  c.vline(mid + 11, a.y, a.y + a.h - 1, '#142628');
  for (let y = a.y + 40; y < a.y + a.h; y += 80) {
    c.hline(mid - 12, mid + 11, y, '#142628');
    for (const rx of [mid - 9, mid + 8]) {
      c.px(rx, y + 3, S.porcelainShade, 0.7);
      c.px(rx, y - 4, S.porcelainShade, 0.7);
    }
  }
  for (let y = a.y + 2; y < a.y + a.h - 2; y += 1) {
    for (let x = mid - 18; x < mid + 18; x += 1) if (rnd() < 0.08) c.px(x, y, S.slateLift, 0.5);
  }

  // Along each edge that meets a gap: a darker, damp rim of plates with
  // rivets, and a worn dashed warning line where the footing ends.
  for (const side of [gapWest ? -1 : 0, gapEast ? 1 : 0]) {
    if (side === 0) continue;
    const edge = side < 0 ? a.x : a.x + a.w - 1;
    const inward = -side;
    for (let i = 0; i < 6; i += 1) c.vline(edge + inward * i, a.y, a.y + a.h - 1, '#060C0F', 0.38 - i * 0.055);
    for (let y = a.y + 8; y < a.y + a.h; y += 16) {
      c.px(edge + inward * 3, y, S.porcelainShade, 0.55);
      c.px(edge + inward * 3, y + 1, '#060C0F', 0.5);
    }
    const line = edge + inward * 10;
    for (let y = a.y + 4; y < a.y + a.h - 4; y += 12) {
      const run = 6 + Math.floor(rnd() * 3);
      if (rnd() < 0.18) continue;
      c.vline(line, y, y + run, rnd() < 0.5 ? P.ochre : S.ochreDeep, 0.8);
      c.vline(line + inward, y, y + run, S.ochreDeep, 0.5);
    }
  }

  // A drain grate and a patch of damp, one pair per ledge, away from the track.
  const gx = Math.round(a.x + (a.w > 170 ? a.w * 0.22 : a.w * 0.2));
  let gy = Math.round(a.y + a.h - 70);
  // The fresh plate (chosen here, drawn last) keeps clear of the grate.
  const fx = Math.floor((a.x + 8 + rnd() * (a.w - 48)) / 32) * 32;
  const fy = Math.floor((a.y + 64 + rnd() * (a.h - 128)) / 32) * 32;
  if (fx < gx + 30 && fx + 32 > gx - 4 && fy < gy + 44 && fy + 32 > gy - 4) gy = a.y + 40;
  c.rect(gx, gy, 26, 16, '#060C0F');
  c.rect(gx, gy, 26, 1, S.slateLift);
  for (let x = gx + 3; x < gx + 24; x += 4) c.vline(x, gy + 2, gy + 14, S.ironLift);
  c.hline(gx, gx + 25, gy + 15, S.slateDeep);
  c.ellipse(gx + 13, gy + 24, 18, 5, S.seaGlassDeep, 0.1);
  c.ellipse(gx + 13, gy + 24, 9, 2.5, S.seaGlassDeep, 0.1);

  // Hairline cracks across a few plates, stains where seams weep.
  for (let i = 0; i < Math.floor(a.w / 40); i += 1) {
    const sx = a.x + 14 + rnd() * (a.w - 28);
    const sy = a.y + 14 + rnd() * (a.h - 28);
    c.line(sx, sy, sx + 5 + rnd() * 8, sy + 3 + rnd() * 6, '#122325');
    c.line(sx + 1, sy, sx + 6 + rnd() * 6, sy + 3, S.slateLift, 0.18);
  }
  for (let i = 0; i < 3; i += 1) {
    c.ellipse(a.x + 10 + rnd() * (a.w - 20), a.y + 20 + rnd() * (a.h - 40), 4 + rnd() * 6, 2 + rnd() * 3, '#060C0F', 0.16);
  }

  // One freshly fired plate per ledge, chalk-white against the old ones.
  if (fx >= a.x && fx + 32 <= a.x + a.w) {
    c.rect(fx + 1, fy + 1, 31, 31, '#3A5552');
    c.hline(fx + 1, fx + 31, fy + 1, '#4A6763');
    c.vline(fx + 1, fy + 1, fy + 31, '#456260');
    c.hline(fx + 1, fx + 31, fy + 31, '#2C4442');
  }
}

/**
 * A drop: a shaft with nothing below. Ceramic curbs on both lips, the lined
 * walls falling away into dark, and a faint cold glint far down.
 */
function drop(c: PixelCanvas, a: Area, rnd: () => number): void {
  c.rect(a.x, a.y, a.w, a.h, '#04080A');
  // The shaft's inner walls, lit near the top edge and gone by the middle.
  for (let x = 0; x < 16; x += 1) {
    const fade = 1 - x / 16;
    c.vline(a.x + x, a.y, a.y + a.h - 1, S.inkLift, 0.55 * fade);
    c.vline(a.x + a.w - 1 - x, a.y, a.y + a.h - 1, S.inkDeep, 0.7 * fade);
  }
  // Courses of the lining, stepping down.
  for (let y = a.y + 6; y < a.y + a.h; y += 12) {
    c.hline(a.x + 1, a.x + 10, y, S.slateDeep, 0.8);
    c.hline(a.x + a.w - 11, a.x + a.w - 2, y + 6, S.inkLift, 0.8);
  }
  // A glint far below.
  for (let i = 0; i < a.h / 10; i += 1) {
    const x = a.x + a.w / 2 - 12 + rnd() * 24;
    c.px(x, a.y + rnd() * a.h, P.seaGlass, 0.12 + rnd() * 0.12);
  }
  // Curbs.
  c.rect(a.x - 3, a.y, 3, a.h, S.porcelainShade);
  c.vline(a.x - 3, a.y, a.y + a.h - 1, P.porcelain);
  c.vline(a.x - 1, a.y, a.y + a.h - 1, S.iron);
  c.rect(a.x + a.w, a.y, 3, a.h, S.porcelainShade);
  c.vline(a.x + a.w, a.y, a.y + a.h - 1, S.iron);
  c.vline(a.x + a.w + 2, a.y, a.y + a.h - 1, S.ironLift);
  for (let y = a.y + 6; y < a.y + a.h; y += 16) {
    c.hline(a.x - 3, a.x - 2, y, S.iron);
    c.hline(a.x + a.w + 1, a.x + a.w + 2, y, S.inkLift);
  }
}

/**
 * The winding hall past the overlook's lip: open dark, the edge of something
 * enormous curving down out of sight, and a warm glow far below. The overlook
 * illustration shows the rest.
 */
function hall(c: PixelCanvas, a: Area, rnd: () => number): void {
  c.rect(a.x, a.y, a.w, a.h, '#03070A');
  // The rim of the drum, a long pale arc dropping away.
  for (let y = a.y; y < a.y + a.h; y += 1) {
    const u = (y - a.y) / a.h;
    const x = a.x + 22 + Math.round(Math.sin(u * Math.PI) * 26);
    c.px(x, y, S.slateDeep);
    c.px(x + 1, y, S.inkLift);
    if (y % 9 === 0) c.hline(x - 4, x, y, S.slateDeep, 0.7);
  }
  // Warm light from far below.
  for (let i = 0; i < 40; i += 1) {
    c.px(a.x + rnd() * a.w, a.y + a.h * 0.55 + rnd() * a.h * 0.45, S.ochreDeep, 0.18 + rnd() * 0.2);
  }
  // The lip itself.
  c.rect(a.x, 96, 3, 320, S.porcelainShade);
  c.vline(a.x, 96, 415, P.porcelain);
  c.vline(a.x + 2, 96, 415, S.iron);
}

/**
 * The tender's cable run along the north wall's face, through brackets, from
 * a hole in the west wall out into the hall: how it travels the far bank.
 */
function cableRun(c: PixelCanvas, room: RoomDef): void {
  // Along the top of the wall, just behind the plated face.
  const y = 62;
  const end = room.areas.find((a) => a.kind === 'hall')?.x ?? room.width;
  for (let bx = 0; bx < end; bx += 96) {
    const next = Math.min(end + 40, bx + 96);
    for (let x = bx; x < next; x += 1) {
      const u = (x - bx) / (next - bx);
      const yy = y + Math.round(Math.sin(u * Math.PI) * 2);
      c.px(x, yy + 1, P.ink);
      c.px(x, yy, S.porcelainShade);
    }
    // Bracket.
    c.rect(bx + 94, y - 4, 4, 9, S.ironLift);
    c.hline(bx + 94, bx + 97, y - 4, S.porcelainShade);
    c.px(bx + 95, y, P.seaGlass);
  }
}

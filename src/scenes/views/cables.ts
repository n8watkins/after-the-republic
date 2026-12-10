import type Phaser from 'phaser';
import type { Vec } from '../../core/geometry';
import { PALETTE, SHADES, hexToInt } from '../../core/palette';

const INK = hexToInt(PALETTE.ink);
const LINE = hexToInt(SHADES.porcelainShade);
const TICK = hexToInt(SHADES.porcelainBright);

export interface CableStyle {
  /** Sideways bow at the middle, in pixels: downward for a level line. */
  sag: number;
  /**
   * Marks along the line that travel with it, so a driven line reads as
   * moving even in a still frame. Offset in px; omit for a still line.
   */
  run?: number;
  /** Spacing of the travel marks. */
  spacing?: number;
}

/**
 * A cable drawn as whole pixels: a one-pixel line over a dark under-edge,
 * bowed by `sag` (downward for a mostly level line, sideways for a steep one).
 * Returns the length drawn, so callers can chain segments and keep the travel
 * marks continuous across pulleys.
 */
export function drawCable(gfx: Phaser.GameObjects.Graphics, a: Vec, b: Vec, style: CableStyle, startAt = 0): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // Bow perpendicular to the line, toward the floor (positive y) where possible.
  let n = { x: -dy / len, y: dx / len };
  if (n.y < 0 || (n.y === 0 && n.x < 0)) n = { x: -n.x, y: -n.y };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const spacing = style.spacing ?? 9;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const bow = style.sag * 4 * u * (1 - u);
    const x = Math.round(a.x + dx * u + n.x * bow);
    const y = Math.round(a.y + dy * u + n.y * bow);
    gfx.fillStyle(INK, 1).fillRect(x, y, 1, 2);
    let color = LINE;
    if (style.run !== undefined) {
      const along = startAt + u * len - style.run;
      if (((along % spacing) + spacing) % spacing < 2) color = TICK;
    }
    gfx.fillStyle(color, 1).fillRect(x, y - 1, 1, 1);
  }
  return startAt + len;
}

/** A small pulley: an iron wheel with a bright hub. */
export function drawPulley(gfx: Phaser.GameObjects.Graphics, at: Vec, turn = 0): void {
  const x = Math.round(at.x);
  const y = Math.round(at.y);
  gfx.fillStyle(INK, 1).fillCircle(x, y, 4);
  gfx.fillStyle(hexToInt(SHADES.ironLift), 1).fillCircle(x, y, 3);
  gfx.fillStyle(TICK, 1).fillRect(x, y, 1, 1);
  // One spoke, so a turning wheel shows it.
  const a = turn * 0.25;
  gfx.fillStyle(LINE, 1).fillRect(Math.round(x + Math.cos(a) * 2), Math.round(y + Math.sin(a) * 2), 1, 1);
}

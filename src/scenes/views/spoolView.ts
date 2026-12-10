import Phaser from 'phaser';
import type { Vec } from '../../core/geometry';
import { PALETTE, SHADES, hexToInt } from '../../core/palette';
import { SPOOL, lineIsTight, spoolHeight, type SpoolSim } from '../../core/spool';

const INK = hexToInt(PALETTE.ink);
const LINE = hexToInt(SHADES.porcelainShade);
const LINE_BRIGHT = hexToInt(SHADES.porcelainBright);

/**
 * Draws one spool: the piece itself, its line back to the holder and its
 * shadow on the floor. The tender and the explorer each own one, so the
 * spool looks, spins and arcs the same in both hands.
 */
export class SpoolView {
  readonly sprite: Phaser.GameObjects.Image;
  private readonly line: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Image;
  private spin = 0;
  private lastPhase: SpoolSim['phase'] = 'stowed';
  private twangMs = 0;

  constructor(scene: Phaser.Scene) {
    this.line = scene.add.graphics();
    this.shadow = scene.add.image(0, 0, 'shadow').setVisible(false).setAlpha(0.7);
    this.sprite = scene.add.image(0, 0, 'item.spool').setVisible(false);
  }

  /**
   * @param hand screen point where the line leaves the holder
   * @param stowedAt where to draw the spool while carried (null hides it)
   */
  update(sim: SpoolSim, hand: Vec, stowedAt: Vec | null, dtMs: number, stowedDepth = 0): void {
    if (sim.phase === 'taut' && this.lastPhase !== 'taut') this.twangMs = 220;
    this.lastPhase = sim.phase;
    this.twangMs = Math.max(0, this.twangMs - dtMs);

    this.line.clear();
    if (sim.phase === 'stowed') {
      this.shadow.setVisible(false);
      if (stowedAt) {
        this.sprite.setVisible(true).setPosition(Math.round(stowedAt.x), Math.round(stowedAt.y)).setRotation(0).setDepth(stowedDepth);
      } else {
        this.sprite.setVisible(false);
      }
      return;
    }

    const h = spoolHeight(sim);
    const at = { x: Math.round(sim.tip.x), y: Math.round(sim.tip.y - h) };
    // Spins while it flies, reels or winds back; still while it holds.
    const spinning = sim.phase === 'flying' || sim.phase === 'reeling' || sim.phase === 'retracting';
    if (spinning) this.spin += (dtMs / 1000) * (sim.phase === 'flying' ? 22 : 14) * (sim.dir.x < 0 ? -1 : 1);
    // Quarter turns only, so the pixels stay crisp.
    this.sprite
      .setVisible(true)
      .setPosition(at.x, at.y)
      .setRotation(Math.round(this.spin / (Math.PI / 2)) * (Math.PI / 2))
      .setDepth(Math.round(sim.tip.y) + 2);
    this.shadow
      .setVisible(true)
      .setPosition(Math.round(sim.tip.x), Math.round(sim.tip.y))
      .setScale(Math.max(0.45, 1 - (h - SPOOL.carryHeight) / 30) * 0.75)
      .setDepth(Math.round(sim.tip.y) - 1);

    // The line: tight and straight, or sagging while it pays out or slackens.
    const sag = lineIsTight(sim) ? 0 : sim.phase === 'slack' ? 9 : sim.phase === 'flying' ? 3 : 5;
    const wobble = this.twangMs > 0 ? Math.sin(this.twangMs * 0.12) * (this.twangMs / 220) * 3 : 0;
    this.line.setDepth(Math.max(Math.round(sim.tip.y), Math.round(hand.y + SPOOL.carryHeight)) + 1);
    this.drawLine(hand, at, sag + wobble, this.twangMs > 0 ? LINE_BRIGHT : LINE);
  }

  /** A one-pixel line with a dark under-edge, stepped pixel by pixel. */
  private drawLine(a: Vec, b: Vec, sag: number, color: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const x = Math.round(a.x + (b.x - a.x) * u);
      const y = Math.round(a.y + (b.y - a.y) * u + sag * 4 * u * (1 - u));
      this.line.fillStyle(INK, 1).fillRect(x, y, 1, 2);
      this.line.fillStyle(color, 1).fillRect(x, y - 1, 1, 1);
    }
  }

  setVisible(visible: boolean): void {
    this.sprite.setVisible(visible);
    this.line.setVisible(visible);
    this.shadow.setVisible(visible);
  }

  destroy(): void {
    this.sprite.destroy();
    this.line.destroy();
    this.shadow.destroy();
  }
}

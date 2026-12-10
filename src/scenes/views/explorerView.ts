import type Phaser from 'phaser';
import { ART } from '../../art/registry';
import { EXPLORER_FRAMES, type ArtId } from '../../core/artIds';
import { MOVE, attackArc, isInvulnerable, type ExplorerSim } from '../../core/explorer';

const SHADOW_DEPTH = -7000;

/**
 * The explorer on screen: the sprite in their own cloak, the contact shadow,
 * the swing arc and the bar, dust from a dodge, and the fall.
 */
export class ExplorerView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly swing: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Image;
  private lastDodgeCount = 0;
  private fallen = false;

  constructor(
    private readonly scene: Phaser.Scene,
    art: ArtId,
  ) {
    this.shadow = scene.add.image(0, 0, 'shadow').setDepth(SHADOW_DEPTH);
    const entry = ART[art];
    this.sprite = scene.add.sprite(0, 0, art, 0).setOrigin(entry.origin.x, entry.origin.y);
    this.swing = scene.add.image(0, 0, 'fx.swing').setVisible(false);
    this.bar = scene.add.image(0, 0, 'item.pry-bar').setOrigin(0.12, 0.5).setVisible(false);
  }

  /** Lie down where they are (the death beat). */
  fall(): void {
    this.fallen = true;
    this.sprite.setFrame(EXPLORER_FRAMES.fallen).setFlipX(false).setAlpha(1).clearTint();
    this.swing.setVisible(false);
    this.bar.setVisible(false);
  }

  sync(sim: ExplorerSim): void {
    const x = Math.round(sim.x);
    const y = Math.round(sim.y);
    this.sprite.setPosition(x, y).setDepth(y);
    this.shadow.setPosition(x, y - 1);
    if (this.fallen) return;

    let frame: number;
    if (sim.dodge) {
      frame = EXPLORER_FRAMES.dodge;
      this.sprite.setFlipX(sim.dodge.dir.x < 0);
    } else {
      const step = sim.moving ? Math.floor(sim.walkMs / 140) % 2 : 0;
      const set = sim.facing === 'up' ? EXPLORER_FRAMES.up : sim.facing === 'down' ? EXPLORER_FRAMES.down : EXPLORER_FRAMES.side;
      frame = set[step] ?? set[0];
      this.sprite.setFlipX(sim.facing === 'left');
    }
    this.sprite.setFrame(frame);
    // Blink after a hit (longer than any dodge's invulnerability); dim while dodging.
    const blinking = sim.invulnerableMs > MOVE.invulnerableMs && Math.floor(sim.invulnerableMs / 70) % 2 === 0;
    this.sprite.setAlpha(blinking ? 0.3 : isInvulnerable(sim) ? 0.78 : 1);

    if (sim.dodges !== this.lastDodgeCount) {
      this.lastDodgeCount = sim.dodges;
      this.puffDust(x, y);
    }

    const arc = attackArc(sim);
    if (arc && sim.attack) {
      const p = sim.attack.elapsedMs / MOVE.attackMs;
      const behind = sim.facing === 'up';
      const cx = Math.round(arc.x);
      const cy = Math.round(arc.y);
      this.swing
        .setVisible(true)
        .setPosition(cx, cy)
        .setRotation(arc.angle)
        .setAlpha(1 - p * 0.8)
        .setDepth(behind ? y - 1 : y + 1);
      const barAngle = arc.angle - arc.halfArc + p * 2 * arc.halfArc;
      this.bar
        .setVisible(true)
        .setPosition(Math.round(cx + Math.cos(barAngle) * 4), Math.round(cy + Math.sin(barAngle) * 4))
        .setRotation(barAngle)
        .setDepth(behind ? y - 0.5 : y + 2);
    } else {
      this.swing.setVisible(false);
      this.bar.setVisible(false);
    }
  }

  private puffDust(x: number, y: number): void {
    for (const dx of [-5, 5]) {
      const d = this.scene.add.image(x + dx, y - 2, 'fx.dust').setDepth(y - 1);
      this.scene.tweens.add({ targets: d, alpha: 0, y: y - 6, x: x + dx * 2, duration: 320, onComplete: () => d.destroy() });
    }
  }
}

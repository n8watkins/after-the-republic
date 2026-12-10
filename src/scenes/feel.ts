import Phaser from 'phaser';

/**
 * Game feel, in one place: hit stop, flashes, camera shake and sparks.
 * The numbers are in FEEL so they can be tuned together.
 */
export const FEEL = {
  /** Freeze on landing a pry bar hit. */
  hitStopMs: 70,
  /** Freeze when the explorer is struck. */
  hurtStopMs: 110,
  flashMs: 80,
  /** Camera shake: [duration ms, intensity as a fraction of the view]. */
  launchShake: [110, 0.0035],
  hurtShake: [180, 0.007],
  wreckShake: [380, 0.009],
  sparkCount: 5,
} as const;

export class Feel {
  private stopMs = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /** Freeze the action for a moment. Overlapping stops do not add up. */
  hitStop(ms: number): void {
    this.stopMs = Math.max(this.stopMs, ms);
  }

  /** Consume frame time; true while the action is frozen. */
  frozen(dtMs: number): boolean {
    if (this.stopMs <= 0) return false;
    this.stopMs -= dtMs;
    return true;
  }

  get stopping(): boolean {
    return this.stopMs > 0;
  }

  flash(targets: (Phaser.GameObjects.Sprite | Phaser.GameObjects.Image)[], color = 0xffffff, ms: number = FEEL.flashMs): void {
    for (const t of targets) t.setTintFill(color);
    this.scene.time.delayedCall(ms, () => {
      for (const t of targets) if (t.active) t.clearTint();
    });
  }

  shake([ms, intensity]: readonly [number, number]): void {
    this.scene.cameras.main.shake(ms, intensity, true);
  }

  /** A burst of sparks flying out from a point, mostly away from `dir`'s opposite. */
  sparks(x: number, y: number, depth: number, count: number = FEEL.sparkCount, dir?: { x: number; y: number }): void {
    for (let i = 0; i < count; i += 1) {
      // Spread evenly (no randomness): a fan around dir, or a full ring.
      const base = dir ? Math.atan2(dir.y, dir.x) : 0;
      const spread = dir ? Math.PI * 0.9 : Math.PI * 2;
      const a = base - spread / 2 + (spread * (i + 0.5)) / count;
      const dist = 10 + (i % 3) * 5;
      const s = this.scene.add.image(Math.round(x), Math.round(y), 'fx.spark').setDepth(depth);
      this.scene.tweens.add({
        targets: s,
        x: Math.round(x + Math.cos(a) * dist),
        y: Math.round(y + Math.sin(a) * dist + 3),
        alpha: 0,
        scale: 0.5,
        duration: 240 + (i % 2) * 60,
        ease: 'Quad.easeOut',
        onComplete: () => s.destroy(),
      });
    }
  }
}

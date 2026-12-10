import type Phaser from 'phaser';
import { BODY_CENTER_Y, facingFromVector, type ExplorerSim } from '../core/explorer';
import type { Rect, Vec } from '../core/geometry';
import { createGrapple, fireGrapple, grappleLocks, stepGrapple, type Grapple } from '../core/grapple';
import { PALETTE, hexToInt } from '../core/palette';
import { SPOOL, planCast, type Anchor } from '../core/spool';
import type { GameSession } from '../game/session';
import { SpoolView } from './views/spoolView';

const REEL_CLICK_MS = 70;
const SEA = hexToInt(PALETTE.seaGlass);

/**
 * The spool in the explorer's hands: right click fires it toward the mouse;
 * at a marked anchor in range it latches and reels the explorer across.
 * Same rules (src/core/spool.ts), same look, same sounds as the tender's.
 */
export class PlayerSpool {
  readonly grapple: Grapple;
  private readonly view: SpoolView;
  private readonly reticle: Phaser.GameObjects.Graphics;
  private reelClickMs = 0;
  private time = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly session: GameSession,
    at: Vec,
    private readonly anchors: readonly Anchor[],
  ) {
    this.grapple = createGrapple(at);
    this.view = new SpoolView(scene);
    this.reticle = scene.add.graphics().setDepth(100000);
  }

  get locks(): boolean {
    return grappleLocks(this.grapple);
  }

  /** Fire toward the aim point if the spool is in hand. Returns whether it left. */
  fire(sim: ExplorerSim, aim: Vec, blockers: readonly Rect[]): boolean {
    const events = fireGrapple(this.grapple, sim, aim, this.anchors, blockers);
    if (events.length === 0) return false;
    sim.facing = facingFromVector({ x: aim.x - sim.x, y: aim.y - (sim.y - BODY_CENTER_Y) }, sim.facing);
    this.session.sfx.play('launch');
    return true;
  }

  update(dtMs: number, sim: ExplorerSim, solids: readonly Rect[]): void {
    this.time += dtMs;
    for (const e of stepGrapple(this.grapple, sim, dtMs, this.anchors, solids)) {
      if (e.type === 'taut') this.session.sfx.play('taut');
      else if (e.type === 'blocked') this.session.sfx.play('clank');
      else if (e.type === 'stowed') this.session.sfx.play('stow', 0.6);
      else if (e.type === 'arrived') {
        // Across: a reload puts them here, on the far side.
        this.session.store.update((s) => {
          s.explorer.x = sim.x;
          s.explorer.y = sim.y;
          s.explorer.facing = sim.facing;
        });
        this.session.save();
      }
    }
    if (this.grapple.spool.phase === 'reeling') {
      this.reelClickMs -= dtMs;
      if (this.reelClickMs <= 0) {
        this.session.sfx.play('reel');
        this.reelClickMs = REEL_CLICK_MS;
      }
    } else {
      this.reelClickMs = 0;
    }
    this.draw(sim, dtMs);
  }

  /** Draw only (hit stop). */
  draw(sim: ExplorerSim, dtMs = 0): void {
    const hand = { x: Math.round(sim.x), y: Math.round(sim.y) - SPOOL.carryHeight };
    this.view.update(this.grapple.spool, hand, null, dtMs);
  }

  /**
   * While the spool is in hand, mark the anchor a shot at the mouse would
   * latch onto, so the player knows before firing.
   */
  aimAt(sim: ExplorerSim, aim: Vec, blockers: readonly Rect[], carrying: boolean): Anchor | null {
    this.reticle.clear();
    if (!carrying || this.grapple.spool.phase !== 'stowed') return null;
    const plan = planCast({ x: sim.x, y: sim.y }, { x: aim.x, y: aim.y + SPOOL.carryHeight }, this.anchors, blockers);
    const anchor = plan.anchorId ? this.anchors.find((a) => a.id === plan.anchorId) ?? null : null;
    if (!anchor) return null;
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 0.01);
    const cx = anchor.x;
    const cy = anchor.y - SPOOL.carryHeight;
    this.reticle.lineStyle(1, SEA, pulse);
    // Four corner ticks around the anchor's latch point.
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const x = cx + sx * 9;
      const y = cy + sy * 9;
      this.reticle.lineBetween(x, y, x - sx * 4, y);
      this.reticle.lineBetween(x, y, x, y - sy * 4);
    }
    return anchor;
  }
}

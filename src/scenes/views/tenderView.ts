import Phaser from 'phaser';
import type { Vec } from '../../core/geometry';
import { PALETTE, SHADES, hexToInt } from '../../core/palette';
import { SPOOL } from '../../core/spool';
import { TENDER, mountPoint, slabRect, type TenderSim } from '../../core/tender';
import { SpoolView } from './spoolView';

const CORAL = hexToInt(PALETTE.coral);
const SEA = hexToInt(PALETTE.seaGlass);
const WRECK_TINT = 0x8d9a9a;

/** Depth band for things on the water and the floor, under every character. */
const SLAB_DEPTH = -8500;
const LANE_DEPTH = -6900;

/**
 * Six legs, facing east: back row behind the body, front row in front.
 * x is the hip's offset from the feet center, y the hip height above the feet.
 */
const LEGS = [
  { x: -18, y: 22, back: true, splay: -0.14 },
  { x: 2, y: 22, back: true, splay: 0.02 },
  { x: 22, y: 22, back: true, splay: 0.16 },
  { x: -25, y: 19, back: false, splay: -0.2 },
  { x: -4, y: 19, back: false, splay: -0.02 },
  { x: 17, y: 19, back: false, splay: 0.2 },
] as const;
/** Back legs sit in shadow, so the two rows read apart. */
const BACK_LEG_TINT = 0xa7b3b0;

/**
 * The tender drawn from its parts and moved in code: legs step and splay,
 * the body braces, the horn turns toward the explorer, the spool detaches.
 * Also draws its slab, its firing lane and its line.
 */
export class TenderView {
  private readonly legs: Phaser.GameObjects.Image[];
  private readonly body: Phaser.GameObjects.Image;
  private readonly arch: Phaser.GameObjects.Image;
  private readonly horn: Phaser.GameObjects.Image;
  private readonly lamp: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly slab: Phaser.GameObjects.Image;
  private readonly tether: Phaser.GameObjects.Graphics;
  private readonly lane: Phaser.GameObjects.Graphics;
  readonly spool: SpoolView;
  private shakeMs = 0;
  private time = 0;

  /** `withSlab: false` draws the tender alone (on the far bank, away from its slab). */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly withSlab = true,
  ) {
    this.slab = scene.add.image(0, 0, 'prop.slab').setOrigin(0, 0).setDepth(SLAB_DEPTH).setVisible(withSlab);
    this.tether = scene.add.graphics().setDepth(SLAB_DEPTH + 1);
    this.lane = scene.add.graphics().setDepth(LANE_DEPTH);
    this.shadow = scene.add.ellipse(0, 0, 70, 14, hexToInt(SHADES.abyss), 0.55).setDepth(LANE_DEPTH - 1);
    this.legs = LEGS.map(() => scene.add.image(0, 0, 'tender.leg').setOrigin(0.5, 0.1));
    this.body = scene.add.image(0, 0, 'tender.body').setOrigin(0.5, 1);
    this.arch = scene.add.image(0, 0, 'tender.arch').setOrigin(0.5, 1);
    this.horn = scene.add.image(0, 0, 'tender.horn').setOrigin(0.08, 0.5);
    this.lamp = scene.add.graphics();
    this.spool = new SpoolView(scene);
  }

  /** Every part that should flash when struck. */
  get parts(): Phaser.GameObjects.Image[] {
    return [this.body, this.arch, this.horn, ...this.legs];
  }

  /** A short jolt when hit. */
  jolt(): void {
    this.shakeMs = 120;
  }

  /** Where the spool socket is on screen (for sparks and the line). */
  socket(t: TenderSim): Vec {
    const m = mountPoint(t);
    return { x: m.x, y: m.y - SPOOL.carryHeight };
  }

  update(t: TenderSim, dtMs: number): void {
    this.time += dtMs;
    this.shakeMs = Math.max(0, this.shakeMs - dtMs);
    const { x: hx, y: hy } = t.setup.home;
    const f = t.facing;
    const wreck = t.mode === 'defeated';
    const secs = this.time / 1000;

    // Brace: the body sinks and the legs splay. Full while bracing, marking
    // and launching; partly while reeling the slab (it is heavy).
    let brace = 0;
    if (t.mode === 'hostile') {
      if (t.phase === 'brace') brace = Math.min(1, t.phaseMs / 220);
      else if (t.phase === 'mark' || t.phase === 'launch') brace = 1;
      else if (t.phase === 'rewind') brace = 0.2;
    } else if (t.mode === 'working') {
      if (t.spool.phase === 'reeling' || t.spool.phase === 'taut') brace = 0.55;
      else if (t.phase === 'aim') brace = Math.min(0.4, t.phaseMs / 600);
      if (t.warnMs > 0) brace = Math.max(brace, 0.5);
    }
    // Breathing idle, and a tremble while marking the lane.
    const breathe = wreck ? 0 : Math.round(Math.sin(secs * 1.6) * 0.6);
    const tremble = t.phase === 'mark' ? (Math.floor(this.time / 50) % 2 === 0 ? 1 : 0) : 0;
    const jolt = this.shakeMs > 0 ? (Math.floor(this.shakeMs / 30) % 2 === 0 ? 1 : -1) : 0;
    const sink = wreck ? 10 : Math.round(brace * 4);
    const bodyX = hx + jolt + tremble;
    const bodyY = hy - 12 + sink + breathe;

    this.shadow.setPosition(hx, hy - 2);
    this.body.setPosition(bodyX, bodyY).setFlipX(f < 0).setDepth(hy).setRotation(wreck ? 0.07 * f : 0);
    this.arch
      .setPosition(bodyX - 6 * f + (wreck ? 4 * f : 0), bodyY - 20 + (wreck ? 3 : 0))
      .setFlipX(f < 0)
      .setDepth(hy - 0.5)
      .setRotation(wreck ? -0.14 * f : 0);

    // Legs: an idle shuffle (one tripod lifts now and then), splay when braced,
    // flat out when wrecked.
    const stepCycle = (secs % 2.6) / 2.6;
    const tripod = Math.floor(secs / 2.6) % 2;
    LEGS.forEach((leg, i) => {
      const img = this.legs[i];
      if (!img) return;
      const lifting = !wreck && brace < 0.3 && i % 2 === tripod && stepCycle < 0.18;
      const lift = lifting ? Math.round(Math.sin((stepCycle / 0.18) * Math.PI) * 2) : 0;
      const splay = wreck ? leg.splay * 5 + 0.4 * Math.sign(leg.x || 1) : leg.splay * (1 + brace * 1.4);
      img
        .setPosition(bodyX + leg.x * f, hy - leg.y + sink - lift)
        .setRotation(-splay * f)
        .setFlipX(f < 0)
        .setDepth(leg.back ? hy - 1 : hy + 1);
      if (wreck) img.setTint(WRECK_TINT);
      else if (leg.back && !img.isTinted) img.setTint(BACK_LEG_TINT);
    });

    // The horn turns toward what it is listening to.
    const hornPos = { x: bodyX + 27 * f, y: bodyY - 26 };
    let angle = Math.atan2(t.look.y - 16 - hornPos.y, t.look.x - hornPos.x);
    if (wreck) angle = f > 0 ? 1.3 : Math.PI - 1.3;
    this.horn
      .setPosition(hornPos.x, hornPos.y + (wreck ? 6 : 0))
      .setRotation(angle)
      .setFlipY(Math.abs(angle) > Math.PI / 2)
      .setDepth(hy + 0.5);

    if (wreck) {
      for (const p of [this.body, this.arch, this.horn]) p.setTint(WRECK_TINT);
    }

    this.drawLamp(t, bodyX, bodyY);
    if (this.withSlab) this.drawSlab(t, secs);
    this.drawLane(t);

    // The spool: in its socket, or out on its line.
    const socket = { x: bodyX + TENDER.mount.x * f, y: bodyY - 9 };
    this.spool.update(t.spool, socket, wreck ? null : socket, dtMs, hy + 2);
  }

  /**
   * The status lamp, readable without sound: sea glass while working or
   * rewinding (safe), blinking coral during the warning, solid coral while
   * bracing, marking and launching, dark when wrecked.
   */
  private drawLamp(t: TenderSim, bodyX: number, bodyY: number): void {
    this.lamp.clear();
    if (t.mode === 'defeated') return;
    let color = SEA;
    let on = true;
    if (t.mode === 'hostile') {
      color = t.phase === 'rewind' ? SEA : CORAL;
      if (t.phase === 'mark') on = Math.floor(t.phaseMs / 90) % 2 === 0;
    } else if (t.warnMs > 0) {
      color = CORAL;
      on = Math.floor(t.warnMs / 160) % 2 === 0;
    }
    const lx = t.facing > 0 ? bodyX - 32 + 19 : bodyX + 8;
    const ly = bodyY - 30 + 8;
    this.lamp.setDepth(t.setup.home.y + 0.6);
    if (!on) return;
    this.lamp.fillStyle(color, 0.3).fillRect(lx - 2, ly - 2, 9, 8);
    this.lamp.fillStyle(color, 1).fillRect(lx, ly, 5, 4);
  }

  private drawSlab(t: TenderSim, secs: number): void {
    const r = slabRect(t);
    const loose = t.drift > TENDER.slipDrift + 0.5 && t.mode !== 'defeated';
    const bob = loose ? Math.round(Math.sin(secs * 1.4) * 1.5) : 0;
    const sway = loose ? Math.round(Math.sin(secs * 0.7) * 1) : 0;
    this.slab.setPosition(r.x + sway, r.y + bob);
    if (t.mode === 'defeated') {
      // Sagged into the water for good: darker, half under.
      this.slab.setTint(0x6d8584).setAlpha(0.62).setCrop(0, 0, 96, 30);
    }

    // The line's hold on the slab: a short tether from its eye up to the line.
    this.tether.clear();
    const onSlab = t.spool.anchorId === t.setup.anchor.id;
    if (onSlab && (t.spool.phase === 'reeling' || t.spool.phase === 'holding' || t.spool.phase === 'slack' || t.spool.phase === 'taut')) {
      const eye = { x: r.x + 48 + sway, y: r.y + 3 + bob };
      const a = this.socket(t);
      const b = { x: t.spool.tip.x, y: t.spool.tip.y - SPOOL.carryHeight };
      const u = (eye.x - a.x) / (b.x - a.x || 1);
      const lineY = Math.round(a.y + (b.y - a.y) * u + (t.spool.phase === 'slack' ? 9 : 0));
      const top = Math.min(lineY, eye.y);
      const bottom = Math.max(lineY, eye.y);
      this.tether.fillStyle(hexToInt(PALETTE.ink), 1).fillRect(eye.x, top, 2, bottom - top + 1);
      this.tether.fillStyle(hexToInt(SHADES.porcelainShade), 1).fillRect(eye.x, top, 1, bottom - top + 1);
    }
  }

  /** The firing lane on the floor: a coral strip with chevrons marching out. */
  private drawLane(t: TenderSim): void {
    this.lane.clear();
    const lane = t.lane;
    if (!lane || (t.phase !== 'mark' && t.phase !== 'launch')) return;
    const p = t.phase === 'mark' ? Math.min(1, t.phaseMs / 800) : 1;
    // Pulses faster as the launch nears.
    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(t.phaseMs * (0.006 + p * 0.012)));
    const n = { x: -lane.dir.y, y: lane.dir.x };
    const half = 6;
    const end = { x: lane.from.x + lane.dir.x * lane.length, y: lane.from.y + lane.dir.y * lane.length };
    const quad = (s0: number, s1: number, w: number) => [
      new Phaser.Math.Vector2(lane.from.x + lane.dir.x * s0 + n.x * w, lane.from.y + lane.dir.y * s0 + n.y * w),
      new Phaser.Math.Vector2(lane.from.x + lane.dir.x * s1 + n.x * w, lane.from.y + lane.dir.y * s1 + n.y * w),
      new Phaser.Math.Vector2(lane.from.x + lane.dir.x * s1 - n.x * w, lane.from.y + lane.dir.y * s1 - n.y * w),
      new Phaser.Math.Vector2(lane.from.x + lane.dir.x * s0 - n.x * w, lane.from.y + lane.dir.y * s0 - n.y * w),
    ];
    this.lane.fillStyle(CORAL, 0.18 * pulse).fillPoints(quad(10, lane.length, half), true);
    this.lane.lineStyle(1, CORAL, 0.85 * pulse);
    for (const side of [-1, 1]) {
      this.lane.lineBetween(
        Math.round(lane.from.x + lane.dir.x * 10 + n.x * half * side),
        Math.round(lane.from.y + lane.dir.y * 10 + n.y * half * side),
        Math.round(end.x + n.x * half * side),
        Math.round(end.y + n.y * half * side),
      );
    }
    // Chevrons marching toward the end of the lane.
    const offset = (t.phaseMs * 0.08) % 18;
    this.lane.fillStyle(CORAL, 0.75 * pulse);
    for (let s = 16 + offset; s < lane.length - 6; s += 18) {
      const tip = { x: lane.from.x + lane.dir.x * (s + 5), y: lane.from.y + lane.dir.y * (s + 5) };
      const back = { x: lane.from.x + lane.dir.x * s, y: lane.from.y + lane.dir.y * s };
      this.lane.fillTriangle(tip.x, tip.y, back.x + n.x * 4, back.y + n.y * 4, back.x - n.x * 4, back.y - n.y * 4);
    }
    // Where it ends: a bar across the lane (at the pier when it gives cover).
    this.lane.lineStyle(2, lane.blocked ? hexToInt(PALETTE.porcelain) : CORAL, pulse);
    this.lane.lineBetween(end.x + n.x * (half + 2), end.y + n.y * (half + 2), end.x - n.x * (half + 2), end.y - n.y * (half + 2));
  }
}

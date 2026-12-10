import type Phaser from 'phaser';
import type { Vec } from '../../core/geometry';
import { PALETTE, SHADES, hexToInt } from '../../core/palette';
import { RIG } from '../../core/rig';
import { SPOOL } from '../../core/spool';
import { TENDER, slabRect, slackOpen, type TenderSim } from '../../core/tender';
import { drawCable, drawPulley } from './cables';

const OVERHEAD = 100000;
const WEIGHT_H = 36;
/** Where the bent pin sits through the rail and the weight's ear. */
const PIN_AT = { x: RIG.counterweight.x + 21, y: RIG.counterweight.y - 24 };
/** Travel marks run this fast while the tender reels or drives its line, px/s. */
const RUN_SPEED = 46;

/**
 * The gallery's rigging, drawn in code: the counterweight on its rails with
 * the bent pin, and the cable from it over two pulleys to the tender's arch.
 * The cable runs while the tender reels, sags while it is slack. Once the pin
 * is out the weight drops, the cable carries the slab instead, and the
 * surface line the tender latches onto runs up the wall.
 */
export class RigView {
  private readonly weight: Phaser.GameObjects.Image;
  private readonly pin: Phaser.GameObjects.Image;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  /** 0 jammed, 1 settled on the counterweight's seat. */
  private dropped: number;
  /** ms since the pin came out; -1 while it is in. */
  private pinMs: number;
  private run = 0;
  private surfaceRun = 0;
  private time = 0;

  constructor(scene: Phaser.Scene, freed: boolean) {
    const { x, y } = RIG.counterweight;
    scene.add.image(x, y + 8, 'prop.counterweight-rails').setOrigin(0.5, 1).setDepth(y - 24);
    this.weight = scene.add.image(x, y, 'prop.counterweight').setOrigin(0.5, 1).setDepth(y - 23);
    this.pin = scene.add.image(PIN_AT.x, PIN_AT.y, 'prop.pin').setDepth(y - 22);
    this.glow = scene.add.graphics().setDepth(y - 22.5);
    this.gfx = scene.add.graphics().setDepth(OVERHEAD);
    this.dropped = freed ? 1 : 0;
    this.pinMs = freed ? 10000 : -1;
  }

  /** The pin came out: it springs free and the weight drops onto its seat. */
  pull(): void {
    if (this.pinMs < 0) this.pinMs = 0;
  }

  update(t: TenderSim, dtMs: number): void {
    this.time += dtMs;
    const secs = this.time / 1000;
    const freed = this.pinMs >= 0;
    if (freed) {
      this.pinMs += dtMs;
      // Falls, then settles with a small bounce.
      const p = Math.min(1, this.pinMs / 520);
      this.dropped = p < 1 ? p * p : 1;
      if (this.pinMs > 520 && this.pinMs < 700) this.dropped = 1 - 0.12 * Math.sin(((this.pinMs - 520) / 180) * Math.PI);
    }
    const weightY = Math.round(RIG.counterweight.y + RIG.drop * this.dropped);
    this.weight.setY(weightY);
    this.drawPin(t, secs);

    const tip = t.spool.phase;
    const reeling = tip === 'reeling' || tip === 'taut';
    if (reeling) this.run += (RUN_SPEED * dtMs) / 1000;
    const driving = t.mode === 'allied' && t.phase === 'drive';
    if (driving) this.surfaceRun += (RUN_SPEED * dtMs) / 1000;

    const g = this.gfx;
    g.clear();
    const shackle = { x: RIG.counterweight.x, y: weightY - WEIGHT_H + 1 };
    const alcove = RIG.alcovePulley;
    // The chain up to the alcove pulley.
    drawCable(g, shackle, alcove, { sag: 0, run: freed ? undefined : this.run, spacing: 4 });
    if (!freed) {
      // To the tender: taut while it holds or reels, sagging while slack.
      const held = tip === 'holding' || reeling;
      const slack = tip === 'slack';
      const sag = slack ? 22 : held ? 1 : 9;
      const arch = { x: t.setup.home.x - 6 * t.facing, y: t.setup.home.y - 51 };
      const along = drawCable(g, alcove, RIG.bayPulley, { sag, run: this.run }, 0);
      drawCable(g, RIG.bayPulley, arch, { sag: slack ? 10 : held ? 0 : 5, run: this.run }, along);
      drawPulley(g, RIG.bayPulley, this.run);
    } else {
      // The weight holds the slab through the channel pulley.
      const slab = slabRect(t);
      const eye = { x: slab.x + 48, y: slab.y + 3 };
      drawCable(g, alcove, RIG.channelPulley, { sag: 1 });
      drawCable(g, RIG.channelPulley, eye, { sag: 0 });
      drawPulley(g, RIG.channelPulley);
      drawPulley(g, RIG.bayPulley);
    }
    drawPulley(g, alcove, this.run);
    this.drawSurfaceLine(g, t, secs, driving);
  }

  private drawPin(t: TenderSim, secs: number): void {
    this.glow.clear();
    if (this.pinMs < 0) {
      // Loose in its hole while the line is slack: a small wobble.
      const loose = slackOpen(t);
      const wobble = loose ? (Math.floor(secs * 12) % 2 === 0 ? 1 : 0) : 0;
      this.pin.setPosition(PIN_AT.x + wobble, PIN_AT.y).setRotation(0);
      // Once it agreed to the plan, the pin is the place to stand: a soft pulse.
      if (t.offered || loose) {
        const a = loose ? 0.55 + 0.35 * Math.sin(secs * 14) : 0.25 + 0.2 * Math.sin(secs * 3);
        this.glow.fillStyle(hexToInt(PALETTE.coral), a).fillCircle(PIN_AT.x, PIN_AT.y, loose ? 9 : 7);
      }
      return;
    }
    // Springs out in a short arc and lands on the alcove floor.
    const p = Math.min(1, this.pinMs / 420);
    const from: Vec = PIN_AT;
    const to: Vec = RIG.pinRest;
    const x = from.x + (to.x - from.x) * p;
    const y = from.y + (to.y - from.y) * p - Math.sin(p * Math.PI) * 14;
    this.pin.setPosition(Math.round(x), Math.round(y)).setRotation(p * 2.4).setDepth(p >= 1 ? to.y : RIG.counterweight.y - 22);
  }

  /** The surface cable comes down the north wall to a ring the tender latches onto. */
  private drawSurfaceLine(g: Phaser.GameObjects.Graphics, t: TenderSim, secs: number, driving: boolean): void {
    const ring = { x: TENDER.surface.x, y: TENDER.surface.y - SPOOL.carryHeight };
    const latched = t.spool.anchorId === TENDER.surface.id;
    const sway = latched ? 0 : Math.sin(secs * 0.9) * 2;
    drawCable(g, RIG.surfaceTop, { x: ring.x + sway, y: ring.y }, { sag: latched ? 0 : 3, run: driving ? -this.surfaceRun : undefined });
    g.fillStyle(hexToInt(PALETTE.ink), 1).fillCircle(Math.round(ring.x + sway), ring.y + 2, 3);
    g.fillStyle(hexToInt(SHADES.porcelainShade), 1).fillCircle(Math.round(ring.x + sway), ring.y + 2, 2);
    g.fillStyle(hexToInt(PALETTE.ink), 1).fillRect(Math.round(ring.x + sway), ring.y + 2, 1, 1);
  }
}

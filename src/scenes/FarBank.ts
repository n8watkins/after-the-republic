import type Phaser from 'phaser';
import {
  createCompanion,
  readyAt,
  seatOf,
  startRide,
  stepCompanion,
  stepRide,
  type Companion,
} from '../core/carry';
import { spoolBlockers } from '../core/crossing';
import type { ExplorerSim } from '../core/explorer';
import { normalize, type Rect } from '../core/geometry';
import { PALETTE, SHADES, hexToInt } from '../core/palette';
import type { CarryInteractable, Interactable, RoomDef } from '../core/rooms/types';
import { SPOOL, createSpool, releaseSpool } from '../core/spool';
import { FAR_FLAGS, hasFlag } from '../core/state';
import { SWEEP, boomAt, boomCrosses, clearFor, sweepAngle } from '../core/sweep';
import { TENDER, createTender, type TenderSim } from '../core/tender';
import type { GameSession } from '../game/session';
import { prepareOverlook } from '../ui/overlook';
import type { RoomFeature, SceneHooks } from './feature';
import type { Feel } from './feel';
import { TenderView } from './views/tenderView';

const IRON = hexToInt(SHADES.iron);
const IRON_LIFT = hexToInt(SHADES.ironLift);
const PORCELAIN = hexToInt(PALETTE.porcelain);
const CORAL = hexToInt(PALETTE.coral);
const INK = hexToInt(PALETTE.ink);
const SEA = hexToInt(PALETTE.seaGlass);
/** The boom's beam rides at the height a spool line crosses the gap. */
const BOOM_LIFT = SPOOL.carryHeight;
/** The cable run along the north wall (src/art/draw/backdrops.ts cableRun). */
const RUN_Y = 62;
const REEL_CLICK_MS = 70;
/** A key that closed the overlook does not reopen it. */
const REOPEN_GUARD_MS = 500;

/**
 * The far bank beyond the gallery: the turning boom over the third gap, the
 * allied tender travelling its cable run to carry the explorer across, and
 * the overlook at the end.
 */
export class FarBankFeature implements RoomFeature {
  private readonly companion: Companion | null;
  private readonly tender: TenderSim | null = null;
  private readonly view: TenderView | null = null;
  private readonly idleSpool = createSpool({ x: 0, y: 0 });
  private readonly boom: Phaser.GameObjects.Graphics;
  private readonly wake: Phaser.GameObjects.Graphics;
  private readonly hanger: Phaser.GameObjects.Graphics;
  private readonly blockList: Rect[];
  private clock = 0;
  private knocks = 0;
  private reelClickMs = 0;
  private overlookClosedAt = -Infinity;
  private readonly offTrigger: () => void;

  constructor(
    scene: Phaser.Scene,
    private readonly session: GameSession,
    private readonly room: RoomDef,
    private readonly feel: Feel,
    private readonly hooks: SceneHooks,
    ex: ExplorerSim,
  ) {
    const state = session.store.get();
    this.blockList = spoolBlockers(
      room.colliders,
      room.anchors.map((a) => a.id),
    );
    // The boom: its capstan in the water, the circle it has worn, and the beam.
    this.wake = scene.add.graphics().setDepth(-8900);
    scene.add.image(SWEEP.hub.x, SWEEP.hub.y, 'prop.capstan').setOrigin(0.5, 0.87).setDepth(SWEEP.hub.y);
    this.boom = scene.add.graphics().setDepth(SWEEP.hub.y + 1);
    this.hanger = scene.add.graphics();
    this.drawWake();

    if (state.outcome === 'alliance') {
      this.companion = createCompanion(room, ex);
      this.tender = createTender(
        { home: { ...this.companion.at }, anchor: { id: 'none', x: 0, y: 0 }, slabLane: { x: 0, y: 0, w: 0, h: 0 } },
        { health: TENDER.maxHealth, warned: true, defeated: false, allied: true, offered: true },
      );
      this.view = new TenderView(scene, false);
    } else {
      this.companion = null;
    }

    prepareOverlook(state.explorer.cloak);
    this.offTrigger = session.onTrigger((t) => {
      if (t === 'zone:farbank.overlook' && !hasFlag(session.store.get(), FAR_FLAGS.overlookSeen)) this.showOverlook(true);
    });
    session.farbank = {
      sweep: () => {
        const g = session.grapple;
        const ahead = g && g.spool.phase !== 'stowed' ? g.spool.tip : null;
        return {
          angle: sweepAngle(SWEEP, this.clock),
          clearMs: ahead && session.explorer ? clearFor(SWEEP, this.clock, session.explorer, ahead) : 0,
        };
      },
      companion: () =>
        this.companion
          ? {
              x: this.companion.at.x,
              y: this.companion.at.y,
              riding: this.companion.ride !== null,
              walking: this.companion.walking,
              carries: this.companion.carries,
              gap: this.companion.ride?.gap ?? null,
            }
          : null,
      knockbacks: () => this.knocks,
    };
    this.draw(0, ex);
  }

  dispose(): void {
    this.offTrigger();
    this.session.farbank = null;
  }

  get locksExplorer(): boolean {
    return this.companion?.ride != null;
  }

  get carriesExplorer(): boolean {
    return this.companion?.ride != null;
  }

  blockers(): Rect[] {
    return this.blockList;
  }

  promptFor(i: Interactable): string | null | undefined {
    if (i.kind !== 'carry') return undefined;
    // Only where the tender stands now, and not while it is busy.
    return this.companion && readyAt(this.companion, i) ? i.prompt : null;
  }

  interact(i: Interactable, ex: ExplorerSim): boolean {
    if (i.kind === 'action' && i.action === 'overlook') {
      if (performance.now() - this.overlookClosedAt > REOPEN_GUARD_MS) this.showOverlook(false);
      return true;
    }
    if (i.kind !== 'carry') return false;
    this.askLift(i, ex);
    return true;
  }

  private askLift(i: CarryInteractable, ex: ExplorerSim): void {
    const c = this.companion;
    if (!c || !startRide(c, this.room, i, ex)) return;
    ex.moving = false;
    this.session.prompt = null;
    this.session.hud.setPrompt(null);
  }

  update(dtMs: number, ex: ExplorerSim): void {
    this.clock += dtMs;
    this.sweepTheLine(ex);
    const c = this.companion;
    if (c) {
      if (c.ride) {
        for (const e of stepRide(c, ex, dtMs, this.room.colliders)) {
          if (e.type === 'boarded') this.session.emit('event:tender.carry');
          else if (e.type === 'set-down') this.hooks.keepPosition();
          else if (e.event.type === 'launch') this.session.sfx.play('launch', 0.8);
          else if (e.event.type === 'taut') this.session.sfx.play('taut');
          else if (e.event.type === 'stowed') this.session.sfx.play('stow', 0.5);
        }
        if (c.ride?.grapple.spool.phase === 'reeling') {
          this.reelClickMs -= dtMs;
          if (this.reelClickMs <= 0) {
            this.session.sfx.play('reel', 0.7);
            this.reelClickMs = REEL_CLICK_MS;
          }
        }
      } else {
        stepCompanion(c, this.room, ex, dtMs);
      }
    }
    this.draw(dtMs, ex);
  }

  hold(): void {
    if (this.session.explorer) this.draw(0, this.session.explorer);
  }

  /**
   * The boom on the explorer's line: a spool still flying is knocked aside
   * and winds back (time lost); a line already pulling is torn loose and the
   * explorer thrown back onto the ledge they left (a point of health). The
   * boom never reaches a ledge, so waiting is always safe.
   */
  private sweepTheLine(ex: ExplorerSim): void {
    const g = this.session.grapple;
    if (!g) return;
    const sp = g.spool;
    if (sp.phase === 'flying') {
      if (!boomCrosses(SWEEP, this.clock, sp.from, sp.tip)) return;
      releaseSpool(sp);
      g.landing = null;
      this.session.sfx.play('clank');
      this.feel.sparks(sp.tip.x, sp.tip.y - BOOM_LIFT, sp.tip.y + 4);
    } else if (sp.phase === 'taut' || sp.phase === 'reeling') {
      if (!boomCrosses(SWEEP, this.clock, ex, sp.tip)) return;
      const back = { ...sp.from };
      const dir = normalize({ x: back.x - sp.tip.x, y: back.y - sp.tip.y });
      releaseSpool(sp);
      g.landing = null;
      this.feel.sparks(ex.x, ex.y - BOOM_LIFT, ex.y + 4, undefined, dir);
      ex.x = back.x;
      ex.y = back.y;
      this.knocks += 1;
      this.session.sfx.play('hit');
      this.hooks.struck(dir);
    }
  }

  private showOverlook(first: boolean): void {
    const ex = this.session.explorer;
    if (first) {
      // Seen, with where they stand, as one saved step.
      this.session.store.update((s) => {
        s.flags[FAR_FLAGS.overlookSeen] = true;
      });
      this.hooks.keepPosition();
    }
    if (ex) ex.moving = false;
    this.session.showOverlook(this.session.store.get().explorer.cloak, () => {
      this.overlookClosedAt = performance.now();
    });
  }

  private drawWake(): void {
    const g = this.wake;
    const { hub, length } = SWEEP;
    g.lineStyle(1, hexToInt(SHADES.seaGlassDeep), 0.35);
    g.strokeEllipse(hub.x, hub.y, length * 2, length * 2);
    g.lineStyle(1, INK, 0.5);
    g.strokeEllipse(hub.x, hub.y + 1, length * 2 - 2, length * 2 - 2);
  }

  private draw(dtMs: number, ex: ExplorerSim): void {
    this.drawBoom();
    const c = this.companion;
    const t = this.tender;
    if (!c || !t || !this.view) return;
    t.setup.home.x = Math.round(c.at.x);
    t.setup.home.y = Math.round(c.at.y);
    t.facing = c.facing;
    t.look = c.ride ? { x: c.ride.post.x, y: c.ride.post.y + 30 } : { x: ex.x, y: ex.y };
    t.spool = c.ride ? c.ride.grapple.spool : this.idleSpool;
    t.phase = 'drive';
    this.view.update(t, dtMs);
    // How it is here: hung from a trolley on its run along the wall.
    const h = this.hanger;
    h.clear();
    h.setDepth(t.setup.home.y - 3);
    const x = t.setup.home.x;
    h.fillStyle(INK, 1).fillRect(x - 5, RUN_Y - 4, 11, 7);
    h.fillStyle(IRON_LIFT, 1).fillRect(x - 4, RUN_Y - 3, 9, 5);
    h.fillStyle(PORCELAIN, 1).fillRect(x - 3, RUN_Y - 3, 2, 2).fillRect(x + 2, RUN_Y - 3, 2, 2);
    const top = t.setup.home.y - 52;
    h.fillStyle(INK, 1).fillRect(x - 1, RUN_Y + 2, 3, top - RUN_Y - 2);
    h.fillStyle(hexToInt(SHADES.porcelainShade), 1).fillRect(x, RUN_Y + 2, 1, top - RUN_Y - 2);
    // The seat in front of its arch while it carries the explorer.
    if (c.ride) {
      const seat = seatOf(c.at);
      h.fillStyle(SEA, 0.5).fillRect(Math.round(seat.x) - 7, Math.round(seat.y) - 1, 14, 2);
    }
  }

  private drawBoom(): void {
    const g = this.boom;
    g.clear();
    const [hub, tip] = boomAt(SWEEP, this.clock);
    const a = { x: Math.round(hub.x), y: Math.round(hub.y - BOOM_LIFT - 4) };
    const b = { x: Math.round(tip.x), y: Math.round(tip.y - BOOM_LIFT) };
    // Its shadow on the water.
    g.lineStyle(3, INK, 0.45).lineBetween(hub.x, hub.y, tip.x, tip.y);
    // The beam: dark iron, lit along its top, and a ceramic shoe at the end.
    g.lineStyle(5, INK, 1).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(3, IRON, 1).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(1, IRON_LIFT, 1).lineBetween(a.x, a.y - 1, b.x, b.y - 1);
    g.fillStyle(INK, 1).fillRect(b.x - 4, b.y - 4, 8, 8);
    g.fillStyle(PORCELAIN, 1).fillRect(b.x - 3, b.y - 3, 6, 6);
    // The tip lamp: coral, always lit, so its place reads without sound.
    g.fillStyle(CORAL, 0.3).fillRect(b.x - 5, b.y - 9, 10, 8);
    g.fillStyle(CORAL, 1).fillRect(b.x - 2, b.y - 7, 4, 3);
    // The beam is in front of whatever is north of the hub, behind what is south.
    g.setDepth(Math.max(hub.y, tip.y) + 1);
  }
}

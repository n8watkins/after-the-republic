import type Phaser from 'phaser';
import {
  bridgeDueOnArrival,
  canMountSpool,
  deliverKeepsake,
  endCardDue,
  endingLine,
  fixBridge,
  keepsakeLine,
  markEndCardSeen,
} from '../core/ending';
import type { ExplorerSim } from '../core/explorer';
import type { Vec } from '../core/geometry';
import type { Interactable } from '../core/rooms/types';
import { FAR_FLAGS, LOOP_FLAGS, hasFlag } from '../core/state';
import type { GameSession } from '../game/session';
import type { RoomFeature } from './feature';
import { drawCable } from './views/cables';

/** The span's anchor (bottom-center): stranded on the far shore, and in place across the river. */
const SPAN = {
  stranded: { x: 822, y: 250 },
  fixed: { x: 656, y: 243 },
  /** From its anchor to the hook on its west end. */
  hook: { x: -54, y: -22 },
} as const;
const WINCH_DRUM = { x: 534, y: 186 };
const BRACKET = { x: 528, y: 190 };
const SHEAVE = { x: 574, y: 268 };
const FLOOR_DEPTH = -8000;
const OVERHEAD = 100000;

/** Timings of the two short scenes, ms. */
const SALVAGE = { mount: 300, haulFrom: 300, haulTo: 3500, line: 600, back: 3600, end: 4000 } as const;
const ALLIANCE = { haulFrom: 200, haulTo: 3200, line: 500, end: 3400 } as const;
const REEL_CLICK_MS = 95;

type Sequence = { kind: 'salvage' | 'alliance'; ms: number; spokeAt: boolean; gaveBack: boolean; from: Vec };

const ease = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));

/**
 * The camp's bridge works. Before: the span stranded on the far shore, a slack
 * cable to the winch. Salvage: the spool mounted on the winch hauls it home
 * and comes back to the explorer, leaving an empty bracket. Alliance: a line
 * from below, through a sheave in the ground, draws it in. Either way the
 * bridge is saved as fixed when the scene starts, so a reload in the middle
 * shows it in place and never plays it twice.
 */
export class CampWorks implements RoomFeature {
  private readonly span: Phaser.GameObjects.Image;
  private readonly mounted: Phaser.GameObjects.Image;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private seq: Sequence | null = null;
  private run = 0;
  private time = 0;
  private clickMs = 0;
  readonly dispose: () => void;

  constructor(
    scene: Phaser.Scene,
    private readonly session: GameSession,
  ) {
    const state = session.store.get();
    const fixed = hasFlag(state, LOOP_FLAGS.bridgeFixed);
    const at = fixed ? SPAN.fixed : SPAN.stranded;
    this.span = scene.add.image(at.x, at.y, 'prop.span').setOrigin(0.5, 1);
    this.mounted = scene.add.image(BRACKET.x, BRACKET.y, 'item.spool').setVisible(false).setDepth(WINCH_DRUM.y + 30);
    this.gfx = scene.add.graphics().setDepth(OVERHEAD);
    this.dispose = session.onTrigger((t) => {
      if (t === 'zone:camp.far-shore') this.reachFarShore();
    });

    // The keepsake goes on the rigger's bench the moment it reaches camp (one saved step).
    let keepsake = false;
    session.store.update((s) => {
      keepsake = deliverKeepsake(s);
    });
    if (keepsake) {
      session.save();
      session.hud.showFound('Worn gear tooth', "Left on the rigger's bench.");
    }

    if (bridgeDueOnArrival(state)) {
      // Back from below after the alliance: the line is already pulling.
      session.store.update((s) => fixBridge(s));
      session.save();
      this.seq = { kind: 'alliance', ms: 0, spokeAt: false, gaveBack: false, from: { ...BRACKET } };
    } else if (fixed) {
      // Catch up on the rigger's line if a reload cut the scene short (it plays once).
      session.emit('event:camp.bridge-fixed');
    }
    // The rigger's word on it (plays once; a reload before it played catches up).
    if (hasFlag(session.store.get(), FAR_FLAGS.keepsakeHome)) session.emit('event:camp.keepsake-home');
    this.draw(0);
  }

  get locksExplorer(): boolean {
    return this.seq !== null;
  }

  /** For the debug hook: which scene is playing, if any. */
  get playing(): string | null {
    return this.seq?.kind ?? null;
  }

  interact(i: Interactable, ex: ExplorerSim): boolean {
    if (i.kind !== 'action' || i.action !== 'mount-spool') return false;
    if (!canMountSpool(this.session.store.get())) return true;
    // One step: the bridge is fixed, with the explorer at the winch. The
    // spool never leaves the inventory, so a reload can neither lose nor
    // duplicate it.
    this.session.store.update((s) => {
      fixBridge(s);
      s.explorer.x = ex.x;
      s.explorer.y = ex.y;
      s.explorer.facing = ex.facing;
    });
    this.session.save();
    // "Still on the far bank" no longer holds: the rigger stops to watch.
    this.session.cutVoice();
    this.session.prompt = null;
    this.session.hud.setPrompt(null);
    this.seq = { kind: 'salvage', ms: 0, spokeAt: false, gaveBack: false, from: { x: ex.x, y: ex.y - 16 } };
    this.mounted.setVisible(true).setPosition(this.seq.from.x, this.seq.from.y);
    this.session.sfx.play('launch', 0.7);
    return true;
  }

  update(dtMs: number): void {
    this.time += dtMs;
    const s = this.seq;
    if (s) {
      s.ms += dtMs;
      const t = s.kind === 'salvage' ? SALVAGE : ALLIANCE;
      if (!s.spokeAt && s.ms >= t.line) {
        s.spokeAt = true;
        this.session.emit('event:camp.bridge-fixed');
      }
      if (s.ms >= t.haulFrom && s.ms < t.haulTo) {
        this.clickMs -= dtMs;
        if (this.clickMs <= 0) {
          this.session.sfx.play('reel', 0.55);
          this.clickMs = REEL_CLICK_MS;
        }
      }
      if (s.kind === 'salvage' && !s.gaveBack && s.ms >= SALVAGE.back) {
        s.gaveBack = true;
        this.session.sfx.play('stow', 0.7);
      }
      if (s.ms >= t.end) {
        if (s.kind === 'salvage') this.session.hud.showFound('Magnetic spool', 'Back in hand. The bracket stays on the winch.');
        this.seq = null;
        this.mounted.setVisible(false);
      }
    }
    // The line runs while something pulls on it: the haul, or the tender below.
    const driven = s !== null || this.session.store.get().outcome === 'alliance';
    if (driven) this.run += dtMs * 0.05;
    this.draw(dtMs);
  }

  hold(): void {
    this.draw(0);
  }

  private haulProgress(): number {
    const s = this.seq;
    if (!s) return hasFlag(this.session.store.get(), LOOP_FLAGS.bridgeFixed) ? 1 : 0;
    const t = s.kind === 'salvage' ? SALVAGE : ALLIANCE;
    return ease((s.ms - t.haulFrom) / (t.haulTo - t.haulFrom));
  }

  private draw(_dtMs: number): void {
    const state = this.session.store.get();
    const p = this.haulProgress();
    const x = Math.round(SPAN.stranded.x + (SPAN.fixed.x - SPAN.stranded.x) * p);
    const y = Math.round(SPAN.stranded.y + (SPAN.fixed.y - SPAN.stranded.y) * p);
    this.span.setPosition(x, y).setDepth(FLOOR_DEPTH + y);
    const hook = { x: x + SPAN.hook.x, y: y + SPAN.hook.y };

    const g = this.gfx;
    g.clear();
    const fixed = hasFlag(state, LOOP_FLAGS.bridgeFixed);
    if (state.outcome === 'alliance' && fixed) {
      // Taut and running, down into the ground.
      drawCable(g, SHEAVE, hook, { sag: 0, run: this.run });
    } else if (state.outcome === 'salvage' && fixed) {
      const s = this.seq;
      if (s) this.drawMounted(s);
      drawCable(g, BRACKET, hook, { sag: s && s.ms < SALVAGE.haulFrom ? 12 : 1, run: s ? this.run : undefined });
    } else {
      // Before: slack to the winch, swaying, the hook still out on the far bank.
      drawCable(g, WINCH_DRUM, hook, { sag: 30 + 2 * Math.sin((this.time / 1000) * 1.7) });
    }
  }

  /** The spool goes onto the bracket, turns while it hauls, then back to the explorer. */
  private drawMounted(s: Sequence): void {
    let at: Vec = BRACKET;
    if (s.ms < SALVAGE.mount) {
      const u = ease(s.ms / SALVAGE.mount);
      at = { x: s.from.x + (BRACKET.x - s.from.x) * u, y: s.from.y + (BRACKET.y - s.from.y) * u - Math.sin(u * Math.PI) * 10 };
    } else if (s.ms >= SALVAGE.back) {
      const u = ease((s.ms - SALVAGE.back) / (SALVAGE.end - SALVAGE.back));
      at = { x: BRACKET.x + (s.from.x - BRACKET.x) * u, y: BRACKET.y + (s.from.y - BRACKET.y) * u - Math.sin(u * Math.PI) * 10 };
    }
    const turning = s.ms >= SALVAGE.haulFrom && s.ms < SALVAGE.haulTo;
    const quarter = turning ? Math.floor(s.ms / 70) % 4 : 0;
    this.mounted.setVisible(true).setPosition(Math.round(at.x), Math.round(at.y)).setRotation((quarter * Math.PI) / 2);
  }

  /** Across the fixed bridge: the end card, once per save. */
  private reachFarShore(): void {
    const state = this.session.store.get();
    if (!endCardDue(state)) return;
    const ex = this.session.explorer;
    this.session.store.update((s) => {
      markEndCardSeen(s);
      if (ex) {
        s.explorer.x = ex.x;
        s.explorer.y = ex.y;
        s.explorer.facing = ex.facing;
      }
    });
    this.session.save();
    const keepsake = keepsakeLine(state);
    this.session.showEndCard(keepsake ? [endingLine(state.outcome), keepsake] : [endingLine(state.outcome)]);
  }
}

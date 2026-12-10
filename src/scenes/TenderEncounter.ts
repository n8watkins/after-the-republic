import type Phaser from 'phaser';
import type { SfxName } from '../audio/sfx';
import { nearestBank, spoolBlockers, walkSolids, waterUnder } from '../core/crossing';
import { attackArc, isInvulnerable, type ExplorerSim } from '../core/explorer';
import { distance, type Rect, type Vec } from '../core/geometry';
import { RIG } from '../core/rig';
import type { Interactable, RoomDef } from '../core/rooms/types';
import { SPOOL, type SpoolEvent } from '../core/spool';
import { commitAlliance, recordTender, tenderSavedFrom } from '../core/state';
import {
  TENDER,
  calmTender,
  createTender,
  proposeOffer,
  slabRect,
  slabWalkable,
  slackLeft,
  slackOpen,
  stepTender,
  tenderSaved,
  tenderSetupFor,
  warnTender,
  type TenderEvent,
  type TenderSim,
} from '../core/tender';
import type { GameSession } from '../game/session';
import type { RoomFeature } from './feature';
import { FEEL, type Feel } from './feel';
import { RigView } from './views/rigView';
import { TenderView } from './views/tenderView';

/** Time between ratchet clicks while the reel turns. */
const REEL_CLICK_MS = 70;
/** Largest camera lead toward the routine, room px. */
const CAMERA_LEAD_MAX = 230;

/**
 * Wires the tender's rules (src/core/tender.ts) to the room: input from the
 * explorer, voice lines, sounds, feel, saving, the slab as a crossing, the
 * conversation's effects, and the counterweight's pin.
 */
export class TenderEncounter implements RoomFeature {
  readonly sim: TenderSim;
  private readonly view: TenderView;
  private readonly rig: RigView;
  private readonly tenderBlockers: Rect[];
  private readonly explorerBlockers: Rect[];
  private readonly pin: Interactable | null;
  private reelClickMs = 0;
  private pullQueued = false;
  private lastExplorer: ExplorerSim | null = null;
  readonly dispose: () => void;

  constructor(
    scene: Phaser.Scene,
    private readonly session: GameSession,
    private readonly room: RoomDef,
    private readonly feel: Feel,
    /** The tender's spool struck the explorer along `dir`. */
    private readonly onStrike: (dir: Vec) => void,
  ) {
    this.sim = createTender(tenderSetupFor(room), tenderSavedFrom(session.store.get()));
    const anchorIds = room.anchors.map((a) => a.id);
    this.tenderBlockers = spoolBlockers(room.colliders, anchorIds);
    this.explorerBlockers = spoolBlockers(room.colliders, anchorIds, [TENDER.collider]);
    this.pin = room.interactables.find((i) => i.id === RIG.pinId) ?? null;
    this.rig = new RigView(scene, this.sim.slabHeld);
    this.view = new TenderView(scene);
    this.view.update(this.sim, 0);
    this.rig.update(this.sim, 0);
    // What the explorer says in conversation reaches the machine.
    this.dispose = session.talk.onEvent((name) => {
      if (name === 'proposed') proposeOffer(this.sim);
      if (name === 'threaten') for (const e of warnTender(this.sim)) this.handle(e, this.lastExplorer);
    });
  }

  /** Talk only while it is calm (working and not warning, or allied); pull the pin only while slack. */
  promptFor(i: Interactable): string | null | undefined {
    if (i.kind === 'talk') {
      const t = this.sim;
      const calm = (t.mode === 'working' && t.warnMs <= 0) || t.mode === 'allied';
      return calm ? undefined : null;
    }
    if (i.id === RIG.pinId && slackOpen(this.sim)) return 'Pull the pin';
    return undefined;
  }

  interact(i: Interactable): boolean {
    if (i.id !== RIG.pinId || !slackOpen(this.sim)) return false;
    this.pullQueued = true;
    return true;
  }

  private atPin(ex: Vec): boolean {
    return this.pin !== null && distance(ex, this.pin) <= this.pin.radius;
  }

  /** What the explorer's feet collide with this frame. */
  solids(): Rect[] {
    return walkSolids(this.room.colliders, slabWalkable(this.sim) ? slabRect(this.sim) : null, [TENDER.collider]);
  }

  /** What stops the explorer's own spool (the tender's body or wreck included). */
  blockers(): Rect[] {
    return this.explorerBlockers;
  }

  /**
   * How far right of the explorer the camera should look while the tender
   * works its line, so the far anchor and the slab are in view (the
   * discovery beat). 0 the rest of the time.
   */
  cameraLead(ex: Vec, viewWidth: number): number {
    const t = this.sim;
    const busy =
      t.mode === 'working' &&
      (t.phase === 'aim' || t.phase === 'cast' || t.phase === 'release' || (t.phase === 'hold' && t.phaseMs < 1500));
    if (!busy || distance(ex, t.setup.home) > TENDER.watchRange + 40) return 0;
    const wantCenter = t.setup.anchor.x + 48 - viewWidth / 2;
    return Math.max(0, Math.min(CAMERA_LEAD_MAX, wantCenter - ex.x));
  }

  /** The explorer went down: the tender settles back to holding the road. */
  calm(): void {
    for (const e of calmTender(this.sim)) this.handle(e, null);
  }

  /**
   * Advance the tender after the explorer has moved this frame.
   * @param reeling the explorer is being reeled by their own spool (over water is fine)
   */
  update(dtMs: number, ex: ExplorerSim, reeling: boolean): void {
    this.lastExplorer = ex;
    const wasWalkable = slabWalkable(this.sim);
    const slabYBefore = slabRect(this.sim).y;
    const onSlab = wasWalkable && waterUnder(ex, this.room.colliders) !== null;
    const arc = attackArc(ex);

    const events = stepTender(
      this.sim,
      {
        explorer: { x: ex.x, y: ex.y },
        invulnerable: isInvulnerable(ex),
        swing: arc ? { id: ex.attacks, arc } : null,
        onSlab,
        blockers: this.tenderBlockers,
        atPin: this.atPin(ex),
        pullPin: this.pullQueued,
      },
      dtMs,
    );
    this.pullQueued = false;

    // Ride the slab as it slips and is reeled back into its lane.
    if (onSlab && slabWalkable(this.sim)) ex.y += slabRect(this.sim).y - slabYBefore;
    for (const e of events) this.handle(e, ex);

    // Never left standing over water: when the slab goes, step to the nearest bank.
    if (!reeling && !slabWalkable(this.sim)) {
      const water = waterUnder(ex, this.room.colliders);
      if (water) {
        const bank = nearestBank(ex, water);
        ex.x = bank.x;
        ex.y = bank.y;
      }
    }

    if (this.sim.spool.phase === 'reeling') {
      this.reelClickMs -= dtMs;
      if (this.reelClickMs <= 0) {
        this.play('reel', ex);
        this.reelClickMs = REEL_CLICK_MS;
      }
    } else {
      this.reelClickMs = 0;
    }
    this.view.update(this.sim, dtMs);
    this.rig.update(this.sim, dtMs);
    // The slack interval, readable without sound: a big cue with time draining.
    this.session.hud.setCue(slackOpen(this.sim) ? 'Pull the pin' : null, slackLeft(this.sim));
  }

  /** Draw only (hit stop, or a conversation): the tender and its routine hold still. */
  hold(): void {
    this.view.update(this.sim, 0);
    this.rig.update(this.sim, 0);
  }

  private persist(): void {
    this.session.store.update((s) => recordTender(s, tenderSaved(this.sim)));
    this.session.save();
  }

  private play(name: SfxName, ex: Vec | null): void {
    const d = ex ? distance(ex, this.sim.setup.home) : 0;
    this.session.sfx.play(name, Math.min(1, Math.max(0.3, 1.15 - d / 500)));
  }

  private handle(e: TenderEvent, ex: ExplorerSim | null): void {
    switch (e.type) {
      case 'greet':
        this.session.emit('event:tender.first-greeting');
        break;
      case 'slack-start':
        this.play('stow', ex);
        this.session.emit('event:tender.slack-interval');
        break;
      case 'slack-missed':
        this.session.emit('event:tender.slack-missed');
        break;
      case 'pin-pulled': {
        // The alliance, saved as one step with where the explorer stands.
        const at = ex ? { x: ex.x, y: ex.y } : { x: this.pin?.x ?? 0, y: this.pin?.y ?? 0 };
        this.session.store.update((s) => commitAlliance(s, at));
        this.session.save();
        this.rig.pull();
        this.play('clank', ex);
        this.play('wreck', ex);
        this.feel.shake(FEEL.launchShake);
        // "Now. Easy ... there." is done with: the tender answers the pull at once.
        this.session.cutVoice();
        this.session.emit('event:tender.pin-pulled');
        break;
      }
      case 'reconnected':
        this.play('taut', ex);
        break;
      case 'nudged':
        this.play('clank', ex);
        this.view.jolt();
        this.session.emit('event:tender.nudged');
        break;
      case 'hit': {
        this.play('hit', ex);
        this.feel.hitStop(FEEL.hitStopMs);
        this.feel.flash(this.view.parts);
        this.view.jolt();
        if (ex?.attack) {
          const a = ex.attack.angle;
          this.feel.sparks(ex.x + Math.cos(a) * 22, ex.y - 16 + Math.sin(a) * 22, this.sim.setup.home.y + 3, FEEL.sparkCount, {
            x: -Math.cos(a),
            y: -Math.sin(a),
          });
        }
        this.persist();
        break;
      }
      case 'threat':
        this.persist();
        this.session.emit('event:tender.threatened');
        break;
      case 'hostile':
        this.persist();
        this.session.emit('event:tender.hostile');
        break;
      case 'calm':
        this.session.emit('event:tender.calm');
        break;
      case 'defeated': {
        this.persist();
        this.play('wreck', ex);
        this.feel.shake(FEEL.wreckShake);
        const s = this.view.socket(this.sim);
        this.feel.sparks(s.x, s.y, this.sim.setup.home.y + 3, 8);
        break;
      }
      case 'mark':
        this.play('mark', ex);
        break;
      case 'brace':
      case 'slab-held':
      case 'slab-released':
        break;
      case 'spool':
        this.handleSpool(e.event, ex);
        break;
    }
  }

  private handleSpool(e: SpoolEvent, ex: ExplorerSim | null): void {
    switch (e.type) {
      case 'launch':
        this.play('launch', ex);
        if (this.sim.mode === 'hostile') this.feel.shake(FEEL.launchShake);
        break;
      case 'taut':
        this.play('taut', ex);
        break;
      case 'blocked':
        this.play('clank', ex);
        this.feel.sparks(e.at.x, e.at.y - SPOOL.carryHeight, e.at.y + 2, FEEL.sparkCount, { x: -this.sim.spool.dir.x, y: -this.sim.spool.dir.y });
        break;
      case 'struck':
        this.onStrike(e.dir);
        break;
      case 'stowed':
        this.play('stow', ex);
        break;
      case 'latched':
      case 'reel-start':
      case 'missed':
        break;
    }
  }
}

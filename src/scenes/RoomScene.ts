import Phaser from 'phaser';
import { ART } from '../art/registry';
import { explorerArt, type ArtId } from '../core/artIds';
import { gapUnder } from '../core/crossing';
import { BODY_CENTER_Y, createExplorerSim, hurtExplorer, stepExplorer, type ExplorerSim } from '../core/explorer';
import { pointInRect, type Rect, type Vec } from '../core/geometry';
import { getItemDef } from '../core/items';
import { PALETTE, SHADES, hexToInt } from '../core/palette';
import { getRoom, getSpawn } from '../core/rooms';
import type { Cable, Interactable, RoomDef, RoomId } from '../core/rooms/types';
import { hasItem, isGated, isShown, placeExplorer, takePickup } from '../core/state';
import type { GameSession } from '../game/session';
import { BodiesFeature } from './Bodies';
import { CampWorks } from './CampWorks';
import { resumeDeathCard, runDeathBeat } from './deathBeat';
import { FarBankFeature } from './FarBank';
import type { RoomFeature, SceneHooks } from './feature';
import { FEEL, Feel } from './feel';
import { PlayerSpool } from './PlayerSpool';
import { TenderEncounter } from './TenderEncounter';
import { drawCable } from './views/cables';
import { ExplorerView } from './views/explorerView';

const DEPTH = {
  backdrop: -10000,
  water: -9000,
  floorProps: -8000,
  shadows: -7000,
  overhead: 100000,
} as const;

const FADE_MS = 280;
/** How long a right click waits for the spool to be back in hand. */
const SPOOL_BUFFER_MS = 260;
/** While a conversation is open, the explorer sits this far above the middle of the view (fraction of its height). */
const TALK_CAMERA_SHIFT = 0.17;

type Keys = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'E', Phaser.Input.Keyboard.Key>;

/**
 * One scene draws whichever room the world state says the explorer is in.
 * Rules live in src/core; room features (the tender, the bridge works) live
 * in their own modules; this class wires input, sprites and camera to them.
 */
export class RoomScene extends Phaser.Scene {
  private room!: RoomDef;
  private sim!: ExplorerSim;
  private view!: ExplorerView;
  /** The last floor spot not over a gap: where a body comes to rest. */
  private safeSpot: Vec = { x: 0, y: 0 };
  private keys!: Keys;
  private readonly props = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly propShadows = new Map<string, Phaser.GameObjects.Image>();
  private shimmers: Phaser.GameObjects.TileSprite[] = [];
  private cables: { def: Cable; gfx: Phaser.GameObjects.Graphics }[] = [];
  private readonly insideZones = new Set<string>();
  private nearest: Interactable | null = null;
  /** Room colliders present now (some come and go with world flags). */
  private colliders: Rect[] = [];
  /**
   * Presses are queued from key and pointer events, not polled: a tap shorter
   * than one frame still counts (Phaser's JustDown loses those).
   */
  private attackQueued = false;
  private dodgeQueued = false;
  private interactQueued = false;
  private spoolQueuedMs = 0;
  private feel!: Feel;
  private encounter: TenderEncounter | null = null;
  private features: RoomFeature[] = [];
  private playerSpool!: PlayerSpool;
  private cameraLead = 0;
  private cameraLift = 0;
  private elapsed = 0;
  private cleanups: (() => void)[] = [];

  constructor(private readonly session: GameSession) {
    super('room');
  }

  create(): void {
    const state = this.session.store.get();
    this.room = getRoom(state.roomId);
    this.props.clear();
    this.propShadows.clear();
    this.shimmers = [];
    this.cables = [];
    this.insideZones.clear();
    this.nearest = null;
    this.attackQueued = false;
    this.dodgeQueued = false;
    this.interactQueued = false;
    this.spoolQueuedMs = 0;
    this.cameraLead = 0;
    this.cameraLift = 0;
    this.elapsed = 0;
    this.session.transitioning = false;
    this.session.hud.setCue(null);

    this.add.image(0, 0, this.room.backdrop).setOrigin(0).setDepth(DEPTH.backdrop);
    this.createWater();
    this.createProps();
    this.createCables();
    this.refreshColliders();

    this.sim = createExplorerSim(state.explorer.x, state.explorer.y, state.explorer.facing);
    this.safeSpot = { x: this.sim.x, y: this.sim.y };
    this.session.explorer = this.sim;
    this.feel = new Feel(this);
    const hooks: SceneHooks = {
      struck: (dir) => this.struck(dir),
      keepPosition: () => {
        this.keepPosition();
        this.session.save();
      },
      toClient: (x, y) => this.toClient(x, y),
    };
    this.encounter = this.room.areas.some((a) => a.kind === 'tender-bay')
      ? new TenderEncounter(this, this.session, this.room, this.feel, hooks.struck)
      : null;
    const works = this.room.id === 'camp' ? new CampWorks(this, this.session) : null;
    const farbank = this.room.id === 'farbank' ? new FarBankFeature(this, this.session, this.room, this.feel, hooks, this.sim) : null;
    const bodies = new BodiesFeature(this, this.session, this.room, hooks);
    this.features = [this.encounter, works, farbank, bodies].filter((f): f is NonNullable<typeof f> => f !== null);
    this.playerSpool = new PlayerSpool(this, this.session, this.sim, this.room.anchors);
    this.session.tender = this.encounter?.sim ?? null;
    this.session.works = works;
    this.session.grapple = this.playerSpool.grapple;
    this.view = new ExplorerView(this, explorerArt(state.explorer.cloak));
    this.view.sync(this.sim);
    // Zones the explorer starts inside do not fire until it leaves and returns.
    for (const z of this.room.zones) if (pointInRect(this.sim, z)) this.insideZones.add(z.id);

    this.setupInput();
    this.setupCamera();

    // The room's name is shown when play begins (not under the title screen).
    const offTitle =
      this.session.lastRoomTitle !== this.room.name
        ? this.session.whenPlaying(() => {
            this.session.hud.showRoomTitle(this.room.name);
            this.session.lastRoomTitle = this.room.name;
          })
        : () => {};

    const offState = this.session.store.subscribe(() => this.refreshFlags());
    // The title may already be up when the scene starts: its buttons need the keys too.
    if (this.session.halted) this.input.keyboard?.disableGlobalCapture();
    const offPause = this.session.onPause((paused) => this.onPause(paused));
    const offNew = this.session.onNewGame(() => this.scene.restart());
    this.cleanups = [offState, offPause, offNew, offTitle, ...this.features.map((f) => () => f.dispose?.())];
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const c of this.cleanups) c();
      this.cleanups = [];
      this.session.works = null;
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    });
    // A restart while the world is stopped (new game from the menu) stays stopped until resumed.
    this.events.once(Phaser.Scenes.Events.CREATE, () => {
      if (this.session.halted) this.sys.pause();
      // A reload during the death beat: the card is still due (after the title screen).
      const offCard = this.session.whenPlaying(() => resumeDeathCard(this.session));
      this.cleanups.push(offCard);
    });
  }

  override update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.elapsed += dt;
    this.session.tick(dt);
    const talking = this.session.talk.open;

    // Hit stop, or a conversation: the action holds; the room keeps breathing.
    if (talking || this.feel.frozen(dt)) {
      for (const f of this.features) f.hold();
      this.playerSpool.draw(this.sim);
      this.view.sync(this.sim);
      if (talking) {
        this.sim.moving = false;
        this.attackQueued = false;
        this.dodgeQueued = false;
        this.interactQueued = false;
        this.spoolQueuedMs = 0;
        this.animateWorld(dt);
        this.updateCamera(dt);
      }
      return;
    }

    if (!this.session.transitioning) {
      // A short scene (the bridge hauled in) holds the explorer still.
      const locked = this.features.some((f) => f.locksExplorer);
      if (locked) this.attackQueued = this.dodgeQueued = this.interactQueued = false;
      const pointer = this.input.activePointer;
      pointer.updateWorldPoint(this.cameras.main);
      const aim = { x: pointer.worldX, y: pointer.worldY };
      const state = this.session.store.get();
      const k = this.keys;
      const solids = this.solids();
      const reeling = this.playerSpool.locks;
      const carried = this.features.some((f) => f.carriesExplorer);
      stepExplorer(
        this.sim,
        {
          moveX: locked ? 0 : (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0),
          moveY: locked ? 0 : (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0),
          aim,
          dodge: this.dodgeQueued,
          attack: this.attackQueued,
          canAttack: state.equipped !== null,
          locked: reeling || carried,
        },
        dt,
        solids,
      );
      const carrying = hasItem(state, 'spool');
      const blockers = this.features.find((f) => f.blockers)?.blockers?.() ?? [];
      // A right click is buffered briefly, so one pressed while the spool is
      // still winding back fires as soon as it is in hand.
      if (this.spoolQueuedMs > 0 && carrying && !locked && !reeling && !this.sim.dodge && !this.sim.knockback) {
        if (this.playerSpool.fire(this.sim, aim, blockers)) this.spoolQueuedMs = 0;
      }
      this.spoolQueuedMs = Math.max(0, this.spoolQueuedMs - dt);
      this.attackQueued = false;
      this.dodgeQueued = false;
      this.playerSpool.update(dt, this.sim, solids);
      this.playerSpool.aimAt(this.sim, aim, blockers, carrying && !locked);
      for (const f of this.features) f.update(dt, this.sim, this.playerSpool.locks);
      if (!gapUnder(this.sim, this.room.colliders)) this.safeSpot = { x: this.sim.x, y: this.sim.y };
      if (this.sim.moving || this.sim.dodge) this.session.hud.hideHint();
      // Not if this frame's blow was the last one (the death beat has begun).
      if (!this.session.transitioning) {
        this.checkZones();
        this.updateNearest(locked);
        if (this.interactQueued && this.nearest) this.interact(this.nearest);
      }
    }
    this.interactQueued = false;

    this.view.sync(this.sim);
    this.animateWorld(dt);
    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const cam = this.cameras.main;
    // Ease toward the tender's work when it is worth watching, and up out of
    // the conversation panel's way while one is open.
    const lead = Math.max(0, ...this.features.map((f) => f.cameraLead?.(this.sim, cam.width) ?? 0));
    const lift = this.session.talk.open ? Math.round(cam.height * TALK_CAMERA_SHIFT) : 0;
    const k = Math.min(1, dt * 0.004);
    this.cameraLead += (lead - this.cameraLead) * k;
    this.cameraLift += (lift - this.cameraLift) * Math.min(1, dt * 0.008);
    cam.setFollowOffset(-Math.round(this.cameraLead), BODY_CENTER_Y - Math.round(this.cameraLift));
  }

  private solids(): Rect[] {
    return this.encounter?.solids() ?? this.colliders;
  }

  /** A blow (the tender's spool, the turning boom): health, feel, and the fall at zero. */
  private struck(dir: Vec): void {
    if (this.session.transitioning || !hurtExplorer(this.sim, dir)) return;
    this.session.store.update((s) => {
      s.explorer.health = Math.max(0, s.explorer.health - 1);
    });
    this.session.sfx.play('hurt');
    this.feel.hitStop(FEEL.hurtStopMs);
    this.feel.shake(FEEL.hurtShake);
    this.feel.flash([this.view.sprite], hexToInt(PALETTE.coral), 110);
    if (this.session.store.get().explorer.health > 0) {
      this.keepPosition();
      this.session.save();
      return;
    }
    // They fall. The tender settles back to its work; the body rests on the last safe floor.
    this.encounter?.calm();
    const at: { roomId: RoomId; x: number; y: number } = { roomId: this.room.id, ...this.safeSpot };
    runDeathBeat(this, this.session, this.view, at);
  }

  /** A room point in window pixels (for HTML labels over the canvas). */
  private toClient(x: number, y: number): Vec {
    const cam = this.cameras.main;
    const rect = this.game.canvas.getBoundingClientRect();
    const k = rect.width / this.scale.gameSize.width;
    return { x: rect.left + (x - cam.worldView.x) * k, y: rect.top + (y - cam.worldView.y) * k };
  }

  // ---- setup ----

  private sprite(x: number, y: number, art: ArtId): Phaser.GameObjects.Sprite {
    const entry = ART[art];
    const s = this.add.sprite(x, y, art, entry.frames ? 0 : undefined);
    s.setOrigin(entry.origin.x, entry.origin.y);
    return s;
  }

  private createWater(): void {
    for (const a of this.room.areas) {
      if (a.kind !== 'water' && a.kind !== 'river') continue;
      const t = this.add.tileSprite(a.x, a.y, a.w, a.h, 'fx.water-shimmer').setOrigin(0).setDepth(DEPTH.water);
      t.setAlpha(a.kind === 'water' ? 0.55 : 0.8);
      this.shimmers.push(t);
    }
  }

  private createProps(): void {
    const state = this.session.store.get();
    for (const p of this.room.props) {
      const s = this.sprite(p.x, p.y, p.art);
      s.setDepth(p.layer === 'floor' ? DEPTH.floorProps + p.y : p.y);
      if (p.flipX) s.setFlipX(true);
      s.setVisible(isShown(state, p));
      if (p.shadow) this.propShadows.set(p.id, this.add.image(p.x, p.y - 1, 'shadow').setDepth(DEPTH.shadows).setVisible(s.visible));
      this.props.set(p.id, s);
    }
  }

  private createCables(): void {
    for (const def of this.room.cables) {
      this.cables.push({ def, gfx: this.add.graphics().setDepth(DEPTH.overhead) });
    }
  }

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (!kb) throw new Error('Keyboard input unavailable');
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,E') as Keys;
    kb.resetKeys();
    this.keys.SPACE.on(Phaser.Input.Keyboard.Events.DOWN, () => (this.dodgeQueued = true));
    this.keys.E.on(Phaser.Input.Keyboard.Events.DOWN, () => (this.interactQueued = true));
    this.input.mouse?.disableContextMenu();
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (p.leftButtonDown()) this.attackQueued = true;
      if (p.rightButtonDown()) this.spoolQueuedMs = SPOOL_BUFFER_MS;
    });
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    cam.setBackgroundColor(hexToInt(this.room.mood === 'deep' ? SHADES.abyss : PALETTE.ink));
    this.onResize();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    cam.startFollow(this.view.sprite, true, 0.2, 0.2, 0, BODY_CENTER_Y);
    cam.centerOn(this.sim.x, this.sim.y - BODY_CENTER_Y);
    cam.fadeIn(FADE_MS, 22, 36, 43);
  }

  /** Fit the camera to the canvas; center the room when the view is larger. */
  private onResize(): void {
    const cam = this.cameras.main;
    const { width, height } = this.scale.gameSize;
    cam.setSize(width, height);
    const bx = width > this.room.width ? -(width - this.room.width) / 2 : 0;
    const by = height > this.room.height ? -(height - this.room.height) / 2 : 0;
    cam.setBounds(Math.floor(bx), Math.floor(by), Math.max(width, this.room.width), Math.max(height, this.room.height));
  }

  /**
   * Pause and resume synchronously through Systems. ScenePlugin.pause/resume
   * are queued to the next game step, which left the scene paused when the
   * two toggles landed close together.
   */
  private onPause(paused: boolean): void {
    // While a menu is up, Space and the arrows belong to its buttons: Phaser must not swallow them.
    if (paused) this.input.keyboard?.disableGlobalCapture();
    else this.input.keyboard?.enableGlobalCapture();
    if (paused) {
      // Already stopped (the title holds the scene too): Phaser would warn.
      if (this.sys.isActive()) this.sys.pause();
    } else {
      // Nothing held or pressed before the stop carries over: no stuck keys, no stale clicks.
      this.input.keyboard?.resetKeys();
      this.attackQueued = false;
      this.dodgeQueued = false;
      this.interactQueued = false;
      this.spoolQueuedMs = 0;
      this.sys.resume();
    }
  }

  // ---- per-frame ----

  private checkZones(): void {
    const state = this.session.store.get();
    for (const z of this.room.zones) {
      const inside = isShown(state, z) && pointInRect(this.sim, z);
      if (inside && !this.insideZones.has(z.id)) {
        this.insideZones.add(z.id);
        this.session.emit(`zone:${z.id}`);
        if (z.to) this.travel(z.to);
      } else if (!inside) {
        this.insideZones.delete(z.id);
      }
    }
  }

  private promptFor(i: Interactable): string | null {
    for (const f of this.features) {
      const p = f.promptFor?.(i);
      if (p !== undefined) return p;
    }
    return i.prompt;
  }

  private updateNearest(locked: boolean): void {
    const state = this.session.store.get();
    let best: Interactable | null = null;
    let bestPrompt: string | null = null;
    let bestDist = Infinity;
    const offered = locked ? [] : [...this.room.interactables, ...this.features.flatMap((f) => f.interactables?.() ?? [])];
    for (const i of offered) {
      if (!isShown(state, i)) continue;
      const d = Math.hypot(i.x - this.sim.x, i.y - this.sim.y);
      // A body at your feet comes before whatever else is in reach.
      const rank = i.kind === 'body' ? d - 1000 : d;
      if (d > i.radius || rank >= bestDist) continue;
      const prompt = this.promptFor(i);
      if (prompt === null) continue;
      best = i;
      bestPrompt = prompt;
      bestDist = rank;
    }
    this.nearest = best;
    if (bestPrompt !== this.session.prompt) {
      this.session.prompt = bestPrompt;
      this.session.hud.setPrompt(bestPrompt);
    }
  }

  /** Remember where the explorer stands, for a save made with this change. */
  private keepPosition(): void {
    this.session.store.update((s) => {
      s.explorer.x = this.sim.x;
      s.explorer.y = this.sim.y;
      s.explorer.facing = this.sim.facing;
    });
  }

  private interact(target: Interactable): void {
    for (const f of this.features) if (f.interact?.(target, this.sim)) return;
    switch (target.kind) {
      case 'pickup': {
        const taken = this.session.store.update((s) => takePickup(s, target));
        if (taken) {
          this.keepPosition();
          this.session.save();
          this.session.sfx.play('pickup');
          // Its name, for the first time, and how to use it.
          const def = getItemDef(taken.defId);
          if (def?.help) this.session.hud.showFound(def.name, def.help);
        }
        break;
      }
      case 'talk':
        this.session.talk.start(target.conversation);
        break;
      case 'inspect':
        // What was seen stays known: saved at once, before the note opens.
        this.session.store.update((s) => (s.flags[target.setsFlag] = true));
        this.keepPosition();
        this.session.save();
        this.session.talk.start(target.conversation);
        break;
      case 'lift':
        this.travel(target.to);
        break;
      default:
        break;
    }
  }

  /** Ride a lift or walk through a doorway: fade, then the other room's spawn (saved). */
  private travel(to: { room: RoomId; spawn: string }): void {
    if (this.session.transitioning) return;
    this.session.transitioning = true;
    this.session.prompt = null;
    this.session.hud.setPrompt(null);
    // Lines that belong to this room's places must not play in the next.
    this.session.leaveRoom();
    this.sim.moving = false;
    const cam = this.cameras.main;
    cam.fadeOut(FADE_MS, 22, 36, 43);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const target = getRoom(to.room);
      this.session.store.update((s) => placeExplorer(s, target.id, getSpawn(target, to.spawn)));
      this.session.save();
      this.scene.restart();
    });
  }

  private refreshColliders(): void {
    const state = this.session.store.get();
    this.colliders = this.room.colliders.filter((c) => isShown(state, c));
  }

  private refreshFlags(): void {
    const state = this.session.store.get();
    this.refreshColliders();
    for (const p of this.room.props) {
      if (!isGated(p)) continue;
      const shown = isShown(state, p);
      this.props.get(p.id)?.setVisible(shown);
      this.propShadows.get(p.id)?.setVisible(shown);
    }
  }

  private animateWorld(dt: number): void {
    const t = this.elapsed / 1000;
    for (const [i, s] of this.shimmers.entries()) {
      s.tilePositionY -= dt * 0.012;
      s.tilePositionX = Math.round(Math.sin(t * 0.6 + i) * 3);
      s.setAlpha(0.45 + 0.2 * Math.sin(t * 1.3 + i * 2));
    }
    for (const p of this.room.props) {
      if (!p.animate) continue;
      this.props.get(p.id)?.setFrame(Math.floor(t / 1.4) % 2);
    }
    const state = this.session.store.get();
    for (const { def, gfx } of this.cables) {
      gfx.clear();
      if (isShown(state, def)) drawCable(gfx, def.from, def.to, { sag: def.sag + def.sway * Math.sin(t * 1.7) });
    }
  }
}

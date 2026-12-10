import Phaser from 'phaser';
import { ART } from '../art/registry';
import { EXPLORER_FRAMES, type ArtId } from '../core/artIds';
import {
  BODY_CENTER_Y,
  MOVE,
  attackArc,
  createExplorerSim,
  isInvulnerable,
  stepExplorer,
  type ExplorerSim,
} from '../core/explorer';
import { pointInRect } from '../core/geometry';
import { PALETTE, SHADES, hexToInt } from '../core/palette';
import { getRoom, getSpawn } from '../core/rooms';
import type { Cable, Interactable, LiftInteractable, RoomDef } from '../core/rooms/types';
import { hasFlag, placeExplorer, takePickup } from '../core/state';
import type { GameSession } from '../game/session';

const DEPTH = {
  backdrop: -10000,
  water: -9000,
  floorProps: -8000,
  shadows: -7000,
  overhead: 100000,
} as const;

const FADE_MS = 280;

type Keys = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'E', Phaser.Input.Keyboard.Key>;

/**
 * One scene draws whichever room the world state says the explorer is in.
 * Rules live in src/core; this class wires input, sprites and camera to them.
 */
export class RoomScene extends Phaser.Scene {
  private room!: RoomDef;
  private sim!: ExplorerSim;
  private explorer!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Image;
  private swing!: Phaser.GameObjects.Image;
  private bar!: Phaser.GameObjects.Image;
  private keys!: Keys;
  private readonly props = new Map<string, Phaser.GameObjects.Sprite>();
  private shimmers: Phaser.GameObjects.TileSprite[] = [];
  private cables: { def: Cable; gfx: Phaser.GameObjects.Graphics }[] = [];
  private readonly insideZones = new Set<string>();
  private nearest: Interactable | null = null;
  /**
   * Presses are queued from key and pointer events, not polled: a tap shorter
   * than one frame still counts (Phaser's JustDown loses those).
   */
  private attackQueued = false;
  private dodgeQueued = false;
  private interactQueued = false;
  private lastDodgeCount = 0;
  private elapsed = 0;
  private cleanups: (() => void)[] = [];

  constructor(private readonly session: GameSession) {
    super('room');
  }

  create(): void {
    const state = this.session.store.get();
    this.room = getRoom(state.roomId);
    this.props.clear();
    this.shimmers = [];
    this.cables = [];
    this.insideZones.clear();
    this.nearest = null;
    this.attackQueued = false;
    this.dodgeQueued = false;
    this.interactQueued = false;
    this.elapsed = 0;
    this.session.transitioning = false;

    this.add.image(0, 0, this.room.backdrop).setOrigin(0).setDepth(DEPTH.backdrop);
    this.createWater();
    this.createProps();
    this.createCables();

    this.sim = createExplorerSim(state.explorer.x, state.explorer.y, state.explorer.facing);
    this.lastDodgeCount = 0;
    this.session.explorer = this.sim;
    this.shadow = this.add.image(0, 0, 'shadow').setDepth(DEPTH.shadows);
    this.explorer = this.sprite(0, 0, 'explorer');
    this.swing = this.add.image(0, 0, 'fx.swing').setVisible(false);
    this.bar = this.add.image(0, 0, 'item.pry-bar').setOrigin(0.12, 0.5).setVisible(false);
    this.syncExplorerSprites();
    // Zones the explorer starts inside do not fire until it leaves and returns.
    for (const z of this.room.zones) if (pointInRect(this.sim, z)) this.insideZones.add(z.id);

    this.setupInput();
    this.setupCamera();

    if (this.session.lastRoomTitle !== this.room.name) {
      this.session.hud.showRoomTitle(this.room.name);
      this.session.lastRoomTitle = this.room.name;
    }

    const offState = this.session.store.subscribe(() => this.refreshFlags());
    const offPause = this.session.onPause((paused) => this.onPause(paused));
    const offNew = this.session.onNewGame(() => this.scene.restart());
    this.cleanups = [offState, offPause, offNew];
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const c of this.cleanups) c();
      this.cleanups = [];
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    });
    // A restart while paused (new game from the menu) stays paused until resumed.
    this.events.once(Phaser.Scenes.Events.CREATE, () => {
      if (this.session.paused) this.sys.pause();
    });
  }

  override update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.elapsed += dt;
    this.session.tick(dt);

    if (!this.session.transitioning) {
      const pointer = this.input.activePointer;
      pointer.updateWorldPoint(this.cameras.main);
      const state = this.session.store.get();
      const k = this.keys;
      stepExplorer(
        this.sim,
        {
          moveX: (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0),
          moveY: (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0),
          aim: { x: pointer.worldX, y: pointer.worldY },
          dodge: this.dodgeQueued,
          attack: this.attackQueued,
          canAttack: state.equipped !== null,
        },
        dt,
        this.room.colliders,
      );
      this.attackQueued = false;
      this.dodgeQueued = false;
      if (this.sim.moving || this.sim.dodge) this.session.hud.hideHint();
      this.checkZones();
      this.updateNearest();
      if (this.interactQueued && this.nearest) this.interact(this.nearest);
    }
    this.interactQueued = false;

    this.syncExplorerSprites();
    this.animateWorld(dt);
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
      if (p.hiddenWhenFlag) s.setVisible(!hasFlag(state, p.hiddenWhenFlag));
      if (p.shadow) this.add.image(p.x, p.y - 1, 'shadow').setDepth(DEPTH.shadows);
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
    });
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    cam.setBackgroundColor(hexToInt(this.room.mood === 'deep' ? SHADES.abyss : PALETTE.ink));
    this.onResize();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    cam.startFollow(this.explorer, true, 0.2, 0.2, 0, BODY_CENTER_Y);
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
    if (paused) {
      this.sys.pause();
    } else {
      this.input.keyboard?.resetKeys();
      this.sys.resume();
    }
  }

  // ---- per-frame ----

  private checkZones(): void {
    for (const z of this.room.zones) {
      const inside = pointInRect(this.sim, z);
      if (inside && !this.insideZones.has(z.id)) {
        this.insideZones.add(z.id);
        this.session.emit(`zone:${z.id}`);
      } else if (!inside) {
        this.insideZones.delete(z.id);
      }
    }
  }

  private updateNearest(): void {
    const state = this.session.store.get();
    let best: Interactable | null = null;
    let bestDist = Infinity;
    for (const i of this.room.interactables) {
      if (i.hiddenWhenFlag && hasFlag(state, i.hiddenWhenFlag)) continue;
      const d = Math.hypot(i.x - this.sim.x, i.y - this.sim.y);
      if (d <= i.radius && d < bestDist) {
        best = i;
        bestDist = d;
      }
    }
    this.nearest = best;
    const prompt = best ? best.prompt : null;
    if (prompt !== this.session.prompt) {
      this.session.prompt = prompt;
      this.session.hud.setPrompt(prompt);
    }
  }

  private interact(target: Interactable): void {
    switch (target.kind) {
      case 'pickup': {
        const taken = this.session.store.update((s) => takePickup(s, target));
        if (taken) {
          this.session.store.update((s) => {
            s.explorer.x = this.sim.x;
            s.explorer.y = this.sim.y;
            s.explorer.facing = this.sim.facing;
          });
          this.session.save();
        }
        break;
      }
      case 'talk':
        this.session.emit(`interact:${target.id}`);
        break;
      case 'lift':
        this.ride(target);
        break;
    }
  }

  private ride(lift: LiftInteractable): void {
    this.session.transitioning = true;
    this.session.prompt = null;
    this.session.hud.setPrompt(null);
    const cam = this.cameras.main;
    cam.fadeOut(FADE_MS, 22, 36, 43);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const target = getRoom(lift.to.room);
      this.session.store.update((s) => placeExplorer(s, target.id, getSpawn(target, lift.to.spawn)));
      this.session.save();
      this.scene.restart();
    });
  }

  private refreshFlags(): void {
    const state = this.session.store.get();
    for (const p of this.room.props) {
      if (!p.hiddenWhenFlag) continue;
      this.props.get(p.id)?.setVisible(!hasFlag(state, p.hiddenWhenFlag));
    }
  }

  private syncExplorerSprites(): void {
    const sim = this.sim;
    const x = Math.round(sim.x);
    const y = Math.round(sim.y);
    this.explorer.setPosition(x, y).setDepth(y);
    this.shadow.setPosition(x, y - 1);

    let frame: number;
    if (sim.dodge) {
      frame = EXPLORER_FRAMES.dodge;
      this.explorer.setFlipX(sim.dodge.dir.x < 0);
    } else {
      const step = sim.moving ? Math.floor(sim.walkMs / 140) % 2 : 0;
      const set = sim.facing === 'up' ? EXPLORER_FRAMES.up : sim.facing === 'down' ? EXPLORER_FRAMES.down : EXPLORER_FRAMES.side;
      frame = set[step] ?? set[0];
      this.explorer.setFlipX(sim.facing === 'left');
    }
    this.explorer.setFrame(frame);
    this.explorer.setAlpha(isInvulnerable(sim) ? 0.78 : 1);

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
      const d = this.add.image(x + dx, y - 2, 'fx.dust').setDepth(y - 1);
      this.tweens.add({ targets: d, alpha: 0, y: y - 6, x: x + dx * 2, duration: 320, onComplete: () => d.destroy() });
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
    for (const { def, gfx } of this.cables) this.drawCable(def, gfx, t);
  }

  /** A sagging line drawn as whole pixels, swaying slowly when slack. */
  private drawCable(def: Cable, gfx: Phaser.GameObjects.Graphics, t: number): void {
    gfx.clear();
    const dx = def.to.x - def.from.x;
    const sway = def.sway * Math.sin(t * 1.7);
    const steps = Math.max(1, Math.abs(Math.round(dx)));
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const x = Math.round(def.from.x + dx * u);
      const bow = 4 * u * (1 - u);
      const y = Math.round(def.from.y + (def.to.y - def.from.y) * u + (def.sag + sway) * bow);
      gfx.fillStyle(hexToInt(PALETTE.ink), 1).fillRect(x, y, 1, 2);
      gfx.fillStyle(hexToInt(SHADES.porcelainShade), 1).fillRect(x, y - 1, 1, 1);
    }
  }
}

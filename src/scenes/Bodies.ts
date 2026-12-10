import type Phaser from 'phaser';
import { EXPLORER_FRAMES, explorerArt } from '../core/artIds';
import { BODY, lootBody } from '../core/death';
import type { ExplorerSim } from '../core/explorer';
import { distance } from '../core/geometry';
import { CLOAKS } from '../core/identity';
import { getItemDef } from '../core/items';
import { hexToInt } from '../core/palette';
import type { BodyInteractable, Interactable, RoomDef } from '../core/rooms/types';
import { TENDER_FLAGS, hasFlag, type Body } from '../core/state';
import type { GameSession } from '../game/session';
import type { RoomFeature, SceneHooks } from './feature';

/** The marker stands at the body's head, a little north-west. */
const MARKER = { x: -12, y: -3 } as const;
/** The name tag floats this far above the marker's foot. */
const LABEL_LIFT = 24;

interface Shown {
  body: Body;
  marker: Phaser.GameObjects.Image;
}

/**
 * The fallen in this room: each lies where it came to rest, in its own cloak.
 * Searching one gives back what it held, once, and leaves a marker with the
 * name on it that stays. A successor's first time beside a body in the
 * gallery, while the tender is still working, gets a quiet line from it.
 */
export class BodiesFeature implements RoomFeature {
  private readonly shown: Shown[] = [];
  private spokeOfSteps = false;

  constructor(
    scene: Phaser.Scene,
    private readonly session: GameSession,
    private readonly room: RoomDef,
    private readonly hooks: SceneHooks,
  ) {
    for (const body of session.store.get().bodies) {
      if (body.roomId !== room.id) continue;
      scene.add.image(body.x, body.y - 1, 'shadow').setScale(1.5, 1).setDepth(-7000);
      scene.add
        .image(body.x, body.y, explorerArt(body.cloak), EXPLORER_FRAMES.fallen)
        .setOrigin(0.5, 1)
        .setDepth(body.y - 2);
      const marker = scene.add
        .image(body.x + MARKER.x, body.y + MARKER.y, 'prop.marker')
        .setOrigin(0.5, 1)
        .setDepth(body.y + MARKER.y)
        .setTint(hexToInt(CLOAKS[body.cloak].light))
        .setVisible(body.looted);
      this.shown.push({ body, marker });
    }
  }

  dispose(): void {
    this.session.labels.clear();
  }

  interactables(): readonly Interactable[] {
    const live = this.session.store.get().bodies;
    const out: BodyInteractable[] = [];
    for (const { body } of this.shown) {
      if (live.find((b) => b.id === body.id)?.looted) continue;
      out.push({ id: `body.${body.id}`, kind: 'body', bodyId: body.id, x: body.x, y: body.y, radius: 26, prompt: `Search ${body.name}'s body` });
    }
    return out;
  }

  interact(i: Interactable): boolean {
    if (i.kind !== 'body') return false;
    let taken: ReturnType<typeof lootBody> = null;
    // The items come back and the body is marked searched, saved as one step.
    this.session.store.update((s) => {
      taken = lootBody(s, i.bodyId);
    });
    this.hooks.keepPosition();
    const got = taken as ReturnType<typeof lootBody>;
    const entry = this.shown.find((s) => s.body.id === i.bodyId);
    if (!entry || got === null) return true;
    entry.marker.setVisible(true);
    this.session.sfx.play('mark');
    const names = got.map((it) => getItemDef(it.defId)?.name ?? it.defId);
    this.session.hud.showFound(entry.body.name, names.length > 0 ? `You take back the ${names.join(' and ').toLowerCase()}.` : 'They carried nothing of their own.');
    return true;
  }

  update(_dtMs: number, ex: ExplorerSim): void {
    this.listen(ex);
    this.label();
  }

  hold(): void {
    this.label();
  }

  /** Two sets of steps in, one going out: the tender noticed. */
  private listen(ex: ExplorerSim): void {
    if (this.spokeOfSteps || this.room.id !== 'gallery') return;
    const state = this.session.store.get();
    if (state.generation <= 1 || hasFlag(state, TENDER_FLAGS.defeated)) return;
    if (!this.shown.some(({ body }) => distance(body, ex) <= BODY.reachRadius)) return;
    this.spokeOfSteps = true;
    this.session.emit('event:successor.reached-body');
  }

  private label(): void {
    const live = this.session.store.get().bodies;
    this.session.labels.set(
      this.shown
        .filter(({ body }) => live.find((b) => b.id === body.id)?.looted)
        .map(({ body }) => {
          const at = this.hooks.toClient(body.x + MARKER.x, body.y + MARKER.y - LABEL_LIFT);
          return { id: body.id, text: body.name, x: at.x, y: at.y, color: CLOAKS[body.cloak].base };
        }),
    );
  }
}

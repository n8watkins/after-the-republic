import type { ArtId } from '../artIds';
import type { Rect, Vec } from '../geometry';
import type { Anchor } from '../spool';
import type { FactGated } from '../state';
import type { ConversationId } from '../talk/conversations';

export type RoomId = 'camp' | 'gallery' | 'farbank';
export type Facing = 'down' | 'up' | 'left' | 'right';

export interface Spawn {
  id: string;
  x: number;
  /** Feet position (y grows downward). */
  y: number;
  facing: Facing;
}

/**
 * Collision. `water` and `drop` (a gap with nothing below) block walking and
 * dodging but not a flying spool; `cover` also blocks projectiles (the pier);
 * `wall` and `prop` only block bodies.
 */
export type ColliderKind = 'wall' | 'water' | 'drop' | 'cover' | 'prop';

/** A gap: something the explorer cannot walk over, though a spool line can cross it. */
export function isGapKind(kind: ColliderKind): boolean {
  return kind === 'water' || kind === 'drop';
}

export interface Collider extends Rect, FactGated {
  id: string;
  kind: ColliderKind;
}

/**
 * Named areas of the room. They describe what a place is (the far bank, the
 * alcove, the tender's bay) for game logic, and tell the placeholder painter
 * what to draw. A painted backdrop replaces the drawing, not the areas.
 */
export type AreaKind =
  | 'floor'
  | 'wall'
  | 'water'
  | 'far-bank'
  | 'alcove'
  | 'doorway'
  | 'tender-bay'
  | 'slab-lane'
  | 'lift-pad'
  | 'ground'
  | 'path'
  | 'river'
  /** Walkable planking over water (the broken footbridge's stub). */
  | 'deck'
  | 'far-shore'
  | 'cliff'
  /** A walkable ledge between gaps (the far bank). */
  | 'ledge'
  /** A gap with nothing below: a dark shaft. */
  | 'drop'
  /** The winding hall beyond the overlook's lip: open darkness. */
  | 'hall';

export interface Area extends Rect {
  id: string;
  kind: AreaKind;
}

/**
 * Entering a zone emits `zone:<id>` once per entry, while the zone is shown.
 * A zone with `to` is a doorway: walking into it goes to that room's spawn.
 */
export interface Zone extends Rect, FactGated {
  id: string;
  to?: { room: RoomId; spawn: string };
}

/**
 * Who can reach a part of a room without carrying anything:
 *   open   anyone
 *   road   only across the gallery's slab: while the tender holds it
 *          (no outcome yet) or for good (alliance); not after salvage
 *   lift   only carried by the allied tender
 * A body that could not be reached is washed to `washTo` (src/core/death.ts).
 */
export type Reach = 'open' | 'road' | 'lift';

export interface Region extends Rect {
  id: string;
  reach: Reach;
  /** Where the water carries a body from here, if it cannot be reached. */
  washTo: { room: RoomId; x: number; y?: number };
  /** How the death card names the place. */
  place: string;
}

/**
 * A drawn object. x,y is its anchor: bottom-center, at the floor line.
 * hiddenWhenFlag hides it (a taken pickup); shownWhenFlag shows it only once
 * set (a dropped item). Both take world facts (see hasFact in state.ts).
 */
export interface Prop extends FactGated {
  id: string;
  art: ArtId;
  x: number;
  y: number;
  /** Floor-level props draw under characters; standing props sort by y. */
  layer: 'floor' | 'standing';
  /** Character sheets animate their idle frames. */
  animate?: boolean;
  flipX?: boolean;
  /** Draw a soft contact shadow at the anchor (characters). */
  shadow?: boolean;
}

interface InteractableBase extends FactGated {
  id: string;
  /** Where the player must stand near, in room pixels. */
  x: number;
  y: number;
  radius: number;
  /** Verb shown after the E key, in American English. */
  prompt: string;
}

export interface PickupInteractable extends InteractableBase {
  kind: 'pickup';
  itemId: string;
  /** Flag set when taken, so a reload never duplicates the item. */
  takenFlag: string;
}

export interface LiftInteractable extends InteractableBase {
  kind: 'lift';
  to: { room: RoomId; spawn: string };
}

/** Opens a conversation (src/core/talk). */
export interface TalkInteractable extends InteractableBase {
  kind: 'talk';
  conversation: ConversationId;
}

/** Looks closely at something: sets a flag (saved) and shows a short note. */
export interface InspectInteractable extends InteractableBase {
  kind: 'inspect';
  /** A note conversation (no speaker) to show. */
  conversation: ConversationId;
  setsFlag: string;
}

/**
 * Something a room feature handles in code: mounting the spool on the winch,
 * looking out from the overlook again.
 */
export interface ActionInteractable extends InteractableBase {
  kind: 'action';
  action: 'mount-spool' | 'overlook';
}

/**
 * The allied tender carries the explorer over a gap: from its station by this
 * spot, on its own line, to one of its run posts across the gap.
 */
export interface CarryInteractable extends InteractableBase {
  kind: 'carry';
  /** Which gap (1 to 3), for its line. */
  gap: number;
  /** Where the tender stands to take the explorer. */
  station: Vec;
  /** The run post its line latches onto (an id in RoomDef.runPosts). */
  post: string;
}

/** A fallen explorer's body or marker (never room data; offered by the bodies feature). */
export interface BodyInteractable extends InteractableBase {
  kind: 'body';
  bodyId: string;
}

export type Interactable =
  | PickupInteractable
  | LiftInteractable
  | TalkInteractable
  | InspectInteractable
  | ActionInteractable
  | CarryInteractable
  | BodyInteractable;

/** A visible line such as the slack bridge cable. Drawn in code. */
export interface Cable extends FactGated {
  id: string;
  from: Vec;
  to: Vec;
  /** Downward sag at the middle, in pixels. */
  sag: number;
  /** Sway amplitude in pixels; 0 for a taut line. */
  sway: number;
}

export interface RoomDef {
  id: RoomId;
  name: string;
  width: number;
  height: number;
  backdrop: ArtId;
  /** Lighting mood for placeholders and effects. */
  mood: 'day' | 'deep';
  spawns: Spawn[];
  colliders: Collider[];
  areas: Area[];
  zones: Zone[];
  props: Prop[];
  interactables: Interactable[];
  cables: Cable[];
  /**
   * Marked points the spool can latch onto, at their floor position. Each has
   * a prop with the same id that draws it.
   */
  anchors: Anchor[];
  /** Points only the allied tender's line latches onto (the far bank's run posts). */
  runPosts?: Anchor[];
  /** Parts of the room that need more than walking to reach (src/core/death.ts). */
  regions?: Region[];
}

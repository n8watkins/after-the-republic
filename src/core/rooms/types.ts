import type { ArtId } from '../artIds';
import type { Rect, Vec } from '../geometry';
import type { Anchor } from '../spool';
import type { FactGated } from '../state';
import type { ConversationId } from '../talk/conversations';

export type RoomId = 'camp' | 'gallery';
export type Facing = 'down' | 'up' | 'left' | 'right';

export interface Spawn {
  id: string;
  x: number;
  /** Feet position (y grows downward). */
  y: number;
  facing: Facing;
}

/**
 * Collision. `water` blocks walking and dodging; `cover` also blocks
 * projectiles later (the pier); `wall` and `prop` only block bodies.
 */
export type ColliderKind = 'wall' | 'water' | 'cover' | 'prop';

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
  | 'cliff';

export interface Area extends Rect {
  id: string;
  kind: AreaKind;
}

/** Entering a zone emits `zone:<id>` once per entry, while the zone is shown. */
export interface Zone extends Rect, FactGated {
  id: string;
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

/** Something a room feature handles in code (mounting the spool on the winch). */
export interface ActionInteractable extends InteractableBase {
  kind: 'action';
  action: 'mount-spool';
}

export type Interactable = PickupInteractable | LiftInteractable | TalkInteractable | InspectInteractable | ActionInteractable;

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
}

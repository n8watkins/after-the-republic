import type { ExplorerSim } from '../core/explorer';
import type { Rect, Vec } from '../core/geometry';
import type { Interactable } from '../core/rooms/types';

/**
 * Something a room has beyond its data: the tender's encounter in the
 * gallery, the bridge works at camp. RoomScene asks each feature in turn, so
 * the scene stays a thin wiring layer.
 */
export interface RoomFeature {
  /** Per frame, after the explorer has moved. */
  update(dtMs: number, ex: ExplorerSim, reeling: boolean): void;
  /** Draw only: the world is held (hit stop, or a conversation is open). */
  hold(): void;
  /** What the explorer's feet collide with, if the feature changes it. */
  solids?(): Rect[];
  /** What stops the explorer's spool, if the feature changes it. */
  blockers?(): Rect[];
  /**
   * The prompt for an interactable now: a string to change it, null to hide
   * it, undefined to leave the room data's prompt.
   */
  promptFor?(i: Interactable): string | null | undefined;
  /** Handle an interaction in code; true if it was handled. */
  interact?(i: Interactable, ex: ExplorerSim): boolean;
  /** A short scene is playing: the explorer stands still. */
  readonly locksExplorer?: boolean;
  /** How far right of the explorer the camera should look. */
  cameraLead?(ex: Vec, viewWidth: number): number;
  /** Interactables that are not room data (bodies of the fallen), offered now. */
  interactables?(): readonly Interactable[];
  /** Draws the explorer itself this frame (riding the tender): RoomScene leaves the sprite where the feature put it. */
  readonly carriesExplorer?: boolean;
  /** Stop and tidy up when the room goes away. */
  dispose?(): void;
}

/** What the room scene lends its features. */
export interface SceneHooks {
  /** A blow along `dir` (the tender's spool, the turning boom): health, feel, and death at zero. */
  struck(dir: Vec): void;
  /** Save where the explorer stands now, with whatever else changed (one step). */
  keepPosition(): void;
  /** A room point in window (client) pixels, for HTML labels. */
  toClient(x: number, y: number): Vec;
}

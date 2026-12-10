import { walkSolids } from './crossing';
import { footBox } from './explorer';
import { rectsOverlap, type Rect } from './geometry';
import { getRoom, type RoomId } from './rooms';
import { isShown, type WorldState } from './state';
import { TENDER } from './tender';

/**
 * What the explorer's feet collide with in a room as it loads, before
 * anything has moved: walls, water (with the slab cut out only where it holds
 * for good, after the alliance) and the tender's body.
 */
export function solidsOnLoad(state: Readonly<WorldState>, roomId: RoomId = state.roomId): Rect[] {
  const room = getRoom(roomId);
  const colliders = room.colliders.filter((c) => isShown(state, c));
  if (!room.areas.some((a) => a.kind === 'tender-bay')) return colliders;
  const lane = room.areas.find((a) => a.kind === 'slab-lane');
  const slab = state.outcome === 'alliance' && lane ? lane : null;
  return walkSolids(colliders, slab, [TENDER.collider]);
}

/**
 * A reload restores a safe position: if the saved spot is inside a solid or
 * over water now (a slab that is not held on load, say), the explorer is put
 * at the room's first spawn. Returns whether it moved them.
 */
export function ensureSafePosition(state: WorldState): boolean {
  const room = getRoom(state.roomId);
  const { x, y } = state.explorer;
  const inside = x > 0 && y > 0 && x < room.width && y < room.height;
  if (inside && !solidsOnLoad(state).some((s) => rectsOverlap(footBox(x, y), s))) return false;
  const spawn = room.spawns[0];
  if (!spawn) return false;
  state.explorer.x = spawn.x;
  state.explorer.y = spawn.y;
  state.explorer.facing = spawn.facing;
  return true;
}

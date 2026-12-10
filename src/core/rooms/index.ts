import { camp } from './camp';
import { farbank } from './farbank';
import { gallery } from './gallery';
import type { RoomDef, RoomId, Spawn } from './types';

export const ROOMS: Readonly<Record<RoomId, RoomDef>> = { camp, gallery, farbank };

export function getRoom(id: RoomId): RoomDef {
  return ROOMS[id];
}

export function isRoomId(value: unknown): value is RoomId {
  return typeof value === 'string' && Object.hasOwn(ROOMS, value);
}

export function getSpawn(room: RoomDef, spawnId: string): Spawn {
  const spawn = room.spawns.find((s) => s.id === spawnId);
  if (!spawn) throw new Error(`Room ${room.id} has no spawn ${spawnId}`);
  return spawn;
}

export type * from './types';
export { isGapKind } from './types';

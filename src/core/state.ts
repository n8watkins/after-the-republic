import { getItemDef, type ItemInstance } from './items';
import type { Facing, PickupInteractable, RoomId, Spawn } from './rooms/types';

export interface ExplorerState {
  name: string;
  x: number;
  y: number;
  facing: Facing;
  health: number;
  maxHealth: number;
}

/**
 * Everything that persists. Plain JSON data only: no class instances, no
 * functions, no engine objects, so it can be saved, diffed and tested.
 */
export interface WorldState {
  roomId: RoomId;
  explorer: ExplorerState;
  /** Item instances, separate from item definitions (src/core/items.ts). */
  inventory: ItemInstance[];
  /** uid of the equipped weapon, if any. */
  equipped: string | null;
  flags: Record<string, boolean>;
  /** How many times each voice line has finished or been skipped. */
  voicePlayed: Record<string, number>;
  /** Next number for item uids, so uids never repeat across saves. */
  nextUid: number;
}

export const FIRST_EXPLORER_NAME = 'Ines';

export function createInitialState(): WorldState {
  return {
    roomId: 'camp',
    explorer: { name: FIRST_EXPLORER_NAME, x: 200, y: 248, facing: 'down', health: 5, maxHealth: 5 },
    inventory: [],
    equipped: null,
    flags: {},
    voicePlayed: {},
    nextUid: 1,
  };
}

export function hasFlag(state: Readonly<WorldState>, flag: string): boolean {
  return state.flags[flag] === true;
}

export function hasItem(state: Readonly<WorldState>, defId: string): boolean {
  return state.inventory.some((i) => i.defId === defId);
}

/** Adds a new instance. Returns null if the item is unique and already held. */
export function addItem(state: WorldState, defId: string): ItemInstance | null {
  const def = getItemDef(defId);
  if (!def) throw new Error(`Unknown item ${defId}`);
  if (def.unique && hasItem(state, defId)) return null;
  const instance: ItemInstance = { uid: `item-${state.nextUid}`, defId };
  state.nextUid += 1;
  state.inventory.push(instance);
  if (def.kind === 'weapon' && state.equipped === null) state.equipped = instance.uid;
  return instance;
}

/** Takes a pickup once. Taking it again, even after a reload, does nothing. */
export function takePickup(state: WorldState, pickup: PickupInteractable): ItemInstance | null {
  if (hasFlag(state, pickup.takenFlag)) return null;
  state.flags[pickup.takenFlag] = true;
  return addItem(state, pickup.itemId);
}

export function placeExplorer(state: WorldState, roomId: RoomId, spawn: Spawn): void {
  state.roomId = roomId;
  state.explorer.x = spawn.x;
  state.explorer.y = spawn.y;
  state.explorer.facing = spawn.facing;
}

export type Listener = (state: Readonly<WorldState>) => void;

/** The one place world state lives. Scenes read it and change it through update(). */
export class WorldStore {
  private state: WorldState;
  private readonly listeners = new Set<Listener>();

  constructor(initial: WorldState = createInitialState()) {
    this.state = initial;
  }

  get(): Readonly<WorldState> {
    return this.state;
  }

  update<T>(change: (draft: WorldState) => T): T {
    const result = change(this.state);
    this.emit();
    return result;
  }

  replace(next: WorldState): void {
    this.state = next;
    this.emit();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** A deep copy, safe to hand to tests or the save module. */
  snapshot(): WorldState {
    return structuredClone(this.state);
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.state);
  }
}

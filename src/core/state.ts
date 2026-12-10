import { FIRST_EXPLORER, type CloakId } from './identity';
import { getItemDef, type ItemInstance } from './items';
import type { Facing, PickupInteractable, RoomId, Spawn } from './rooms/types';
import { TENDER, type TenderSaved } from './tender';

export interface ExplorerState {
  name: string;
  /** The cloak's dye; each successor wears a different one from the last. */
  cloak: CloakId;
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
  /**
   * The cable tender's damage, which persists. Whether it has been warned off
   * or defeated, and whether its spool was taken, are flags (TENDER_FLAGS).
   */
  tender: { health: number };
  /**
   * How the demo went, in one field: still undecided, the spool taken by
   * force, or the counterweight freed with the tender. Set once, never undone.
   */
  outcome: Outcome;
  /** Which explorer this is: 1 for the first, one more for each successor. */
  generation: number;
  /** Everyone who fell, in order, and what they still hold (src/core/death.ts). */
  bodies: Body[];
}

/**
 * A fallen explorer. Where the body lies is always somewhere a successor
 * carrying nothing can reach, if it holds anything (src/core/death.ts).
 */
export interface Body {
  id: string;
  name: string;
  cloak: CloakId;
  roomId: RoomId;
  x: number;
  y: number;
  /** What they carried that was theirs alone (the spool, the keepsake). */
  items: ItemInstance[];
  /** Searched by a successor: the items went back, and a marker stands here. */
  looted: boolean;
  /** Where they fell, for the death card ('on the far bank'). */
  place: string;
  /** The water carried the body from where they fell to a bank someone can reach. */
  washed: boolean;
}

export type Outcome = 'none' | 'salvage' | 'alliance';
export const OUTCOMES: readonly Outcome[] = ['none', 'salvage', 'alliance'];

export const FIRST_EXPLORER_NAME = FIRST_EXPLORER.name;

export const TENDER_FLAGS = {
  warned: 'tender.warned',
  defeated: 'tender.defeated',
  /** The dropped spool pickup's takenFlag (gallery data). */
  spoolTaken: 'taken:gallery.spool',
} as const;

/** World flags of the peaceful route and the camp after. */
export const LOOP_FLAGS = {
  /** The bent pin was inspected: the proposal is unlocked in conversation. */
  pinInspected: 'inspected:counterweight',
  /** The tender agreed to slacken its line when the explorer is at the pin. */
  proposed: 'counterweight.proposed',
  /** The camp bridge is in place (either ending). */
  bridgeFixed: 'bridge.fixed',
  /** The end card has been shown for this save. */
  endCardSeen: 'endcard.seen',
} as const;

/** World flags of the far bank, the keepsake and the successor path. */
export const FAR_FLAGS = {
  /** The overlook illustration has been shown. */
  overlookSeen: 'overlook.seen',
  /** The keepsake's pickup takenFlag (far bank data). */
  toothTaken: 'taken:farbank.tooth',
  /** The keepsake was carried to camp and sits on the rigger's bench. */
  keepsakeHome: 'keepsake.home',
  /** An explorer fell and the death card has not been dismissed yet. */
  deathCardDue: 'deathcard.due',
} as const;

export function createInitialState(): WorldState {
  return {
    roomId: 'camp',
    explorer: { name: FIRST_EXPLORER.name, cloak: FIRST_EXPLORER.cloak, x: 200, y: 248, facing: 'down', health: 5, maxHealth: 5 },
    inventory: [],
    equipped: null,
    flags: {},
    voicePlayed: {},
    nextUid: 1,
    tender: { health: TENDER.maxHealth },
    outcome: 'none',
    generation: 1,
    bodies: [],
  };
}

export function tenderSavedFrom(state: Readonly<WorldState>): TenderSaved {
  return {
    health: state.tender.health,
    warned: hasFlag(state, TENDER_FLAGS.warned),
    defeated: hasFlag(state, TENDER_FLAGS.defeated),
    allied: state.outcome === 'alliance',
    offered: hasFlag(state, LOOP_FLAGS.proposed),
  };
}

/**
 * Write the tender's lasting state. Defeat decides the outcome (salvage) in
 * the same step. Alliance is committed with commitAlliance, never from here.
 */
export function recordTender(state: WorldState, saved: Pick<TenderSaved, 'health' | 'warned' | 'defeated'>): void {
  if (state.outcome === 'alliance') return;
  state.tender.health = saved.health;
  if (saved.warned) state.flags[TENDER_FLAGS.warned] = true;
  if (saved.defeated) {
    state.flags[TENDER_FLAGS.defeated] = true;
    commitOutcome(state, 'salvage');
  }
}

/** Set the outcome once. Returns false (and changes nothing) if one is already set. */
export function commitOutcome(state: WorldState, outcome: Exclude<Outcome, 'none'>): boolean {
  if (state.outcome !== 'none') return false;
  state.outcome = outcome;
  return true;
}

/**
 * The pin is pulled: the alliance, saved as one step with where the explorer
 * stands. Impossible once the tender has been defeated.
 */
export function commitAlliance(state: WorldState, at: { x: number; y: number }): boolean {
  if (hasFlag(state, TENDER_FLAGS.defeated)) return false;
  if (!commitOutcome(state, 'alliance')) return false;
  state.explorer.x = at.x;
  state.explorer.y = at.y;
  return true;
}

export function hasFlag(state: Readonly<WorldState>, flag: string): boolean {
  return state.flags[flag] === true;
}

/**
 * A condition on the world, used by room data, voice lines and conversations:
 *   outcome:<none|salvage|alliance>   the saved outcome
 *   has:<itemId>                      the explorer carries the item
 *   anything else                     a world flag
 */
export function hasFact(state: Readonly<WorldState>, fact: string): boolean {
  if (fact.startsWith('outcome:')) return state.outcome === fact.slice('outcome:'.length);
  if (fact.startsWith('has:')) return hasItem(state, fact.slice('has:'.length));
  return hasFlag(state, fact);
}

/** One fact, or several that must all hold (shown) / any of which hides. */
export type FactList = string | readonly string[];

function facts(list: FactList | undefined): readonly string[] {
  if (list === undefined) return [];
  return typeof list === 'string' ? [list] : list;
}

export interface FactGated {
  /** Shown only while every one of these facts holds. */
  shownWhenFlag?: FactList;
  /** Hidden once any of these facts holds. */
  hiddenWhenFlag?: FactList;
}

/** Whether a fact-gated prop, collider, zone, cable or interactable is present in the world now. */
export function isShown(state: Readonly<WorldState>, thing: FactGated): boolean {
  if (!facts(thing.shownWhenFlag).every((f) => hasFact(state, f))) return false;
  return !facts(thing.hiddenWhenFlag).some((f) => hasFact(state, f));
}

export function isGated(thing: FactGated): boolean {
  return thing.shownWhenFlag !== undefined || thing.hiddenWhenFlag !== undefined;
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

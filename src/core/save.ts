import { FIRST_EXPLORER, isCloakId } from './identity';
import { getItemDef } from './items';
import { isRoomId } from './rooms';
import { OUTCOMES, type Outcome, type WorldState } from './state';
import { TENDER } from './tender';

/**
 * Versioned save. A save is an envelope { version, savedAt, state }.
 * When WorldState changes shape: bump SAVE_VERSION and add a migration from
 * the previous version to MIGRATIONS. Old saves are migrated step by step;
 * saves from a newer build, or that fail validation, are refused and the
 * stored data is left untouched.
 */
export const SAVE_VERSION = 4;
export const SAVE_KEY = 'after-the-republic.save';

export interface SaveEnvelope {
  version: number;
  savedAt: string;
  state: WorldState;
}

/** The subset of localStorage the save module needs; tests pass a fake. */
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Migration from version N (the key) to N + 1. Input is untrusted JSON. */
export type Migration = (state: unknown) => unknown;
export type MigrationTable = Readonly<Record<number, Migration>>;

export const MIGRATIONS: MigrationTable = {
  // v2 (step 2): the cable tender's damage. A v1 save never met it.
  1: (state) => (isRecord(state) ? { ...state, tender: { health: TENDER.maxHealth } } : state),
  // v3 (step 3): the outcome. A step 2 save with the tender defeated has
  // already taken the salvage route; any other is still undecided.
  2: (state) => {
    if (!isRecord(state)) return state;
    const flags = isRecord(state.flags) ? state.flags : {};
    return { ...state, outcome: flags['tender.defeated'] === true ? 'salvage' : 'none' };
  },
  // v4 (step 4): who is exploring and who fell. Every step 3 save is still
  // its first explorer, in the first explorer's ochre cloak, with no bodies.
  3: (state) => {
    if (!isRecord(state)) return state;
    const explorer = isRecord(state.explorer) ? { cloak: FIRST_EXPLORER.cloak, ...state.explorer } : state.explorer;
    return { ...state, explorer, generation: 1, bodies: [] };
  },
};

export type LoadResult =
  | { ok: true; state: WorldState; migratedFrom: number | null }
  | { ok: false; reason: 'empty' | 'corrupt' | 'future-version' | 'unknown-version' | 'invalid' };

export function serialize(state: WorldState, now: Date = new Date()): string {
  const envelope: SaveEnvelope = { version: SAVE_VERSION, savedAt: now.toISOString(), state };
  return JSON.stringify(envelope);
}

export function deserialize(
  raw: string | null,
  migrations: MigrationTable = MIGRATIONS,
  currentVersion: number = SAVE_VERSION,
): LoadResult {
  if (raw === null || raw === '') return { ok: false, reason: 'empty' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  if (!isRecord(parsed) || !Number.isInteger(parsed.version)) return { ok: false, reason: 'corrupt' };

  const version = parsed.version as number;
  if (version > currentVersion) return { ok: false, reason: 'future-version' };
  if (version < 1) return { ok: false, reason: 'unknown-version' };

  let state: unknown = parsed.state;
  for (let v = version; v < currentVersion; v += 1) {
    const step = migrations[v];
    if (!step) return { ok: false, reason: 'unknown-version' };
    state = step(state);
  }
  if (!isWorldState(state)) return { ok: false, reason: 'invalid' };
  return { ok: true, state, migratedFrom: version === currentVersion ? null : version };
}

export function saveGame(storage: SaveStorage, state: WorldState, now?: Date): void {
  storage.setItem(SAVE_KEY, serialize(state, now));
}

export function loadGame(storage: SaveStorage): LoadResult {
  return deserialize(storage.getItem(SAVE_KEY));
}

export function clearSave(storage: SaveStorage): void {
  storage.removeItem(SAVE_KEY);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FACINGS = new Set(['down', 'up', 'left', 'right']);

/** Structural check of untrusted data against the current WorldState shape. */
export function isWorldState(value: unknown): value is WorldState {
  if (!isRecord(value)) return false;
  if (!isRoomId(value.roomId)) return false;
  if (!Number.isInteger(value.nextUid) || (value.nextUid as number) < 1) return false;

  const e = value.explorer;
  if (!isRecord(e)) return false;
  if (typeof e.name !== 'string') return false;
  for (const key of ['x', 'y', 'health', 'maxHealth'] as const) {
    if (typeof e[key] !== 'number' || !Number.isFinite(e[key])) return false;
  }
  if (typeof e.facing !== 'string' || !FACINGS.has(e.facing)) return false;

  if (!Array.isArray(value.inventory)) return false;
  const uids = new Set<string>();
  for (const item of value.inventory) {
    if (!isRecord(item) || typeof item.uid !== 'string' || typeof item.defId !== 'string') return false;
    if (!getItemDef(item.defId) || uids.has(item.uid)) return false;
    uids.add(item.uid);
  }
  if (value.equipped !== null && !(typeof value.equipped === 'string' && uids.has(value.equipped))) return false;

  if (!isRecord(value.flags) || !Object.values(value.flags).every((f) => typeof f === 'boolean')) return false;
  if (!isRecord(value.voicePlayed)) return false;
  if (!Object.values(value.voicePlayed).every((n) => Number.isInteger(n) && (n as number) >= 0)) return false;

  const t = value.tender;
  if (!isRecord(t) || !Number.isInteger(t.health)) return false;
  if ((t.health as number) < 0 || (t.health as number) > TENDER.maxHealth) return false;

  if (!OUTCOMES.includes(value.outcome as Outcome)) return false;
  // The two endings exclude each other: alliance never with a defeated tender.
  if (value.outcome === 'alliance' && (value.flags as Record<string, boolean>)['tender.defeated'] === true) return false;

  if (!isCloakId(e.cloak)) return false;
  if (!Number.isInteger(value.generation) || (value.generation as number) < 1) return false;
  if (!Array.isArray(value.bodies)) return false;
  const bodyIds = new Set<string>();
  const unique = new Set(
    (value.inventory as { defId: string }[]).filter((i) => getItemDef(i.defId)?.unique).map((i) => i.defId),
  );
  for (const b of value.bodies) {
    if (!isRecord(b) || typeof b.id !== 'string' || bodyIds.has(b.id)) return false;
    bodyIds.add(b.id);
    if (typeof b.name !== 'string' || !isCloakId(b.cloak) || !isRoomId(b.roomId)) return false;
    if (typeof b.x !== 'number' || !Number.isFinite(b.x) || typeof b.y !== 'number' || !Number.isFinite(b.y)) return false;
    if (typeof b.looted !== 'boolean' || typeof b.washed !== 'boolean' || typeof b.place !== 'string') return false;
    if (!Array.isArray(b.items)) return false;
    for (const item of b.items) {
      if (!isRecord(item) || typeof item.uid !== 'string' || typeof item.defId !== 'string') return false;
      const def = getItemDef(item.defId);
      if (!def || uids.has(item.uid)) return false;
      uids.add(item.uid);
      // A unique item exists once: in the inventory or on one body, never both.
      if (def.unique) {
        if (unique.has(item.defId)) return false;
        unique.add(item.defId);
      }
    }
    if (b.looted && b.items.length > 0) return false;
  }
  return true;
}

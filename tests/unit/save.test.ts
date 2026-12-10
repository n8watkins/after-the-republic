import { describe, expect, it } from 'vitest';
import { getRoom } from '../../src/core/rooms';
import type { PickupInteractable } from '../../src/core/rooms';
import {
  SAVE_KEY,
  SAVE_VERSION,
  clearSave,
  deserialize,
  loadGame,
  saveGame,
  serialize,
  type SaveStorage,
} from '../../src/core/save';
import { bridgeDueOnArrival, canMountSpool, endCardDue, fixBridge, markEndCardSeen } from '../../src/core/ending';
import { ensureSafePosition } from '../../src/core/safety';
import {
  addItem,
  commitAlliance,
  commitOutcome,
  createInitialState,
  hasFact,
  hasFlag,
  isShown,
  recordTender,
  takePickup,
  tenderSavedFrom,
} from '../../src/core/state';
import { TENDER } from '../../src/core/tender';

class MemoryStorage implements SaveStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function pryBarPickup(): PickupInteractable {
  const found = getRoom('camp').interactables.find((i) => i.id === 'camp.pry-bar');
  if (found?.kind !== 'pickup') throw new Error('camp.pry-bar missing');
  return found;
}

function playedState() {
  const state = createInitialState();
  takePickup(state, pryBarPickup());
  state.roomId = 'gallery';
  state.explorer.x = 112;
  state.explorer.y = 392;
  state.explorer.facing = 'right';
  state.voicePlayed['rigger.hear-the-hook'] = 1;
  return state;
}

describe('save and load', () => {
  it('round-trips the full world state through storage', () => {
    const storage = new MemoryStorage();
    const state = playedState();
    saveGame(storage, state, new Date('2026-12-10T00:00:00Z'));

    const loaded = loadGame(storage);
    expect(loaded).toEqual({ ok: true, state, migratedFrom: null });
  });

  it('writes a versioned envelope', () => {
    const raw = serialize(createInitialState(), new Date('2026-12-10T00:00:00Z'));
    const parsed = JSON.parse(raw) as { version: number; savedAt: string };
    expect(parsed.version).toBe(SAVE_VERSION);
    expect(parsed.savedAt).toBe('2026-12-10T00:00:00.000Z');
  });

  it('never duplicates a pickup after a reload', () => {
    const storage = new MemoryStorage();
    saveGame(storage, playedState());
    const loaded = loadGame(storage);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(takePickup(loaded.state, pryBarPickup())).toBeNull();
    expect(loaded.state.inventory.filter((i) => i.defId === 'pry-bar')).toHaveLength(1);
  });

  it('reports an empty slot', () => {
    expect(loadGame(new MemoryStorage())).toEqual({ ok: false, reason: 'empty' });
  });

  it('refuses corrupt data without touching it', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{not json');
    expect(loadGame(storage)).toEqual({ ok: false, reason: 'corrupt' });
    expect(storage.getItem(SAVE_KEY)).toBe('{not json');
    expect(deserialize('[]')).toEqual({ ok: false, reason: 'corrupt' });
    expect(deserialize('{"state":{}}')).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('refuses a save from a newer build', () => {
    const raw = JSON.stringify({ version: SAVE_VERSION + 1, savedAt: '', state: createInitialState() });
    expect(deserialize(raw)).toEqual({ ok: false, reason: 'future-version' });
  });

  it('refuses versions it has no migration for', () => {
    const raw = JSON.stringify({ version: 0, savedAt: '', state: createInitialState() });
    expect(deserialize(raw)).toEqual({ ok: false, reason: 'unknown-version' });
    const gap = JSON.stringify({ version: 1, savedAt: '', state: createInitialState() });
    expect(deserialize(gap, {}, 3)).toEqual({ ok: false, reason: 'unknown-version' });
  });

  it('migrates old saves step by step', () => {
    // Pretend the current format is v3 and v1 saves stored the room as "room".
    const v1 = { ...createInitialState(), room: 'gallery' } as Record<string, unknown>;
    delete v1.roomId;
    const raw = JSON.stringify({ version: 1, savedAt: '', state: v1 });
    const migrations = {
      1: (s: unknown) => {
        const { room, ...rest } = s as Record<string, unknown>;
        return { ...rest, roomId: room };
      },
      2: (s: unknown) => ({ ...(s as object), flags: { ...(s as { flags: object }).flags, migrated: true } }),
    };
    const result = deserialize(raw, migrations, 3);
    if (!result.ok) throw new Error(result.reason);
    expect(result.migratedFrom).toBe(1);
    expect(result.state.roomId).toBe('gallery');
    expect(result.state.flags.migrated).toBe(true);
  });

  it('refuses structurally invalid states', () => {
    const cases: ((s: Record<string, unknown>) => void)[] = [
      (s) => (s.roomId = 'nowhere'),
      (s) => (s.inventory = [{ uid: 'item-1', defId: 'laser' }]),
      (s) => (s.inventory = [{ uid: 'a', defId: 'pry-bar' }, { uid: 'a', defId: 'pry-bar' }]),
      (s) => (s.equipped = 'item-99'),
      (s) => ((s.explorer as Record<string, unknown>).x = 'left'),
      (s) => ((s.explorer as Record<string, unknown>).facing = 'north'),
      (s) => (s.flags = { a: 'yes' }),
      (s) => (s.voicePlayed = { a: -1 }),
      (s) => (s.nextUid = 0),
      (s) => delete s.tender,
      (s) => (s.tender = { health: -1 }),
      (s) => (s.tender = { health: 99 }),
      (s) => (s.tender = { health: 2.5 }),
    ];
    for (const breakIt of cases) {
      const state = createInitialState() as unknown as Record<string, unknown>;
      breakIt(state);
      const raw = JSON.stringify({ version: SAVE_VERSION, savedAt: '', state });
      expect(deserialize(raw)).toEqual({ ok: false, reason: 'invalid' });
    }
  });

  it('clears the slot', () => {
    const storage = new MemoryStorage();
    saveGame(storage, createInitialState());
    clearSave(storage);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe('save version 2: the cable tender', () => {
  it('migrates a step 1 (v1) save: the tender has not been met, at full health', () => {
    const v1 = playedState() as unknown as Record<string, unknown>;
    delete v1.tender;
    const result = deserialize(JSON.stringify({ version: 1, savedAt: '', state: v1 }));
    if (!result.ok) throw new Error(result.reason);
    expect(result.migratedFrom).toBe(1);
    expect(result.state.tender).toEqual({ health: TENDER.maxHealth });
    expect(result.state.inventory.map((i) => i.defId)).toEqual(['pry-bar']);
    expect(tenderSavedFrom(result.state)).toEqual({ health: TENDER.maxHealth, warned: false, defeated: false, allied: false, offered: false });
    expect(result.state.outcome).toBe('none');
  });

  it('keeps the tender defeated, the slab sunk and one spool across a reload', () => {
    const storage = new MemoryStorage();
    const state = playedState();
    recordTender(state, { health: 0, warned: true, defeated: true });
    const pickup = getRoom('gallery').interactables.find((i) => i.id === 'gallery.spool');
    if (pickup?.kind !== 'pickup') throw new Error('gallery.spool missing');
    expect(isShown(state, pickup)).toBe(true);
    expect(takePickup(state, pickup)?.defId).toBe('spool');
    expect(isShown(state, pickup)).toBe(false);
    saveGame(storage, state);

    const loaded = loadGame(storage);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(tenderSavedFrom(loaded.state)).toEqual({ health: 0, warned: true, defeated: true, allied: false, offered: false });
    expect(loaded.state.outcome).toBe('salvage');
    expect(takePickup(loaded.state, pickup)).toBeNull();
    expect(loaded.state.inventory.filter((i) => i.defId === 'spool')).toHaveLength(1);
    expect(isShown(loaded.state, pickup)).toBe(false);
  });

  it('records damage and the warning without un-setting them', () => {
    const state = createInitialState();
    recordTender(state, { health: 4, warned: true, defeated: false });
    recordTender(state, { health: 3, warned: false, defeated: false });
    expect(tenderSavedFrom(state)).toEqual({ health: 3, warned: true, defeated: false, allied: false, offered: false });
  });
});

describe('save version 3: the outcome and the camp after', () => {
  function v2Envelope(state: Record<string, unknown>): string {
    return JSON.stringify({ version: 2, savedAt: '', state });
  }

  function asV2(state: ReturnType<typeof createInitialState>): Record<string, unknown> {
    const v2 = structuredClone(state) as unknown as Record<string, unknown>;
    delete v2.outcome;
    return v2;
  }

  it('migrates a step 2 save with the tender standing to an undecided outcome', () => {
    const result = deserialize(v2Envelope(asV2(playedState())));
    if (!result.ok) throw new Error(result.reason);
    expect(result.migratedFrom).toBe(2);
    expect(result.state.outcome).toBe('none');
    expect(result.state.inventory.map((i) => i.defId)).toEqual(['pry-bar']);
  });

  it('migrates a step 2 save with the tender defeated to the salvage outcome, spool kept once', () => {
    const state = playedState();
    state.flags['tender.defeated'] = true;
    state.flags['taken:gallery.spool'] = true;
    state.tender.health = 0;
    addItem(state, 'spool');
    const result = deserialize(v2Envelope(asV2(state)));
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.outcome).toBe('salvage');
    expect(result.state.inventory.filter((i) => i.defId === 'spool')).toHaveLength(1);
  });

  it('refuses an unknown outcome, or an alliance with a defeated tender', () => {
    const bad = createInitialState() as unknown as Record<string, unknown>;
    bad.outcome = 'both';
    expect(deserialize(JSON.stringify({ version: SAVE_VERSION, savedAt: '', state: bad }))).toEqual({ ok: false, reason: 'invalid' });
    const both = createInitialState();
    both.outcome = 'alliance';
    both.flags['tender.defeated'] = true;
    expect(deserialize(JSON.stringify({ version: SAVE_VERSION, savedAt: '', state: both }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('keeps the outcome, the bridge and the end card across a reload', () => {
    const storage = new MemoryStorage();
    const state = playedState();
    expect(commitAlliance(state, { x: 334, y: 92 })).toBe(true);
    expect(fixBridge(state)).toBe(true);
    expect(markEndCardSeen(state)).toBe(true);
    saveGame(storage, state);
    const loaded = loadGame(storage);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.state.outcome).toBe('alliance');
    expect(fixBridge(loaded.state)).toBe(false);
    expect(markEndCardSeen(loaded.state)).toBe(false);
  });
});

describe('outcomes exclude each other', () => {
  it('a defeated tender decides salvage, and alliance can no longer happen', () => {
    const state = createInitialState();
    recordTender(state, { health: 0, warned: true, defeated: true });
    expect(state.outcome).toBe('salvage');
    expect(commitAlliance(state, { x: 1, y: 1 })).toBe(false);
    expect(state.outcome).toBe('salvage');
    expect(commitOutcome(state, 'alliance')).toBe(false);
  });

  it('after the alliance the tender can never be recorded as damaged or defeated', () => {
    const state = createInitialState();
    expect(commitAlliance(state, { x: 334, y: 92 })).toBe(true);
    expect([state.explorer.x, state.explorer.y]).toEqual([334, 92]);
    recordTender(state, { health: 0, warned: true, defeated: true });
    expect(state.outcome).toBe('alliance');
    expect(hasFlag(state, 'tender.defeated')).toBe(false);
    expect(state.tender.health).toBe(TENDER.maxHealth);
    expect(tenderSavedFrom(state)).toMatchObject({ allied: true, defeated: false });
  });

  it('facts read the outcome, carried items and flags', () => {
    const state = createInitialState();
    expect(hasFact(state, 'outcome:none')).toBe(true);
    expect(hasFact(state, 'has:spool')).toBe(false);
    addItem(state, 'spool');
    expect(hasFact(state, 'has:spool')).toBe(true);
    commitOutcome(state, 'salvage');
    expect(hasFact(state, 'outcome:salvage')).toBe(true);
    expect(isShown(state, { shownWhenFlag: ['outcome:salvage', 'has:spool'], hiddenWhenFlag: 'bridge.fixed' })).toBe(true);
    state.flags['bridge.fixed'] = true;
    expect(isShown(state, { shownWhenFlag: ['outcome:salvage', 'has:spool'], hiddenWhenFlag: 'bridge.fixed' })).toBe(false);
  });
});

describe('the bridge is fixed exactly once', () => {
  it('salvage: only with the spool carried, once; the spool stays in hand', () => {
    const state = createInitialState();
    expect(fixBridge(state)).toBe(false);
    recordTender(state, { health: 0, warned: true, defeated: true });
    expect(canMountSpool(state)).toBe(false);
    expect(fixBridge(state)).toBe(false);
    addItem(state, 'spool');
    expect(canMountSpool(state)).toBe(true);
    expect(fixBridge(state)).toBe(true);
    expect(fixBridge(state)).toBe(false);
    expect(canMountSpool(state)).toBe(false);
    expect(state.inventory.filter((i) => i.defId === 'spool')).toHaveLength(1);
  });

  it('alliance: due on arrival at camp, then never again', () => {
    const state = createInitialState();
    expect(bridgeDueOnArrival(state)).toBe(false);
    commitAlliance(state, { x: 334, y: 92 });
    expect(bridgeDueOnArrival(state)).toBe(true);
    expect(fixBridge(state)).toBe(true);
    expect(bridgeDueOnArrival(state)).toBe(false);
    expect(fixBridge(state)).toBe(false);
  });

  it('the end card is due once the bridge is fixed, and shown once', () => {
    const state = createInitialState();
    expect(endCardDue(state)).toBe(false);
    commitAlliance(state, { x: 334, y: 92 });
    fixBridge(state);
    expect(endCardDue(state)).toBe(true);
    expect(markEndCardSeen(state)).toBe(true);
    expect(markEndCardSeen(state)).toBe(false);
    expect(endCardDue(state)).toBe(false);
  });
});

describe('a reload restores a safe position', () => {
  it('leaves a safe position alone', () => {
    const state = playedState();
    expect(ensureSafePosition(state)).toBe(false);
    expect([state.explorer.x, state.explorer.y]).toEqual([112, 392]);
  });

  it('moves the explorer off a slab that is not held on load', () => {
    const state = playedState();
    state.explorer.x = 688;
    state.explorer.y = 232;
    expect(ensureSafePosition(state)).toBe(true);
    expect([state.explorer.x, state.explorer.y]).toEqual([112, 392]);
  });

  it('keeps the explorer on the slab once the counterweight holds it', () => {
    const state = playedState();
    commitAlliance(state, { x: 688, y: 232 });
    expect(ensureSafePosition(state)).toBe(false);
  });

  it('on the camp bridge: safe only once it is in place', () => {
    const state = createInitialState();
    state.explorer.x = 672;
    state.explorer.y = 230;
    expect(ensureSafePosition(state)).toBe(true);
    expect(state.explorer.x).toBe(200);
    commitAlliance(state, { x: 0, y: 0 });
    state.roomId = 'camp';
    fixBridge(state);
    state.explorer.x = 672;
    state.explorer.y = 230;
    expect(ensureSafePosition(state)).toBe(false);
  });
});

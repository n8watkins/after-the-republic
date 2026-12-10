import { describe, expect, it, vi } from 'vitest';
import { getRoom, getSpawn } from '../../src/core/rooms';
import { WorldStore, addItem, createInitialState, hasFlag, placeExplorer } from '../../src/core/state';

describe('world state', () => {
  it('starts at camp with nothing carried', () => {
    const state = createInitialState();
    expect(state.roomId).toBe('camp');
    expect(state.inventory).toEqual([]);
    expect(state.equipped).toBeNull();
    const start = getSpawn(getRoom('camp'), 'start');
    expect({ x: state.explorer.x, y: state.explorer.y }).toEqual({ x: start.x, y: start.y });
  });

  it('gives item instances unique uids and equips the first weapon', () => {
    const state = createInitialState();
    const bar = addItem(state, 'pry-bar');
    expect(bar).toEqual({ uid: 'item-1', defId: 'pry-bar' });
    expect(state.equipped).toBe('item-1');
    expect(state.nextUid).toBe(2);
  });

  it('refuses a second copy of a unique item', () => {
    const state = createInitialState();
    addItem(state, 'pry-bar');
    expect(addItem(state, 'pry-bar')).toBeNull();
    expect(state.inventory).toHaveLength(1);
  });

  it('throws on unknown items', () => {
    expect(() => addItem(createInitialState(), 'laser')).toThrow();
  });

  it('places the explorer at a spawn', () => {
    const state = createInitialState();
    placeExplorer(state, 'gallery', getSpawn(getRoom('gallery'), 'from-lift'));
    expect(state.roomId).toBe('gallery');
    expect(state.explorer.facing).toBe('right');
  });

  it('store notifies subscribers and snapshots are detached', () => {
    const store = new WorldStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.update((s) => (s.flags.test = true));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(hasFlag(store.get(), 'test')).toBe(true);

    const snap = store.snapshot();
    snap.flags.other = true;
    expect(hasFlag(store.get(), 'other')).toBe(false);

    off();
    store.update((s) => (s.flags.again = true));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

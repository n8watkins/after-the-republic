import { describe, expect, it } from 'vitest';
import { BODY, bodyNear, commitDeath, dismissDeathCard, lastBody, lootBody, placeBody, reachableWithNothing } from '../../src/core/death';
import { deliverKeepsake, keepsakeLine } from '../../src/core/ending';
import { footBox } from '../../src/core/explorer';
import { distance, rectsOverlap } from '../../src/core/geometry';
import { CLOAKS, CLOAK_IDS, SUCCESSOR_NAMES, explorerFor } from '../../src/core/identity';
import { getRoom } from '../../src/core/rooms';
import { solidsOnLoad } from '../../src/core/safety';
import { deserialize, serialize, isWorldState } from '../../src/core/save';
import { FAR_FLAGS, addItem, createInitialState, hasFlag, hasItem, placeExplorer, type WorldState } from '../../src/core/state';
import { deathCardLines } from '../../src/ui/deathCard';

/** A salvage save on the far bank, carrying the bar, the spool and the keepsake. */
function salvageOnFarBank(x: number, y: number): WorldState {
  const s = createInitialState();
  addItem(s, 'pry-bar');
  s.equipped = s.inventory[0]?.uid ?? null;
  addItem(s, 'spool');
  addItem(s, 'tooth');
  s.flags['taken:camp.pry-bar'] = true;
  s.flags['tender.defeated'] = true;
  s.flags['taken:gallery.spool'] = true;
  s.flags['taken:farbank.tooth'] = true;
  s.flags['overlook.seen'] = true;
  s.flags['inspected:counterweight'] = true;
  s.tender.health = 0;
  s.outcome = 'salvage';
  placeExplorer(s, 'farbank', { id: 'here', x, y, facing: 'right' });
  return s;
}

function clearOfSolids(s: WorldState, roomId: Parameters<typeof solidsOnLoad>[1], p: { x: number; y: number }): boolean {
  return !solidsOnLoad(s, roomId).some((c) => rectsOverlap(footBox(p.x, p.y), c));
}

describe('identity: who comes next', () => {
  it('starts with Ines in ochre and gives every successor a new name and a different cloak', () => {
    expect(explorerFor(1)).toEqual({ name: 'Ines', cloak: 'ochre' });
    const seen = new Set<string>();
    for (let g = 2; g < 2 + SUCCESSOR_NAMES.length; g += 1) {
      const e = explorerFor(g);
      expect(seen.has(e.name)).toBe(false);
      seen.add(e.name);
      expect(e.cloak).not.toBe(explorerFor(g - 1).cloak);
    }
    expect(SUCCESSOR_NAMES.length).toBeGreaterThanOrEqual(20);
    // After the list runs out, names stay unique.
    expect(explorerFor(2 + SUCCESSOR_NAMES.length).name).not.toBe(explorerFor(2).name);
    for (const id of CLOAK_IDS) expect(CLOAKS[id].base).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe('death: the body, the successor, the card', () => {
  it('leaves a body where they fell on reachable floor, holding the spool and keepsake but not the bar', () => {
    const s = createInitialState();
    addItem(s, 'pry-bar');
    s.equipped = s.inventory[0]?.uid ?? null;
    placeExplorer(s, 'gallery', { id: 'here', x: 300, y: 300, facing: 'right' });
    const body = commitDeath(s, { roomId: 'gallery', x: 300, y: 300 });
    expect(body).toMatchObject({ id: 'body-1', name: 'Ines', cloak: 'ochre', roomId: 'gallery', x: 300, y: 300, items: [], washed: false, looted: false });
    expect(body.place).toBe('in the gallery');
    // The successor at camp with the bar in hand, full health.
    expect(s.roomId).toBe('camp');
    expect(s.generation).toBe(2);
    expect(s.explorer).toMatchObject({ name: 'Oren', cloak: 'madder', health: s.explorer.maxHealth });
    expect(hasItem(s, 'pry-bar')).toBe(true);
    expect(s.equipped).not.toBeNull();
    expect(hasFlag(s, FAR_FLAGS.deathCardDue)).toBe(true);
    expect(dismissDeathCard(s)).toBe(true);
    expect(dismissDeathCard(s)).toBe(false);
  });

  it('carries over discoveries, the outcome, the bridge and the overlook; only health resets', () => {
    const s = salvageOnFarBank(700, 240);
    s.flags['bridge.fixed'] = true;
    s.explorer.health = 0;
    const before = { flags: { ...s.flags }, outcome: s.outcome, tender: { ...s.tender } };
    commitDeath(s, { roomId: 'farbank', x: 700, y: 240 });
    for (const [k, v] of Object.entries(before.flags)) expect(s.flags[k]).toBe(v);
    expect(s.outcome).toBe(before.outcome);
    expect(s.tender).toEqual(before.tender);
    expect(s.explorer.health).toBe(s.explorer.maxHealth);
    // The spool and the keepsake are on the body, not in two places.
    expect(hasItem(s, 'spool')).toBe(false);
    expect(hasItem(s, 'tooth')).toBe(false);
    expect(lastBody(s)?.items.map((i) => i.defId).sort()).toEqual(['spool', 'tooth']);
    expect(isWorldState(s)).toBe(true);
  });

  it('washes a body nobody could reach to the gallery near bank, on open floor', () => {
    // Salvage, ledge C: only the spool reaches it, and the spool is on the body.
    const s = salvageOnFarBank(700, 240);
    expect(reachableWithNothing(s, 'farbank', { x: 700, y: 240 })).toBe(false);
    const body = commitDeath(s, { roomId: 'farbank', x: 700, y: 240 });
    expect(body.roomId).toBe('gallery');
    expect(body.washed).toBe(true);
    expect(body.place).toBe('on the far bank, before the boom');
    expect(Math.abs(body.x - 622)).toBeLessThanOrEqual(BODY.spacing * 2);
    expect(clearOfSolids(s, 'gallery', body)).toBe(true);
    // Reachable by a successor with nothing, under the salvage outcome.
    expect(reachableWithNothing(s, 'gallery', body, true)).toBe(true);
  });

  it('keeps a body where it fell when it can be walked or carried to', () => {
    // Alliance, ledge C: the tender's lifts reach it with nothing in hand.
    const s = salvageOnFarBank(700, 240);
    s.flags['tender.defeated'] = false;
    s.tender.health = 6;
    s.outcome = 'alliance';
    s.inventory = s.inventory.filter((i) => i.defId !== 'spool');
    const body = commitDeath(s, { roomId: 'farbank', x: 700, y: 240 });
    expect(body).toMatchObject({ roomId: 'farbank', x: 700, y: 240, washed: false, place: 'on the far bank, before the boom' });
  });

  it('washes a body holding something off ledge A before an outcome: a later salvage would sink the road', () => {
    const s = createInitialState();
    addItem(s, 'pry-bar');
    addItem(s, 'tooth');
    const at = { x: 150, y: 300 };
    expect(reachableWithNothing(s, 'farbank', at)).toBe(true);
    expect(reachableWithNothing(s, 'farbank', at, true)).toBe(false);
    expect(placeBody(s, 'farbank', at, true).roomId).toBe('gallery');
    expect(placeBody(s, 'farbank', at, false)).toMatchObject({ roomId: 'farbank', washed: false });
  });

  it('keeps several deaths in one place apart, each its own body and name', () => {
    const s = createInitialState();
    addItem(s, 'pry-bar');
    for (let i = 0; i < 6; i += 1) {
      placeExplorer(s, 'gallery', { id: 'here', x: 556, y: 274, facing: 'up' });
      commitDeath(s, { roomId: 'gallery', x: 556, y: 274 });
    }
    expect(s.bodies).toHaveLength(6);
    expect(new Set(s.bodies.map((b) => b.id)).size).toBe(6);
    expect(new Set(s.bodies.map((b) => b.name)).size).toBe(6);
    for (const [i, a] of s.bodies.entries()) {
      expect(clearOfSolids(s, 'gallery', a)).toBe(true);
      for (const b of s.bodies.slice(i + 1)) expect(distance(a, b)).toBeGreaterThanOrEqual(BODY.spacing - 0.5);
    }
    expect(bodyNear(s, 'gallery', { x: 556, y: 274 })).not.toBeNull();
    expect(s.explorer.name).toBe(explorerFor(7).name);
  });

  it('gives a body back once: looting twice, or after a reload, gives nothing', () => {
    const s = salvageOnFarBank(700, 240);
    const body = commitDeath(s, { roomId: 'farbank', x: 700, y: 240 });
    dismissDeathCard(s);
    const first = lootBody(s, body.id);
    expect(first?.map((i) => i.defId).sort()).toEqual(['spool', 'tooth']);
    expect(lootBody(s, body.id)).toEqual([]);
    const reloaded = deserialize(serialize(s));
    if (!reloaded.ok) throw new Error(reloaded.reason);
    expect(lootBody(reloaded.state, body.id)).toEqual([]);
    expect(reloaded.state.inventory.filter((i) => i.defId === 'spool')).toHaveLength(1);
    expect(reloaded.state.inventory.filter((i) => i.defId === 'tooth')).toHaveLength(1);
    expect(lootBody(s, 'body-99')).toBeNull();
  });

  it('a reload during the death beat finds the step whole: one spool, on the body, and the card still due', () => {
    const s = salvageOnFarBank(700, 240);
    commitDeath(s, { roomId: 'farbank', x: 700, y: 240 });
    const reloaded = deserialize(serialize(s));
    if (!reloaded.ok) throw new Error(reloaded.reason);
    const all = [...reloaded.state.inventory, ...reloaded.state.bodies.flatMap((b) => b.items)];
    expect(all.filter((i) => i.defId === 'spool')).toHaveLength(1);
    expect(hasFlag(reloaded.state, FAR_FLAGS.deathCardDue)).toBe(true);
    expect(reloaded.state.roomId).toBe('camp');
  });

  it('names them on the card, where they fell, what the body holds, and who comes next', () => {
    expect(deathCardLines({ name: 'Ines', place: 'on the far bank, past the boom', washed: true, items: ['Magnetic spool', 'Worn gear tooth'], successor: 'Oren' })).toEqual([
      'Fell on the far bank, past the boom.',
      "The water carried the body back to the gallery's near bank.",
      'It still holds the magnetic spool and worn gear tooth.',
      'Next down the lift: Oren.',
    ]);
    expect(deathCardLines({ name: 'Ines', place: 'in the gallery', washed: false, items: [], successor: 'Oren' })).toEqual([
      'Fell in the gallery.',
      'Next down the lift: Oren.',
    ]);
  });
});

describe('the keepsake', () => {
  it('is delivered to the bench once, at camp, and named on the end card', () => {
    const s = createInitialState();
    addItem(s, 'tooth');
    placeExplorer(s, 'gallery', { id: 'here', x: 300, y: 300, facing: 'down' });
    expect(deliverKeepsake(s)).toBe(false);
    expect(keepsakeLine(s)).toBeNull();
    placeExplorer(s, 'camp', { id: 'here', x: 300, y: 300, facing: 'down' });
    expect(deliverKeepsake(s)).toBe(true);
    expect(hasItem(s, 'tooth')).toBe(false);
    expect(hasFlag(s, FAR_FLAGS.keepsakeHome)).toBe(true);
    expect(deliverKeepsake(s)).toBe(false);
    expect(keepsakeLine(s)).toBe("The worn gear tooth from the far bank sits on the rigger's bench.");
    // Shown on the bench at camp.
    const prop = getRoom('camp').props.find((p) => p.art === 'item.tooth');
    expect(prop?.shownWhenFlag).toBe(FAR_FLAGS.keepsakeHome);
  });
});

describe('save version 4: who is exploring and who fell', () => {
  it('migrates a step 3 save to its first explorer in ochre with no bodies', () => {
    const v3 = structuredClone(createInitialState()) as unknown as Record<string, unknown>;
    delete v3.generation;
    delete v3.bodies;
    delete (v3.explorer as Record<string, unknown>).cloak;
    const result = deserialize(JSON.stringify({ version: 3, savedAt: '', state: v3 }));
    if (!result.ok) throw new Error(result.reason);
    expect(result.migratedFrom).toBe(3);
    expect(result.state.generation).toBe(1);
    expect(result.state.bodies).toEqual([]);
    expect(result.state.explorer.cloak).toBe('ochre');
    expect(result.state.explorer.name).toBe('Ines');
  });

  it('refuses a save holding the same unique item twice (in hand and on a body)', () => {
    const s = salvageOnFarBank(700, 240);
    commitDeath(s, { roomId: 'farbank', x: 700, y: 240 });
    expect(isWorldState(s)).toBe(true);
    const dup = structuredClone(s);
    dup.inventory.push({ uid: 'item-x', defId: 'spool' });
    expect(isWorldState(dup)).toBe(false);
    const looted = structuredClone(s);
    const b = looted.bodies[0];
    if (b) b.looted = true;
    expect(isWorldState(looted)).toBe(false);
  });
});

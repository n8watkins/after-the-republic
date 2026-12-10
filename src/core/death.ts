import { footBox } from './explorer';
import { distance, pointInRect, rectsOverlap, type Vec } from './geometry';
import { explorerFor } from './identity';
import { getItemDef, type ItemInstance } from './items';
import { getRoom, getSpawn } from './rooms';
import type { Reach, Region, RoomId } from './rooms/types';
import { solidsOnLoad } from './safety';
import { FAR_FLAGS, TENDER_FLAGS, addItem, hasFlag, hasItem, placeExplorer, type Body, type Outcome, type WorldState } from './state';

/**
 * Death and the successor (PRD "Death and the successor"). At zero health the
 * explorer falls; one step, saved at once, leaves a body holding what was
 * theirs alone and starts the next explorer at camp. Nothing essential may
 * sit only on a body nobody can reach, so a body is always placed where a
 * successor carrying nothing can get to it.
 */
export const BODY = {
  /** Bodies in the same place keep this far apart, so each marker reads. */
  spacing: 16,
  /** A successor this close has reached a body (the tender's line). */
  reachRadius: 48,
} as const;

const DEFAULT_PLACE: Readonly<Record<RoomId, string>> = {
  camp: 'at the camp',
  gallery: 'in the gallery',
  farbank: 'beyond the far bank',
};

export function regionAt(roomId: RoomId, pos: Vec): Region | null {
  return getRoom(roomId).regions?.find((r) => pointInRect(pos, r)) ?? null;
}

/** Whether a region with this reach can be walked to (or ridden to) under an outcome. */
export function reachableUnder(outcome: Outcome, reach: Reach): boolean {
  switch (reach) {
    case 'open':
      return true;
    case 'road':
      // The slab: held by the tender's routine (no outcome yet) or by the
      // counterweight (alliance). After the salvage it has sunk.
      return outcome !== 'salvage';
    case 'lift':
      return outcome === 'alliance';
  }
}

/** The outcomes this save can still end up in. */
export function outcomesAhead(state: Readonly<WorldState>): Outcome[] {
  if (state.outcome !== 'none') return [state.outcome];
  return hasFlag(state, TENDER_FLAGS.defeated) ? ['salvage'] : ['none', 'salvage', 'alliance'];
}

/**
 * Whether a successor carrying nothing can reach this spot now, and, with
 * `forever`, under every outcome still to come (a body holding the spool must
 * not be stranded by a later salvage sinking the slab).
 */
export function reachableWithNothing(state: Readonly<WorldState>, roomId: RoomId, pos: Vec, forever = false): boolean {
  const region = regionAt(roomId, pos);
  if (!region) return true;
  const outcomes = forever ? outcomesAhead(state) : [state.outcome];
  return outcomes.every((o) => reachableUnder(o, region.reach));
}

/**
 * Where a body comes to rest. Where they fell, if a successor carrying nothing
 * can get there (for every outcome still to come, if it holds anything);
 * otherwise the water carries it to the nearest bank someone can reach. Either
 * way it lies on open floor, clear of the bodies already there.
 */
export function placeBody(
  state: Readonly<WorldState>,
  roomId: RoomId,
  at: Vec,
  holdsSomething: boolean,
): { roomId: RoomId; x: number; y: number; washed: boolean } {
  const ok = (room: RoomId, p: Vec) => reachableWithNothing(state, room, p, holdsSomething);
  let room = roomId;
  let target = { x: at.x, y: at.y };
  let washed = false;
  if (!ok(roomId, at)) {
    const region = regionAt(roomId, at);
    if (region) {
      room = region.washTo.room;
      target = { x: region.washTo.x, y: region.washTo.y ?? at.y };
      washed = true;
    }
  }
  const spot = freeSpot(state, room, target, (p) => ok(room, p));
  return { roomId: room, ...spot, washed };
}

/** The open floor spot nearest `target`, on a grid of BODY.spacing, clear of solids and other bodies. */
function freeSpot(state: Readonly<WorldState>, roomId: RoomId, target: Vec, allowed: (p: Vec) => boolean): Vec {
  const room = getRoom(roomId);
  const solids = solidsOnLoad(state, roomId);
  const others = state.bodies.filter((b) => b.roomId === roomId);
  const step = BODY.spacing;
  const candidates: Vec[] = [];
  for (let gy = -8; gy <= 8; gy += 1) {
    for (let gx = -8; gx <= 8; gx += 1) candidates.push({ x: target.x + gx * step, y: target.y + gy * step });
  }
  candidates.sort((a, b) => distance(a, target) - distance(b, target));
  for (const p of candidates) {
    if (p.x < 8 || p.y < 8 || p.x > room.width - 8 || p.y > room.height - 2) continue;
    if (solids.some((s) => rectsOverlap(footBox(p.x, p.y), s))) continue;
    if (others.some((b) => distance(b, p) < step - 0.5)) continue;
    if (!allowed(p)) continue;
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }
  return { x: Math.round(target.x), y: Math.round(target.y) };
}

/** What a body keeps: everything the explorer carried that is theirs alone, not the weapon. */
function keptByBody(item: ItemInstance): boolean {
  return getItemDef(item.defId)?.kind !== 'weapon';
}

/**
 * The explorer falls, as one step: a body where `at` says (their last safe
 * floor position), holding the spool and keepsake if they carried them; the
 * next explorer at camp with a new name, a different cloak, full health and
 * the pry bar; the death card due. Discoveries, the outcome, the bridge and
 * the overlook stay as they are. Returns the body.
 */
export function commitDeath(state: WorldState, at: { roomId: RoomId; x: number; y: number }): Body {
  const items = state.inventory.filter(keptByBody);
  const place = regionAt(at.roomId, at)?.place ?? DEFAULT_PLACE[at.roomId];
  const rest = placeBody(state, at.roomId, at, items.length > 0);
  const body: Body = {
    id: `body-${state.generation}`,
    name: state.explorer.name,
    cloak: state.explorer.cloak,
    roomId: rest.roomId,
    x: rest.x,
    y: rest.y,
    items: items.map((i) => ({ ...i })),
    looted: false,
    place,
    washed: rest.washed,
  };
  state.bodies.push(body);
  state.inventory = state.inventory.filter((i) => !keptByBody(i));

  // The next one down: a new name, a cloak unlike the last, and the bar.
  state.generation += 1;
  const next = explorerFor(state.generation);
  state.explorer.name = next.name;
  state.explorer.cloak = next.cloak;
  state.explorer.health = state.explorer.maxHealth;
  placeExplorer(state, 'camp', getSpawn(getRoom('camp'), 'start'));
  if (!hasItem(state, 'pry-bar')) addItem(state, 'pry-bar');
  state.flags['taken:camp.pry-bar'] = true;
  if (!state.inventory.some((i) => i.uid === state.equipped)) {
    state.equipped = state.inventory.find((i) => getItemDef(i.defId)?.kind === 'weapon')?.uid ?? null;
  }
  state.flags[FAR_FLAGS.deathCardDue] = true;
  return body;
}

/**
 * Search a body: its items go back into the inventory, once. Searching it
 * again (or after a reload) gives nothing. Returns what was taken, or null if
 * there is no such body.
 */
export function lootBody(state: WorldState, bodyId: string): ItemInstance[] | null {
  const body = state.bodies.find((b) => b.id === bodyId);
  if (!body) return null;
  if (body.looted) return [];
  const taken: ItemInstance[] = [];
  for (const item of body.items) {
    const def = getItemDef(item.defId);
    // A unique item can only be held once (it cannot be, but never duplicate).
    if (def?.unique && hasItem(state, item.defId)) continue;
    state.inventory.push({ ...item });
    taken.push(item);
  }
  body.items = [];
  body.looted = true;
  return taken;
}

/** The death card has been read. */
export function dismissDeathCard(state: WorldState): boolean {
  if (!hasFlag(state, FAR_FLAGS.deathCardDue)) return false;
  state.flags[FAR_FLAGS.deathCardDue] = false;
  return true;
}

/** The body that fell last (the one the death card is about). */
export function lastBody(state: Readonly<WorldState>): Body | null {
  return state.bodies[state.bodies.length - 1] ?? null;
}

/** A body within reach of a point in a room, nearest first. */
export function bodyNear(state: Readonly<WorldState>, roomId: RoomId, pos: Vec, radius: number = BODY.reachRadius): Body | null {
  let best: Body | null = null;
  let bestD = radius;
  for (const b of state.bodies) {
    if (b.roomId !== roomId) continue;
    const d = distance(b, pos);
    if (d <= bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

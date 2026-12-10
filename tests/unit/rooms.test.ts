import { describe, expect, it } from 'vitest';
import { ART_IDS } from '../../src/core/artIds';
import { footBox } from '../../src/core/explorer';
import { pointInRect, rectsOverlap, type Rect } from '../../src/core/geometry';
import { getItemDef } from '../../src/core/items';
import { ROOMS, getSpawn } from '../../src/core/rooms';
import { TENDER } from '../../src/core/tender';

const rooms = Object.values(ROOMS);

function covered(area: Rect, solids: Rect[]): boolean {
  for (let x = area.x + 1; x < area.x + area.w; x += 4) {
    for (let y = area.y + 1; y < area.y + area.h; y += 4) {
      if (!solids.some((s) => pointInRect({ x, y }, s))) return false;
    }
  }
  return true;
}

describe.each(rooms)('room $id', (room) => {
  it('has unique ids', () => {
    for (const list of [room.spawns, room.colliders, room.areas, room.zones, room.props, room.interactables]) {
      const ids = list.map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('only uses known art and items', () => {
    expect(ART_IDS).toContain(room.backdrop);
    for (const p of room.props) expect(ART_IDS).toContain(p.art);
    for (const i of room.interactables) if (i.kind === 'pickup') expect(getItemDef(i.itemId)).toBeDefined();
  });

  it('places spawns on open floor inside the room', () => {
    for (const s of room.spawns) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(room.width);
      for (const c of room.colliders) expect(rectsOverlap(footBox(s.x, s.y), c), `${s.id} in ${c.id}`).toBe(false);
    }
  });

  it('blocks every water area except decks over it', () => {
    const water: Rect[] = [...room.colliders.filter((c) => c.kind === 'water'), ...room.areas.filter((a) => a.kind === 'deck')];
    for (const a of room.areas.filter((a) => a.kind === 'water' || a.kind === 'river')) {
      expect(covered(a, water), a.id).toBe(true);
    }
  });

  it('keeps interactables reachable: their center is not inside a solid', () => {
    for (const i of room.interactables) {
      for (const c of room.colliders) expect(pointInRect({ x: i.x, y: i.y }, c), `${i.id} in ${c.id}`).toBe(false);
    }
  });

  it('stops offering a pickup once it is taken, and draws it only while offered', () => {
    for (const i of room.interactables) {
      if (i.kind !== 'pickup') continue;
      expect(i.hiddenWhenFlag, i.id).toBe(i.takenFlag);
      for (const c of [...room.colliders, TENDER.collider]) expect(pointInRect({ x: i.x, y: i.y }, c), `${i.id} in ${c}`).toBe(false);
    }
  });

  it('links lifts to spawns that exist', () => {
    for (const i of room.interactables) {
      if (i.kind !== 'lift') continue;
      expect(() => getSpawn(ROOMS[i.to.room], i.to.spawn)).not.toThrow();
      // Arriving must not land inside the return lift's reach, or E would bounce back.
      const spawn = getSpawn(ROOMS[i.to.room], i.to.spawn);
      for (const back of ROOMS[i.to.room].interactables) {
        if (back.kind === 'lift') expect(Math.hypot(spawn.x - back.x, spawn.y - back.y)).toBeGreaterThan(back.radius);
      }
    }
  });
});

describe('gallery layout', () => {
  const gallery = ROOMS.gallery;
  const area = (id: string) => gallery.areas.find((a) => a.id === id);

  it('has the shape later steps need', () => {
    for (const id of ['near-bank', 'channel', 'far-bank', 'alcove', 'tender-bay', 'slab-lane', 'lift-pad']) {
      expect(area(id), id).toBeDefined();
    }
    expect(gallery.colliders.find((c) => c.id === 'pier')?.kind).toBe('cover');
  });

  it('leaves room for the 78x58 tender in its bay', () => {
    const bay = area('tender-bay');
    expect(bay && bay.w >= 78 + 32 && bay.h >= 58 + 32).toBe(true);
    for (const c of gallery.colliders) if (bay) expect(rectsOverlap(bay, c), c.id).toBe(false);
  });

  it('puts the far bank across the water', () => {
    const channel = area('channel');
    const far = area('far-bank');
    expect(channel && far && far.x >= channel.x + channel.w).toBe(true);
  });
});

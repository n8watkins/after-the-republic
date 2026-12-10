import { describe, expect, it } from 'vitest';
import { CARRY, createCompanion, nearestStation, readyAt, seatOf, startRide, stepCompanion, stepRide } from '../../src/core/carry';
import { regionAt } from '../../src/core/death';
import { createExplorerSim, footBox } from '../../src/core/explorer';
import { rectsOverlap } from '../../src/core/geometry';
import { getRoom } from '../../src/core/rooms';
import type { CarryInteractable } from '../../src/core/rooms/types';
import { SPOOL, planCast } from '../../src/core/spool';
import { spoolBlockers } from '../../src/core/crossing';
import { SWEEP, boomAt, boomCrosses, clearFor } from '../../src/core/sweep';
import { getSpawn } from '../../src/core/rooms';

const room = getRoom('farbank');
const blockers = spoolBlockers(
  room.colliders,
  room.anchors.map((a) => a.id),
);
const ledgeOf = (x: number) => regionAt('farbank', { x, y: 250 })?.id ?? null;

describe('the far bank as data', () => {
  it('runs from the gallery doorway over three gaps to a ledge at the lip', () => {
    const spawn = getSpawn(room, 'from-gallery');
    expect(ledgeOf(spawn.x)).toBe('ledge-a');
    const gaps = room.colliders.filter((c) => c.id.startsWith('gap-'));
    expect(gaps.map((g) => g.kind)).toEqual(['water', 'drop', 'water']);
    expect(room.zones.find((z) => z.id === 'farbank.door')?.to).toEqual({ room: 'gallery', spawn: 'from-far-door' });
    expect(getRoom('gallery').zones.find((z) => z.id === 'gallery.far-door')?.to).toEqual({ room: 'farbank', spawn: 'from-gallery' });
    expect(ledgeOf(1010)).toBe('ledge-d');
  });

  it('lets the spool cross each gap both ways, but never skip a ledge', () => {
    // From each ledge edge to the anchor on the next ledge.
    const shots: [number, number, string][] = [
      [244, 200, 'b-west'],
      [500, 222, 'c-west'],
      [756, 262, 'd-west'],
      [900, 304, 'c-east'],
      [624, 330, 'b-east'],
      [368, 330, 'a-east'],
    ];
    for (const [x, y, id] of shots) {
      const anchor = room.anchors.find((a) => a.id === id);
      if (!anchor) throw new Error(id);
      const plan = planCast({ x, y }, { x: anchor.x, y: anchor.y }, room.anchors, blockers);
      expect(plan.anchorId, `${x},${y} -> ${id}`).toBe(id);
    }
    // No anchor two ledges away is in range from anywhere on a ledge.
    for (const a of room.anchors) {
      for (const b of room.anchors) {
        const la = ledgeOf(a.x);
        const lb = ledgeOf(b.x);
        if (!la || !lb) continue;
        const ia = 'abcd'.indexOf(la.slice(-1));
        const ib = 'abcd'.indexOf(lb.slice(-1));
        if (Math.abs(ia - ib) < 2) continue;
        const ledge = room.regions?.find((r) => r.id === la);
        if (!ledge) continue;
        const nearestX = b.x > a.x ? ledge.x + ledge.w : ledge.x;
        expect(Math.abs(b.x - nearestX)).toBeGreaterThan(SPOOL.range);
      }
    }
  });

  it('offers the tender lifts only to an allied save', () => {
    const lifts = room.interactables.filter((i): i is CarryInteractable => i.kind === 'carry');
    expect(lifts).toHaveLength(6);
    for (const l of lifts) expect(l.shownWhenFlag).toBe('outcome:alliance');
  });
});

describe('the turning boom', () => {
  const east = { from: { x: 756, y: 262 }, to: { x: 936, y: 262 } };

  it('never reaches a ledge, so waiting on one is always safe', () => {
    for (let t = 0; t < SWEEP.periodMs; t += 20) {
      const [, tip] = boomAt(SWEEP, t);
      expect(tip.x).toBeGreaterThan(768);
      expect(tip.x).toBeLessThan(880);
    }
  });

  it('crosses every line over the third gap once a turn, and leaves it clear the rest', () => {
    let blocked = 0;
    for (let t = 0; t < SWEEP.periodMs; t += 20) if (boomCrosses(SWEEP, t, east.from, east.to)) blocked += 20;
    expect(blocked).toBeGreaterThan(SWEEP.periodMs * 0.2);
    expect(blocked).toBeLessThan(SWEEP.periodMs * 0.5);
    // There is always a window long enough to cross (flight, taut and reel take about 1.3 s).
    let best = 0;
    for (let t = 0; t < SWEEP.periodMs; t += 50) best = Math.max(best, clearFor(SWEEP, t, east.from, east.to));
    expect(best).toBeGreaterThan(2000);
  });

  it('cannot be gone round: the piers stop any line that misses its circle', () => {
    const anchor = room.anchors.find((a) => a.id === 'd-west');
    if (!anchor) throw new Error('d-west');
    // From the far north and far south corners of ledge C.
    for (const from of [
      { x: 762, y: 102 },
      { x: 762, y: 412 },
    ]) {
      expect(planCast(from, anchor, room.anchors, blockers).anchorId).toBeNull();
    }
    // Every line that does latch passes through the boom's turn at some time.
    for (let y = 104; y <= 410; y += 6) {
      const from = { x: 762, y };
      if (planCast(from, anchor, room.anchors, blockers).anchorId !== 'd-west') continue;
      expect(clearFor(SWEEP, 0, from, anchor), `from y ${y}`).toBeLessThan(SWEEP.periodMs);
    }
  });
});

describe('the alliance carry', () => {
  const ex = createExplorerSim(216, 166, 'up');
  const lift = room.interactables.find((i): i is CarryInteractable => i.id === 'farbank.carry.a-east');
  if (!lift) throw new Error('lift missing');

  it('meets the explorer at the station on their ledge, and walks to the nearest one', () => {
    const c = createCompanion(room, ex);
    expect(c.at).toEqual(lift.station);
    expect(nearestStation(room, { x: 470, y: 200 })?.id).toBe('farbank.carry.b-east');
    const onB = { ...c, at: { x: 392, y: 140 } };
    for (let i = 0; i < 200; i += 1) stepCompanion(onB, room, { x: 470, y: 200 }, 16);
    expect(onB.at).toEqual({ x: 472, y: 140 });
  });

  it('carries the explorer over a gap on its own line and sets them down on open floor', () => {
    const c = createCompanion(room, ex);
    expect(readyAt(c, lift)).toBe(true);
    expect(startRide(c, room, lift, ex)).toBe(true);
    const events: string[] = [];
    for (let i = 0; i < 400 && c.ride; i += 1) {
      for (const e of stepRide(c, ex, 16, room.colliders)) events.push(e.type === 'spool' ? `spool:${e.event.type}` : e.type);
    }
    expect(c.ride).toBeNull();
    expect(c.carries).toBe(1);
    expect(events[0]).toBe('spool:launch');
    expect(events).toContain('boarded');
    expect(events).toContain('spool:latched');
    expect(events).toContain('spool:arrived');
    expect(events.at(-1)).toBe('set-down');
    expect(ledgeOf(ex.x)).toBe('ledge-b');
    expect(ex).toMatchObject(seatOf(c.at));
    expect(room.colliders.some((s) => rectsOverlap(footBox(ex.x, ex.y), s))).toBe(false);
    expect(CARRY.seat).toBeGreaterThan(0);
  });
});

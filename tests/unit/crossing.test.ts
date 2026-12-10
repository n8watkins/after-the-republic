import { describe, expect, it } from 'vitest';
import { nearestBank, spoolBlockers, walkSolids, waterUnder } from '../../src/core/crossing';
import { createExplorerSim, footBox, stepExplorer, type ExplorerInput } from '../../src/core/explorer';
import { pointInRect, rectsOverlap, type Rect, type Vec } from '../../src/core/geometry';
import { createGrapple, fireGrapple, grappleLocks, landingFor, stepGrapple, type GrappleEvent } from '../../src/core/grapple';
import { getRoom } from '../../src/core/rooms';
import { SPOOL, planCast } from '../../src/core/spool';
import { TENDER } from '../../src/core/tender';

const FRAME = 1000 / 60;
const gallery = getRoom('gallery');
const area = (id: string) => {
  const a = gallery.areas.find((x) => x.id === id);
  if (!a) throw new Error(id);
  return a;
};
const channel = area('channel');
const nearBank = area('near-bank');
const farBank = area('far-bank');
const lane = area('slab-lane');
const anchorIds = gallery.anchors.map((a) => a.id);
const blockers = spoolBlockers(gallery.colliders, anchorIds, [TENDER.collider]);
const solids = walkSolids(gallery.colliders, null, [TENDER.collider]);
const idle: ExplorerInput = { moveX: 0, moveY: 0, aim: { x: 0, y: 0 }, dodge: false, attack: false, canAttack: true };

function dry(p: Vec): boolean {
  return !solids.some((s) => rectsOverlap(footBox(p.x, p.y), s));
}

describe('the slab as a crossing', () => {
  it('cuts the held slab out of the water, and only then', () => {
    const open = walkSolids(gallery.colliders, lane);
    const at = { x: 690, y: 236 };
    expect(open.some((s) => rectsOverlap(footBox(at.x, at.y), s))).toBe(false);
    expect(walkSolids(gallery.colliders, null).some((s) => rectsOverlap(footBox(at.x, at.y), s))).toBe(true);
  });

  it('lets the explorer walk across a held slab, bank to bank', () => {
    const open = walkSolids(gallery.colliders, lane, [TENDER.collider]);
    const sim = createExplorerSim(620, 232, 'right');
    for (let t = 0; t < 2000; t += FRAME) stepExplorer(sim, { ...idle, moveX: 1 }, FRAME, open);
    expect(pointInRect(sim, farBank)).toBe(true);
  });

  it('moves someone left over water to the nearest bank, never into it', () => {
    expect(nearestBank({ x: 650, y: 230 }, channel)).toEqual({ x: 633, y: 230 });
    expect(nearestBank({ x: 720, y: 230 }, channel)).toEqual({ x: 743, y: 230 });
    for (const x of [641, 688, 735]) {
      const p = nearestBank({ x, y: 230 }, channel);
      expect(waterUnder(p, gallery.colliders)).toBeNull();
      expect(dry(p)).toBe(true);
    }
  });

  it('has a tender that stands clear of the slab lane and the water', () => {
    expect(rectsOverlap(TENDER.collider, channel)).toBe(false);
    expect(rectsOverlap(TENDER.collider, area('tender-bay'))).toBe(true);
  });
});

describe('the spool in the explorer’s hands', () => {
  function cross(from: Vec, aim: Vec): { sim: ReturnType<typeof createExplorerSim>; events: GrappleEvent[] } {
    const sim = createExplorerSim(from.x, from.y, 'right');
    const g = createGrapple(from);
    const events: GrappleEvent[] = [...fireGrapple(g, sim, { x: aim.x, y: aim.y - SPOOL.carryHeight }, gallery.anchors, blockers)];
    for (let t = 0; t < 4000; t += FRAME) {
      if (grappleLocks(g)) expect(g.spool.phase).not.toBe('stowed');
      events.push(...stepGrapple(g, sim, FRAME, gallery.anchors, solids));
    }
    expect(g.spool.phase).toBe('stowed');
    return { sim, events };
  }

  it('latches a far anchor and reels the explorer over the water to the far bank', () => {
    const { sim, events } = cross({ x: 630, y: 236 }, { x: 784, y: 236 });
    expect(events.map((e) => e.type)).toEqual(['launch', 'latched', 'taut', 'reel-start', 'arrived', 'stowed']);
    expect(pointInRect(sim, farBank)).toBe(true);
    expect(dry(sim)).toBe(true);
  });

  it('crosses back the other way', () => {
    const { sim } = cross({ x: 760, y: 236 }, { x: 604, y: 140 });
    expect(pointInRect(sim, nearBank)).toBe(true);
    expect(dry(sim)).toBe(true);
  });

  it('retracts on a miss and leaves the explorer where they stood', () => {
    const { sim, events } = cross({ x: 630, y: 300 }, { x: 400, y: 300 });
    expect(events.map((e) => e.type)).toEqual(['launch', 'missed', 'stowed']);
    expect({ x: sim.x, y: sim.y }).toEqual({ x: 630, y: 300 });
  });

  it('stops at the tender wreck: it is in the way', () => {
    const { events } = cross({ x: 470, y: 248 }, { x: 604, y: 248 });
    expect(events.map((e) => e.type)).toContain('blocked');
  });

  it('never strands the explorer: from anywhere along either edge of the water, an anchor across is in reach', () => {
    const sides = [
      { edge: channel.x - 7, across: farBank },
      { edge: channel.x + channel.w + 7, across: nearBank },
    ];
    for (const side of sides) {
      for (let y = channel.y + 14; y <= channel.y + channel.h - 6; y += 8) {
        const start = { x: side.edge, y };
        if (!dry(start)) continue;
        const ways = gallery.anchors.filter((a) => {
          if (!pointInRect(a, side.across)) return false;
          if (planCast(start, a, gallery.anchors, blockers).anchorId !== a.id) return false;
          const landing = landingFor(start, a, solids);
          return pointInRect(landing, side.across) && dry(landing);
        });
        expect(ways.length, `stranded at ${JSON.stringify(start)}`).toBeGreaterThan(0);
      }
    }
  });

  it('puts every anchor on dry floor with its own post', () => {
    for (const a of gallery.anchors) {
      expect(gallery.props.find((p) => p.id === a.id)?.art).toBe('prop.anchor');
      expect(waterUnder(a, gallery.colliders)).toBeNull();
      expect(gallery.colliders.find((c) => c.id === a.id)).toBeDefined();
    }
  });

  it('keeps the explorer still while the spool flies and reels', () => {
    const sim = createExplorerSim(630, 236, 'right');
    const g = createGrapple(sim);
    fireGrapple(g, sim, { x: 784, y: 220 }, gallery.anchors, blockers);
    expect(grappleLocks(g)).toBe(true);
    stepExplorer(sim, { ...idle, moveX: -1, locked: grappleLocks(g) }, FRAME, solids);
    expect(sim.x).toBe(630);
  });
});

describe('aim assist', () => {
  it('pulls a shot that passes near an anchor onto it', () => {
    const plan = planCast({ x: 630, y: 236 }, { x: 800, y: 250 }, gallery.anchors, blockers);
    expect(plan.anchorId).toBe('far-anchor-1');
  });

  it('does not latch through the pier', () => {
    const behind: Rect = gallery.colliders.find((c) => c.id === 'pier') as Rect;
    const from = { x: behind.x - 20, y: behind.y + behind.h / 2 };
    const plan = planCast(from, { x: from.x + 200, y: from.y }, [{ id: 'x', x: from.x + 120, y: from.y }], blockers);
    expect(plan.end).toBe('blocked');
  });
});

import { describe, expect, it } from 'vitest';
import {
  SPOOL,
  createSpool,
  fireSpool,
  holdSpool,
  planCast,
  reelSpool,
  releaseSpool,
  slackenSpool,
  spoolHeight,
  stepSpool,
  type SpoolEvent,
  type SpoolSim,
} from '../../src/core/spool';

const FRAME = 1000 / 60;

function run(sim: SpoolSim, ms: number, mount = sim.mount, targets = [] as Parameters<typeof stepSpool>[3]): SpoolEvent[] {
  const events: SpoolEvent[] = [];
  for (let t = 0; t < ms; t += FRAME) events.push(...stepSpool(sim, FRAME, mount, targets).events);
  return events;
}

describe('spool', () => {
  const anchor = { id: 'a', x: 200, y: 0 };

  it('latches onto an anchor on the line, goes taut, then reels', () => {
    const sim = createSpool({ x: 0, y: 0 });
    const plan = planCast({ x: 0, y: 0 }, { x: 300, y: 6 }, [anchor], []);
    expect(plan).toMatchObject({ end: 'anchor', anchorId: 'a', planned: 200 });
    expect(fireSpool(sim, plan)).toEqual([{ type: 'launch', dir: plan.dir, planned: 200, end: 'anchor' }]);
    const flightMs = (200 / SPOOL.speed) * 1000;
    const events = run(sim, flightMs + 40);
    expect(events.map((e) => e.type)).toEqual(['latched', 'taut']);
    expect(sim.tip).toEqual({ x: 200, y: 0 });
    expect(run(sim, SPOOL.tautMs + 20).map((e) => e.type)).toEqual(['reel-start']);
    expect(sim.phase).toBe('reeling');
    const { pull } = stepSpool(sim, 100, sim.mount);
    expect(pull).toBeCloseTo(SPOOL.reelSpeed / 10, 5);
  });

  it('arcs in flight and flies level at carry height otherwise', () => {
    const sim = createSpool({ x: 0, y: 0 });
    expect(spoolHeight(sim)).toBe(SPOOL.carryHeight);
    fireSpool(sim, planCast({ x: 0, y: 0 }, { x: 1, y: 0 }, [], []));
    run(sim, (SPOOL.range / 2 / SPOOL.speed) * 1000);
    expect(spoolHeight(sim)).toBeGreaterThan(SPOOL.carryHeight + SPOOL.arcHeight * 0.9);
  });

  it('misses past its range and winds back to the holder', () => {
    const sim = createSpool({ x: 0, y: 0 });
    const plan = planCast({ x: 0, y: 0 }, { x: 0, y: 500 }, [anchor], []);
    expect(plan.end).toBe('range');
    fireSpool(sim, plan);
    const events = run(sim, 3000);
    expect(events.map((e) => e.type)).toEqual(['missed', 'stowed']);
    expect(sim.phase).toBe('stowed');
  });

  it('stops at cover in the way and does not latch an anchor behind it', () => {
    const wall = { x: 100, y: -20, w: 10, h: 40 };
    const plan = planCast({ x: 0, y: 0 }, anchor, [anchor], [wall]);
    expect(plan).toMatchObject({ end: 'blocked', planned: 100 });
    const sim = createSpool({ x: 0, y: 0 });
    fireSpool(sim, plan);
    expect(run(sim, 400).map((e) => e.type)).toContain('blocked');
  });

  it('does not latch an anchor out of range or behind the holder', () => {
    expect(planCast({ x: 0, y: 0 }, { x: 1, y: 0 }, [{ id: 'far', x: SPOOL.range + 20, y: 0 }], []).end).toBe('range');
    expect(planCast({ x: 0, y: 0 }, { x: 1, y: 0 }, [{ id: 'back', x: -50, y: 0 }], []).end).toBe('range');
  });

  it('strikes a target in its path and winds back', () => {
    const sim = createSpool({ x: 0, y: 0 });
    fireSpool(sim, planCast({ x: 0, y: 0 }, { x: 1, y: 0 }, [], []));
    const events = run(sim, 600, sim.mount, [{ id: 'explorer', x: 120, y: 3, radius: 8 }]);
    const struck = events.find((e) => e.type === 'struck');
    expect(struck).toMatchObject({ type: 'struck', targetId: 'explorer', dir: { x: 1, y: 0 } });
    expect(sim.phase === 'retracting' || sim.phase === 'stowed').toBe(true);
  });

  it('holds, slackens, re-tensions and releases a latched line', () => {
    const sim = createSpool({ x: 0, y: 0 });
    fireSpool(sim, planCast({ x: 0, y: 0 }, anchor, [anchor], []));
    run(sim, 1000);
    holdSpool(sim);
    expect(sim.phase).toBe('holding');
    expect(stepSpool(sim, 100, sim.mount).pull).toBe(0);
    slackenSpool(sim);
    expect(sim.phase).toBe('slack');
    expect(reelSpool(sim)).toEqual([{ type: 'taut' }]);
    expect(sim.phase).toBe('taut');
    releaseSpool(sim, 100);
    expect(sim.phase).toBe('retracting');
    expect(run(sim, 1900).map((e) => e.type)).toEqual([]);
    expect(run(sim, 300).map((e) => e.type)).toEqual(['stowed']);
  });

  it('ignores a second fire while out', () => {
    const sim = createSpool({ x: 0, y: 0 });
    const plan = planCast({ x: 0, y: 0 }, { x: 1, y: 0 }, [], []);
    fireSpool(sim, plan);
    expect(fireSpool(sim, plan)).toEqual([]);
    expect(sim.launches).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import type { SwingArc } from '../../src/core/combat';
import { spoolBlockers } from '../../src/core/crossing';
import { MOVE } from '../../src/core/explorer';
import type { Vec } from '../../src/core/geometry';
import { getRoom } from '../../src/core/rooms';
import { SPOOL } from '../../src/core/spool';
import {
  TENDER,
  calmTender,
  createTender,
  slabRect,
  slabWalkable,
  stepTender,
  tenderSaved,
  tenderSetupFor,
  type TenderEvent,
  type TenderInput,
  type TenderSaved,
  type TenderSim,
} from '../../src/core/tender';

const FRAME = 1000 / 60;
const gallery = getRoom('gallery');
const blockers = spoolBlockers(
  gallery.colliders,
  gallery.anchors.map((a) => a.id),
);
const FAR: Vec = { x: 112, y: 392 };
const WATCHING: Vec = { x: 420, y: 300 };
const BESIDE: Vec = { x: 556, y: 272 };

function fresh(saved: TenderSaved = { health: TENDER.maxHealth, warned: false, defeated: false, allied: false, offered: false }): TenderSim {
  return createTender(tenderSetupFor(gallery), saved);
}

function input(explorer: Vec, extra: Partial<TenderInput> = {}): TenderInput {
  return { explorer, invulnerable: false, swing: null, onSlab: false, blockers, ...extra };
}

function run(t: TenderSim, ms: number, inp: TenderInput | ((t: TenderSim) => TenderInput)): TenderEvent[] {
  const out: TenderEvent[] = [];
  for (let e = 0; e < ms; e += FRAME) out.push(...stepTender(t, typeof inp === 'function' ? inp(t) : inp, FRAME));
  return out;
}

function until(t: TenderSim, cond: (t: TenderSim) => boolean, inp: TenderInput | ((t: TenderSim) => TenderInput), maxMs = 30000): TenderEvent[] {
  const out: TenderEvent[] = [];
  for (let e = 0; e < maxMs && !cond(t); e += FRAME) out.push(...stepTender(t, typeof inp === 'function' ? inp(t) : inp, FRAME));
  if (!cond(t)) throw new Error(`condition not reached; phase ${t.mode}/${t.phase}`);
  return out;
}

/** A swing from just south of the tender, straight up at it. */
function swingFrom(feet: Vec, id: number): { id: number; arc: SwingArc } {
  return { id, arc: { x: feet.x, y: feet.y - 16, angle: -Math.PI / 2, reach: MOVE.attackReach, halfArc: (55 * Math.PI) / 180 } };
}

function hit(t: TenderSim, id: number): TenderEvent[] {
  return stepTender(t, input(BESIDE, { swing: swingFrom(BESIDE, id) }), FRAME);
}

const types = (events: TenderEvent[]) => events.map((e) => (e.type === 'spool' ? `spool:${e.event.type}` : e.type));

function holding(): TenderSim {
  const t = fresh();
  until(t, (s) => s.phase === 'hold', input(WATCHING));
  return t;
}

describe('the tender at work', () => {
  it('starts with the slab adrift and waits until the explorer can watch', () => {
    const t = fresh();
    run(t, 5000, input(FAR));
    expect(t.phase).toBe('adrift');
    expect(t.drift).toBe(TENDER.driftOut);
    expect(slabWalkable(t)).toBe(false);
  });

  it('casts its spool at the far anchor, reels the slab into its lane and holds it as a crossing', () => {
    const t = fresh();
    const events = until(t, (s) => s.phase === 'hold', input(WATCHING));
    expect(types(events)).toEqual(
      expect.arrayContaining(['spool:launch', 'spool:latched', 'spool:taut', 'spool:reel-start', 'slab-held']),
    );
    expect(t.spool.anchorId).toBe('far-anchor-1');
    expect(t.drift).toBe(0);
    expect(slabWalkable(t)).toBe(true);
    expect(slabRect(t)).toEqual(gallery.areas.find((a) => a.id === 'slab-lane') && { x: 640, y: 212, w: 96, h: 36 });
  });

  it('lets the slab slip a little and re-tensions, then later lets go and casts again', () => {
    const t = holding();
    // First cycle: a slip that stays walkable.
    until(t, (s) => s.phase === 'slip', input(WATCHING));
    let maxDrift = 0;
    let alwaysWalkable = true;
    until(
      t,
      (s) => s.phase === 'hold',
      (s) => {
        maxDrift = Math.max(maxDrift, s.drift);
        alwaysWalkable &&= slabWalkable(s);
        return input(WATCHING);
      },
    );
    expect(maxDrift).toBeGreaterThan(TENDER.slipDrift - 1);
    expect(alwaysWalkable).toBe(true);
    // Second cycle: lets go and casts again, so the routine can be seen again.
    const events = until(t, (s) => s.phase === 'aim', input(WATCHING));
    expect(types(events)).toContain('slab-released');
    expect(t.drift).toBe(TENDER.driftOut);
    until(t, (s) => s.phase === 'hold', input(WATCHING));
    expect(t.spool.launches).toBe(2);
  });

  it('never lets go while someone stands on the slab', () => {
    const t = holding();
    until(t, (s) => s.phase === 'slip', input(WATCHING));
    until(t, (s) => s.phase === 'hold', input(WATCHING));
    const events = run(t, TENDER.holdMs + 2000, input({ x: 690, y: 232 }, { onSlab: true }));
    expect(types(events)).not.toContain('slab-released');
    expect(t.phase === 'slip' || t.phase === 'cast' || t.phase === 'hold').toBe(true);
  });

  it('greets the explorer once, on coming close', () => {
    const t = fresh();
    expect(types(run(t, 100, input(WATCHING)))).not.toContain('greet');
    expect(types(run(t, 100, input(BESIDE)))).toContain('greet');
    expect(types(run(t, 100, input(WATCHING)).concat(run(t, 100, input(BESIDE))))).not.toContain('greet');
  });
});

describe('warning, then hostility', () => {
  it('warns on the first hit and keeps holding the road', () => {
    const t = holding();
    const events = hit(t, 1);
    expect(types(events)).toEqual(['hit', 'threat']);
    expect(t.mode).toBe('working');
    expect(t.warned).toBe(true);
    expect(t.warnMs).toBeGreaterThan(0);
    expect(slabWalkable(t)).toBe(true);
    // The same swing never lands twice.
    expect(types(hit(t, 1))).toEqual([]);
  });

  it('turns hostile on a second hit and lets the slab go', () => {
    const t = holding();
    hit(t, 1);
    run(t, 1500, input(BESIDE));
    const events = hit(t, 2);
    expect(types(events)).toEqual(['hit', 'hostile', 'slab-released']);
    expect(t.mode).toBe('hostile');
    expect(slabWalkable(t)).toBe(false);
  });

  it('remembers the warning: after it lapses, the next hit is hostile', () => {
    const t = holding();
    hit(t, 1);
    run(t, TENDER.warnMs + 500, input(WATCHING));
    expect(t.warnMs).toBe(0);
    expect(t.mode).toBe('working');
    expect(types(hit(t, 2))).toContain('hostile');
  });

  it('persists the warning and damage through a reload', () => {
    const t = holding();
    hit(t, 1);
    const saved = tenderSaved(t);
    expect(saved).toEqual({ health: TENDER.maxHealth - 1, warned: true, defeated: false, allied: false, offered: false });
    const again = createTender(tenderSetupFor(gallery), saved);
    expect(again.health).toBe(TENDER.maxHealth - 1);
    until(again, (s) => s.phase === 'hold', input(WATCHING));
    expect(types(hit(again, 1))).toContain('hostile');
  });
});

function hostile(): TenderSim {
  const t = fresh({ health: TENDER.maxHealth, warned: true, defeated: false, allied: false, offered: false });
  until(t, (s) => s.phase === 'hold', input(WATCHING));
  hit(t, 1);
  return t;
}

describe('the fight', () => {
  it('braces, marks a straight lane toward the explorer, launches, then rewinds', () => {
    const t = hostile();
    const at: Vec = { x: 470, y: 260 };
    const seen: string[] = [];
    let lane: TenderSim['lane'] = null;
    until(
      t,
      (s) => {
        if (seen.at(-1) !== s.phase) seen.push(s.phase);
        if (s.phase === 'mark') lane = s.lane;
        return seen.includes('rewind') && s.phase === 'brace';
      },
      input(at),
    );
    expect(seen).toEqual(['ready', 'brace', 'mark', 'launch', 'rewind', 'brace']);
    expect(lane).not.toBeNull();
    const l = lane as unknown as NonNullable<TenderSim['lane']>;
    // Aimed at where the explorer stood when the lane was marked.
    const toward = Math.atan2(at.y - l.from.y, at.x - l.from.x);
    expect(Math.atan2(l.dir.y, l.dir.x)).toBeCloseTo(toward, 1);
  });

  it('gives a readable telegraph and a long rewind window', () => {
    expect(TENDER.braceMs + TENDER.markMs).toBeGreaterThanOrEqual(1200);
    // The rewind back from a full-range throw, plus the pause.
    expect((SPOOL.range / TENDER.rewindSpeed) * 1000 + TENDER.rewindPauseMs).toBeGreaterThan(1500);
  });

  it('strikes an explorer standing in the lane', () => {
    const t = hostile();
    const at: Vec = { x: 470, y: 260 };
    const events = until(t, (s) => s.phase === 'rewind', input(at));
    const struck = events.find((e) => e.type === 'spool' && e.event.type === 'struck');
    expect(struck).toBeDefined();
  });

  it('misses an explorer who dodges across the lane, and one who is invulnerable', () => {
    const t = hostile();
    until(t, (s) => s.phase === 'mark', input({ x: 470, y: 260 }));
    // Sidestep out of the lane before the launch.
    const events = until(t, (s) => s.phase === 'rewind', input({ x: 470, y: 320 }));
    expect(events.some((e) => e.type === 'spool' && e.event.type === 'struck')).toBe(false);

    until(t, (s) => s.phase === 'mark', input({ x: 470, y: 260 }));
    const rolled = until(t, (s) => s.phase === 'rewind', input({ x: 470, y: 260 }, { invulnerable: true }));
    expect(rolled.some((e) => e.type === 'spool' && e.event.type === 'struck')).toBe(false);
  });

  it('cannot shoot through the pier: it is cover', () => {
    const t = hostile();
    const behindPier: Vec = { x: 420, y: 372 };
    until(t, (s) => s.phase === 'mark', input(behindPier));
    expect(t.lane?.blocked).toBe(true);
    const events = until(t, (s) => s.phase === 'rewind', input(behindPier));
    expect(types(events)).toContain('spool:blocked');
    expect(types(events)).not.toContain('spool:struck');
  });

  it('takes hits in any phase', () => {
    const t = hostile();
    until(t, (s) => s.phase === 'mark', input(BESIDE));
    expect(types(hit(t, 2))).toEqual(['hit']);
    until(t, (s) => s.phase === 'rewind', input(BESIDE));
    expect(types(hit(t, 3))).toEqual(['hit']);
    expect(t.health).toBe(TENDER.maxHealth - 3);
  });

  it('reholsters after losing contact and goes back to holding the road', () => {
    const t = hostile();
    const events = until(t, (s) => s.mode === 'working', input(FAR), TENDER.calmMs + 6000);
    expect(types(events)).toContain('calm');
    until(t, (s) => s.phase === 'hold', input(WATCHING));
    expect(slabWalkable(t)).toBe(true);
    expect(t.health).toBe(TENDER.maxHealth - 1);
  });

  it('calms at once when told to (the explorer left or went down)', () => {
    const t = hostile();
    expect(types(calmTender(t))).toEqual(['calm']);
    expect(t.mode).toBe('working');
    expect(calmTender(t)).toEqual([]);
  });
});

describe('defeat', () => {
  it('goes down at zero health, drops its line and lets the slab sag for good', () => {
    const t = hostile();
    let id = 10;
    const events: TenderEvent[] = [];
    while (t.mode !== 'defeated') events.push(...hit(t, (id += 1)));
    expect(types(events)).toContain('defeated');
    expect(t.spool.phase).toBe('stowed');
    run(t, 3000, input(BESIDE));
    expect(t.drift).toBe(TENDER.sunkDrift);
    expect(slabWalkable(t)).toBe(false);
    expect(tenderSaved(t)).toEqual({ health: 0, warned: true, defeated: true, allied: false, offered: false });
    // A wreck never acts again.
    expect(run(t, 5000, input(BESIDE, { swing: swingFrom(BESIDE, 99) }))).toEqual([]);
  });

  it('can be defeated from working (warned, one hit left) and loads as a wreck', () => {
    const t = fresh({ health: 1, warned: true, defeated: false, allied: false, offered: false });
    until(t, (s) => s.phase === 'hold', input(WATCHING));
    expect(types(hit(t, 1))).toEqual(['hit', 'defeated', 'slab-released']);
    const wreck = fresh({ health: 0, warned: true, defeated: true, allied: false, offered: false });
    expect(wreck.mode).toBe('defeated');
    expect(wreck.drift).toBe(TENDER.sunkDrift);
    expect(slabWalkable(wreck)).toBe(false);
  });
});

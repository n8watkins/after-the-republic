import { describe, expect, it } from 'vitest';
import type { SwingArc } from '../../src/core/combat';
import { spoolBlockers } from '../../src/core/crossing';
import type { Vec } from '../../src/core/geometry';
import { getRoom } from '../../src/core/rooms';
import {
  TENDER,
  createTender,
  proposeOffer,
  slabWalkable,
  slackLeft,
  slackOpen,
  stepTender,
  tenderSaved,
  tenderSetupFor,
  warnTender,
  type TenderEvent,
  type TenderInput,
  type TenderSaved,
  type TenderSim,
} from '../../src/core/tender';

/**
 * The peaceful route in the tender's rules: the offer after the proposal,
 * the slack interval (missed, then caught), the handover to the
 * counterweight and the tender on the surface cable.
 */
const FRAME = 1000 / 60;
const gallery = getRoom('gallery');
const blockers = spoolBlockers(
  gallery.colliders,
  gallery.anchors.map((a) => a.id),
);
const PIN: Vec = { x: 334, y: 92 };
const WATCHING: Vec = { x: 420, y: 300 };
const BESIDE: Vec = { x: 556, y: 272 };

const CALM: TenderSaved = { health: TENDER.maxHealth, warned: false, defeated: false, allied: false, offered: false };

function input(explorer: Vec, extra: Partial<TenderInput> = {}): TenderInput {
  const atPin = Math.hypot(explorer.x - PIN.x, explorer.y - PIN.y) <= 22;
  return { explorer, invulnerable: false, swing: null, onSlab: false, blockers, atPin, ...extra };
}

function run(t: TenderSim, ms: number, inp: TenderInput): TenderEvent[] {
  const out: TenderEvent[] = [];
  for (let e = 0; e < ms; e += FRAME) out.push(...stepTender(t, inp, FRAME));
  return out;
}

function until(t: TenderSim, cond: (t: TenderSim) => boolean, inp: TenderInput, maxMs = 30000): TenderEvent[] {
  const out: TenderEvent[] = [];
  for (let e = 0; e < maxMs && !cond(t); e += FRAME) out.push(...stepTender(t, inp, FRAME));
  if (!cond(t)) throw new Error(`condition not reached; ${t.mode}/${t.phase}`);
  return out;
}

const types = (events: TenderEvent[]) => events.map((e) => e.type);

function swingAt(id: number): { id: number; arc: SwingArc } {
  return { id, arc: { x: BESIDE.x, y: BESIDE.y - 16, angle: -Math.PI / 2, reach: 30, halfArc: 1 } };
}

function agreed(): TenderSim {
  const t = createTender(tenderSetupFor(gallery), CALM);
  until(t, (s) => s.phase === 'hold', input(WATCHING));
  expect(proposeOffer(t)).toBe(true);
  return t;
}

describe('the offer', () => {
  it('holds the slab and waits for the explorer at the pin, however long that takes', () => {
    const t = agreed();
    run(t, 100, input(WATCHING));
    expect(t.phase).toBe('offer');
    // The ordinary hold timer no longer lets go of the slab.
    const events = run(t, TENDER.holdMs * 3, input(WATCHING));
    expect(types(events)).not.toContain('slab-released');
    expect(t.phase).toBe('offer');
    expect(slabWalkable(t)).toBe(true);
  });

  it('goes slack once the explorer has stood at the pin for a moment', () => {
    const t = agreed();
    run(t, 100, input(WATCHING));
    run(t, TENDER.offerDelayMs - 200, input(PIN));
    expect(t.phase).toBe('offer');
    // Stepping away resets the wait.
    run(t, 100, input(WATCHING));
    run(t, TENDER.offerDelayMs - 200, input(PIN));
    expect(t.phase).toBe('offer');
    const events = run(t, 300, input(PIN));
    expect(types(events)).toContain('slack-start');
    expect(slackOpen(t)).toBe(true);
    expect(t.spool.phase).toBe('slack');
    expect(slackLeft(t)).toBeGreaterThan(0.8);
    // Still a crossing while slack.
    expect(slabWalkable(t)).toBe(true);
  });

  it('a missed slack interval is not a failure: it re-tensions and offers again', () => {
    const t = agreed();
    until(t, (s) => s.phase === 'slack-offer', input(PIN));
    const missed = run(t, TENDER.slackMs + 50, input(PIN));
    expect(types(missed)).toContain('slack-missed');
    expect(t.mode).toBe('working');
    expect(slackOpen(t)).toBe(false);
    // Reels the slab back, holds, and offers again with the explorer still there.
    const again = until(t, (s) => s.phase === 'slack-offer', input(PIN), 15000);
    expect(types(again)).toContain('slack-start');
    expect(t.slackOffers).toBe(2);
  });

  it('pulling the pin outside the slack interval does nothing', () => {
    const t = agreed();
    run(t, 300, input(PIN, { pullPin: true }));
    expect(t.mode).toBe('working');
    expect(t.phase).toBe('offer');
  });

  it('pulling during the slack frees the counterweight: the slab holds without the tender', () => {
    const t = agreed();
    until(t, (s) => s.phase === 'slack-offer', input(PIN));
    run(t, 400, input(PIN));
    const pulled = stepTender(t, input(PIN, { pullPin: true }), FRAME);
    expect(types(pulled)).toContain('pin-pulled');
    expect(t.mode).toBe('allied');
    expect(t.slabHeld).toBe(true);
    expect(slabWalkable(t)).toBe(true);

    // It lets go of the slab, casts to the surface cable and drives it.
    const after = until(t, (s) => s.phase === 'drive', input(PIN), 15000);
    expect(types(after)).toContain('reconnected');
    expect(t.spool.anchorId).toBe(TENDER.surface.id);
    expect(t.spool.phase).toBe('holding');
    run(t, 2000, input(PIN));
    expect(t.drift).toBe(0);
    expect(slabWalkable(t)).toBe(true);
    expect(tenderSaved(t)).toMatchObject({ allied: true, defeated: false });
  });

  it('never goes slack during a warning', () => {
    const t = agreed();
    expect(types(warnTender(t))).toEqual(['threat']);
    run(t, TENDER.offerDelayMs + 500, input(PIN));
    expect(slackOpen(t)).toBe(false);
    // The warning lapses and the offer stands.
    until(t, (s) => s.phase === 'slack-offer', input(PIN), TENDER.warnMs + 5000);
  });

  it('survives a reload: an agreed offer is still agreed', () => {
    const t = agreed();
    const saved = tenderSaved(t);
    expect(saved.offered).toBe(true);
    const again = createTender(tenderSetupFor(gallery), saved);
    until(again, (s) => s.phase === 'slack-offer', input(PIN), 20000);
  });
});

describe('after the alliance', () => {
  function allied(): TenderSim {
    return createTender(tenderSetupFor(gallery), { ...CALM, allied: true });
  }

  it('loads already on the surface cable, the slab held for good', () => {
    const t = allied();
    expect(t.mode).toBe('allied');
    expect(t.phase).toBe('drive');
    expect(t.spool.anchorId).toBe(TENDER.surface.id);
    expect(slabWalkable(t)).toBe(true);
    run(t, 20000, input(WATCHING));
    expect(t.phase).toBe('drive');
    expect(slabWalkable(t)).toBe(true);
  });

  it('a pry bar hit gets a mild word and no damage, and it never turns hostile', () => {
    const t = allied();
    const events: TenderEvent[] = [];
    for (let id = 1; id <= 8; id += 1) {
      events.push(...stepTender(t, input(BESIDE, { swing: swingAt(id) }), FRAME));
      events.push(...run(t, 200, input(BESIDE)));
    }
    expect(types(events).filter((e) => e === 'nudged')).toHaveLength(8);
    expect(types(events)).not.toContain('hit');
    expect(types(events)).not.toContain('hostile');
    expect(t.mode).toBe('allied');
    expect(t.health).toBe(TENDER.maxHealth);
    expect(warnTender(t)).toEqual([]);
    expect(proposeOffer(t)).toBe(false);
  });

  it('a defeated tender can never be allied', () => {
    const wreck = createTender(tenderSetupFor(gallery), { ...CALM, health: 0, defeated: true, allied: true, offered: true });
    expect(wreck.mode).toBe('defeated');
    expect(proposeOffer(wreck)).toBe(false);
    run(wreck, 5000, input(PIN, { pullPin: true }));
    expect(wreck.mode).toBe('defeated');
  });
});

import { swingHitsRect, type SwingArc } from './combat';
import { distance, type Rect, type Vec } from './geometry';
import type { RoomDef } from './rooms/types';
import {
  SPOOL,
  fireSpool,
  createSpool,
  holdSpool,
  isLatched,
  latchNow,
  planCast,
  reelSpool,
  releaseSpool,
  slackenSpool,
  stepSpool,
  stowNow,
  type Anchor,
  type SpoolEvent,
  type SpoolSim,
} from './spool';

/**
 * The cable tender: a working machine first, an opponent only if attacked.
 * A small state machine driven by time and explicit inputs, with no engine
 * and no randomness, so every phase can be unit-tested.
 *
 * Tuning lives here, in one block. Times in ms, distances in room px.
 */
export const TENDER = {
  /** Feet center in the gallery's bay. */
  home: { x: 556, y: 252 },
  /**
   * Floor footprint the explorer cannot walk through (alive or wrecked). It
   * is wider than the shell by the explorer's half width, so standing beside
   * the tender never puts the explorer's sprite across its legs and horn.
   */
  collider: { x: 514, y: 240, w: 88, h: 14 },
  /** Where a swing can land, in body-center space (feet minus 16 px). */
  hurtbox: { x: 518, y: 198, w: 76, h: 52 },
  /**
   * Spool mount on the visible flank, floor offset from the feet when facing
   * east. Drawn at carry height, it sits in the body's socket.
   */
  mount: { x: 12, y: -5 },
  maxHealth: 6,
  /** The routine starts once the explorer is this close, so the first cast is seen. */
  watchRange: 280,
  greetRange: 120,
  /** The horn follows the explorer inside this range. */
  lookRange: 240,
  /** After the first hit: this long to back off before the warning lapses. */
  warnMs: 5000,
  /** Hostile: farther than this from the tender counts as out of contact. */
  contactRange: 250,
  /** Out of contact this long and the tender reholsters. */
  calmMs: 6000,

  // Working routine.
  startDelayMs: 900,
  aimMs: 700,
  holdMs: 11000,
  slipMs: 900,
  /** How far downstream the loose slab sits. */
  driftOut: 56,
  /** How far it slips between re-tensions; still walkable, the explorer rides it. */
  slipDrift: 8,
  /** The slab moves this fraction of the line reeled in (it is heavy). */
  slabReelFactor: 0.16,
  driftOutMs: 1500,
  /** After defeat the slab settles this far down, half under water, for good. */
  sunkDrift: 26,

  // Fight.
  braceMs: 650,
  markMs: 800,
  /** The rewind is slow on purpose: it is the safe window. */
  rewindSpeed: 150,
  rewindPauseMs: 500,
  /** Explorer body radius for the spool to strike, around feet minus 6 px. */
  strikeRadius: 11,

  // The peaceful route: freeing the counterweight.
  /** Once agreed, how long the explorer stands at the pin before the line goes slack. */
  offerDelayMs: 1100,
  /** The slack interval: the pin can be pulled while it lasts. */
  slackMs: 3400,
  /** How far the slab sags while the line is slack (stays walkable). */
  slackDrift: 6,
  /** After the pin is out: the counterweight settles before the tender lets go. */
  handoverMs: 1400,
  /**
   * The surface cable's end, at the foot of the north wall by the channel:
   * the tender latches onto it once the counterweight holds the road.
   */
  surface: { id: 'surface-line', x: 592, y: 108 },
} as const;

export type TenderMode = 'working' | 'hostile' | 'defeated' | 'allied';

export type TenderPhase =
  // Working: the slab is loose, aiming, line out and reeling, holding, slipping, letting go.
  | 'adrift'
  | 'aim'
  | 'cast'
  | 'hold'
  | 'slip'
  | 'release'
  // Working, once the explorer proposed freeing the counterweight: holding
  // the slab and waiting for them at the pin, then the slack interval.
  | 'offer'
  | 'slack-offer'
  // Allied: the counterweight takes the load, the tender lets go of the slab,
  // casts to the surface cable and drives it.
  | 'handover'
  | 'reconnect'
  | 'drive'
  // Hostile: winding the spool in, then brace, mark the lane, launch, rewind.
  | 'ready'
  | 'brace'
  | 'mark'
  | 'launch'
  | 'rewind'
  // Calming down after the fight, then back to the routine.
  | 'reholster'
  | 'wreck';

export interface TenderSetup {
  home: Vec;
  /** The far anchor the routine latches onto. */
  anchor: Anchor;
  /** Where the slab sits when it is held: the walkable crossing. */
  slabLane: Rect;
}

export interface TenderSaved {
  health: number;
  warned: boolean;
  defeated: boolean;
  /** The counterweight was freed together (outcome alliance). */
  allied: boolean;
  /** The tender agreed to slacken its line for the pin. */
  offered: boolean;
}

export interface Lane {
  from: Vec;
  dir: Vec;
  length: number;
  /** The lane ends at cover (the pier) rather than at full range. */
  blocked: boolean;
}

export interface TenderSim {
  setup: TenderSetup;
  mode: TenderMode;
  phase: TenderPhase;
  phaseMs: number;
  health: number;
  /** The one warning has been given (persists). */
  warned: boolean;
  /** Time left on the active warning. */
  warnMs: number;
  /** 1 faces east (the water), -1 west. */
  facing: 1 | -1;
  /** Where the voice horn points. */
  look: Vec;
  /** Slab offset downstream from its lane, px. */
  drift: number;
  spool: SpoolSim;
  lane: Lane | null;
  outOfContactMs: number;
  cycle: number;
  greeted: boolean;
  lastSwingId: number;
  /** It agreed to slacken its line when the explorer is at the pin. */
  offered: boolean;
  /** How long the explorer has stood at the pin during the offer. */
  atPinMs: number;
  /** The counterweight holds the slab: a crossing for good, without the tender. */
  slabHeld: boolean;
  /** Counters for tests and the debug hook. */
  hitsTaken: number;
  launches: number;
  slackOffers: number;
  nudges: number;
}

export interface TenderInput {
  /** Explorer feet. */
  explorer: Vec;
  invulnerable: boolean;
  /** The current swing, with an id so each swing lands at most once. */
  swing: { id: number; arc: SwingArc } | null;
  /** Explorer is standing on the slab. */
  onSlab: boolean;
  /** What stops a spool: walls, cover, props. Not the tender itself. */
  blockers: readonly Rect[];
  /** Explorer stands at the counterweight's pin. */
  atPin?: boolean;
  /** Explorer pulls the pin this step (pressed E at it). */
  pullPin?: boolean;
}

export type TenderEvent =
  | { type: 'greet' }
  | { type: 'slack-start' }
  | { type: 'slack-missed' }
  | { type: 'pin-pulled' }
  | { type: 'reconnected' }
  | { type: 'nudged' }
  | { type: 'hit'; health: number }
  | { type: 'threat' }
  | { type: 'hostile' }
  | { type: 'calm' }
  | { type: 'defeated' }
  | { type: 'slab-held' }
  | { type: 'slab-released' }
  | { type: 'brace' }
  | { type: 'mark' }
  | { type: 'spool'; event: SpoolEvent };

export function tenderSetupFor(room: RoomDef): TenderSetup {
  const lane = room.areas.find((a) => a.kind === 'slab-lane');
  const anchor = room.anchors.find((a) => a.id === 'far-anchor-1');
  if (!lane || !anchor) throw new Error(`Room ${room.id} has no slab lane or far anchor`);
  return { home: { ...TENDER.home }, anchor, slabLane: { x: lane.x, y: lane.y, w: lane.w, h: lane.h } };
}

export function mountPoint(t: Pick<TenderSim, 'setup' | 'facing'>): Vec {
  return { x: t.setup.home.x + TENDER.mount.x * t.facing, y: t.setup.home.y + TENDER.mount.y };
}

function idleLook(home: Vec): Vec {
  // The little horn points downriver when nobody is near.
  return { x: home.x + 60, y: home.y + 70 };
}

export function createTender(setup: TenderSetup, saved: TenderSaved): TenderSim {
  const defeated = saved.defeated || saved.health <= 0;
  const allied = saved.allied && !defeated;
  const t: TenderSim = {
    setup,
    mode: defeated ? 'defeated' : allied ? 'allied' : 'working',
    phase: defeated ? 'wreck' : allied ? 'drive' : 'adrift',
    phaseMs: 0,
    health: defeated ? 0 : Math.min(TENDER.maxHealth, Math.max(1, saved.health)),
    warned: saved.warned,
    warnMs: 0,
    facing: 1,
    look: idleLook(setup.home),
    drift: defeated ? TENDER.sunkDrift : allied ? 0 : TENDER.driftOut,
    spool: createSpool({ x: 0, y: 0 }),
    lane: null,
    outOfContactMs: 0,
    cycle: 0,
    greeted: false,
    lastSwingId: 0,
    offered: saved.offered && !defeated,
    atPinMs: 0,
    slabHeld: allied,
    hitsTaken: 0,
    launches: 0,
    slackOffers: 0,
    nudges: 0,
  };
  t.spool = createSpool(mountPoint(t));
  // After the alliance it is found already on the surface cable.
  if (allied) latchNow(t.spool, TENDER.surface);
  return t;
}

/** The slab's current footprint (its lane, pushed downstream by the drift). */
export function slabRect(t: TenderSim): Rect {
  const l = t.setup.slabLane;
  return { x: l.x, y: l.y + Math.round(t.drift), w: l.w, h: l.h };
}

/**
 * The slab is a crossing while the tender's line holds it in (or near) its
 * lane, and for good once the counterweight holds it.
 */
export function slabWalkable(t: TenderSim): boolean {
  if (t.slabHeld) return t.drift <= TENDER.slipDrift + 0.5;
  return (
    t.mode === 'working' &&
    isLatched(t.spool) &&
    t.spool.anchorId === t.setup.anchor.id &&
    t.drift <= TENDER.slipDrift + 0.5
  );
}

export function tenderSaved(t: TenderSim): TenderSaved {
  return { health: t.health, warned: t.warned, defeated: t.mode === 'defeated', allied: t.mode === 'allied', offered: t.offered };
}

/** The slack interval is open: the pin can be pulled now. */
export function slackOpen(t: TenderSim): boolean {
  return t.mode === 'working' && t.phase === 'slack-offer';
}

/** Fraction of the slack interval left, 1 to 0 (0 when closed). */
export function slackLeft(t: TenderSim): number {
  return slackOpen(t) ? Math.max(0, 1 - t.phaseMs / TENDER.slackMs) : 0;
}

/**
 * The explorer proposed freeing the counterweight and it agreed. From the
 * next time it holds the slab, it waits for them at the pin.
 */
export function proposeOffer(t: TenderSim): boolean {
  if (t.mode === 'defeated' || t.mode === 'allied' || t.offered) return false;
  t.offered = true;
  return true;
}

/**
 * "I need the spool anyway": the same one warning a first hit gives, without
 * the hit. Already warned, it changes nothing (the next hit starts the fight).
 */
export function warnTender(t: TenderSim): TenderEvent[] {
  if (t.mode !== 'working' || t.warned) return [];
  t.warned = true;
  t.warnMs = TENDER.warnMs;
  return [{ type: 'threat' }];
}

function setPhase(t: TenderSim, phase: TenderPhase): void {
  t.phase = phase;
  t.phaseMs = 0;
}

function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

function becomeHostile(t: TenderSim, events: TenderEvent[]): void {
  const wasHolding = isLatched(t.spool);
  t.mode = 'hostile';
  t.warned = true;
  t.warnMs = 0;
  t.outOfContactMs = 0;
  t.lane = null;
  releaseSpool(t.spool);
  setPhase(t, 'ready');
  events.push({ type: 'hostile' });
  if (wasHolding) events.push({ type: 'slab-released' });
}

function defeat(t: TenderSim, events: TenderEvent[]): void {
  const wasHolding = isLatched(t.spool);
  t.mode = 'defeated';
  t.health = 0;
  t.warnMs = 0;
  t.lane = null;
  // The spool comes off and lies where the tender stood.
  stowNow(t.spool);
  setPhase(t, 'wreck');
  events.push({ type: 'defeated' });
  if (wasHolding) events.push({ type: 'slab-released' });
}

/** Leaving the room or the explorer going down: back to holding the road. */
export function calmTender(t: TenderSim): TenderEvent[] {
  if (t.mode !== 'hostile') return [];
  t.mode = 'working';
  t.lane = null;
  t.warnMs = 0;
  t.outOfContactMs = 0;
  releaseSpool(t.spool);
  setPhase(t, 'reholster');
  return [{ type: 'calm' }];
}

/** Advance the tender by dtMs. Mutates `t`; returns what happened. */
export function stepTender(t: TenderSim, input: TenderInput, dtMs: number): TenderEvent[] {
  const events: TenderEvent[] = [];
  t.phaseMs += dtMs;
  t.warnMs = Math.max(0, t.warnMs - dtMs);
  if (t.mode === 'defeated') {
    t.drift = approach(t.drift, TENDER.sunkDrift, (TENDER.driftOut / TENDER.driftOutMs) * dtMs);
    return events;
  }

  const home = t.setup.home;
  const near = distance(input.explorer, home);
  t.look = near < TENDER.lookRange ? { ...input.explorer } : idleLook(home);

  // A swing on the tender lands at any time; each swing counts once.
  if (input.swing && input.swing.id !== t.lastSwingId && swingHitsRect(input.swing.arc, TENDER.hurtbox)) {
    t.lastSwingId = input.swing.id;
    if (t.mode === 'allied') {
      // A friend now: a mild word, no damage, never a fight.
      t.nudges += 1;
      events.push({ type: 'nudged' });
      stepAllied(t, input, dtMs, events);
      return events;
    }
    t.health -= 1;
    t.hitsTaken += 1;
    events.push({ type: 'hit', health: Math.max(0, t.health) });
    if (t.health <= 0) {
      defeat(t, events);
      return events;
    }
    if (t.mode === 'working') {
      if (!t.warned) {
        t.warned = true;
        t.warnMs = TENDER.warnMs;
        events.push({ type: 'threat' });
      } else {
        becomeHostile(t, events);
      }
    }
  }

  // A courtesy for a visitor, not for someone who has already struck it.
  if (t.mode === 'working' && !t.greeted && !t.warned && near < TENDER.greetRange) {
    t.greeted = true;
    events.push({ type: 'greet' });
  }

  if (t.mode === 'allied') {
    stepAllied(t, input, dtMs, events);
    return events;
  }

  // Facing: toward the water while working, toward the explorer otherwise,
  // fixed once the lane is marked.
  if (t.mode === 'working') {
    t.facing = t.warnMs > 0 && input.explorer.x < home.x - 8 ? -1 : 1;
    if (isLatched(t.spool) || t.spool.phase === 'flying') t.facing = 1;
  } else if (t.phase !== 'mark' && t.phase !== 'launch' && t.phase !== 'rewind') {
    if (Math.abs(input.explorer.x - home.x) > 6) t.facing = input.explorer.x < home.x ? -1 : 1;
  }

  const targets =
    t.mode === 'hostile' && t.phase === 'launch' && !input.invulnerable
      ? [{ id: 'explorer', x: input.explorer.x, y: input.explorer.y - 6, radius: TENDER.strikeRadius }]
      : [];
  const spoolStep = stepSpool(t.spool, dtMs, mountPoint(t), targets);
  for (const e of spoolStep.events) events.push({ type: 'spool', event: e });

  if (t.mode === 'working') stepWorking(t, input, dtMs, spoolStep.pull, near, events);
  else stepHostile(t, input, dtMs, near, events);
  return events;
}

function stepWorking(t: TenderSim, input: TenderInput, dtMs: number, pull: number, near: number, events: TenderEvent[]): void {
  const driftStep = (TENDER.driftOut / TENDER.driftOutMs) * dtMs;
  switch (t.phase) {
    case 'adrift':
      t.drift = approach(t.drift, TENDER.driftOut, driftStep);
      if (t.phaseMs >= TENDER.startDelayMs && near < TENDER.watchRange) setPhase(t, 'aim');
      break;
    case 'aim':
      if (t.phaseMs >= TENDER.aimMs && t.spool.phase === 'stowed') {
        const plan = planCast(mountPoint(t), t.setup.anchor, [t.setup.anchor], input.blockers);
        for (const e of fireSpool(t.spool, plan)) events.push({ type: 'spool', event: e });
        setPhase(t, 'cast');
      }
      break;
    case 'cast':
      if (pull > 0) t.drift = Math.max(0, t.drift - pull * TENDER.slabReelFactor);
      if (t.spool.phase === 'reeling' && t.drift <= 0) {
        holdSpool(t.spool);
        setPhase(t, 'hold');
        events.push({ type: 'slab-held' });
      } else if (t.spool.phase === 'stowed') {
        setPhase(t, 'aim');
      }
      break;
    case 'hold':
      // Agreed to the pin: from now on it holds and waits for the explorer there.
      if (t.offered && !input.onSlab) {
        t.atPinMs = 0;
        setPhase(t, 'offer');
        break;
      }
      if (t.phaseMs >= TENDER.holdMs) {
        t.cycle += 1;
        // Every other time it lets go and casts again, so a player who missed
        // the routine sees it; never with someone on the slab or mid-warning.
        if (t.cycle % 2 === 1 || input.onSlab || t.warnMs > 0) {
          slackenSpool(t.spool);
          setPhase(t, 'slip');
        } else {
          releaseSpool(t.spool);
          setPhase(t, 'release');
          events.push({ type: 'slab-released' });
        }
      }
      break;
    case 'slip': {
      const p = Math.min(1, t.phaseMs / TENDER.slipMs);
      t.drift = TENDER.slipDrift * (1 - (1 - p) * (1 - p));
      if (p >= 1) {
        for (const e of reelSpool(t.spool)) events.push({ type: 'spool', event: e });
        setPhase(t, 'cast');
      }
      break;
    }
    case 'release':
    case 'reholster':
      t.drift = approach(t.drift, TENDER.driftOut, driftStep);
      if (t.spool.phase === 'stowed' && t.drift >= TENDER.driftOut) setPhase(t, 'aim');
      break;
    case 'offer':
      // Holding, waiting for the explorer to stand at the pin (never during a warning).
      t.atPinMs = input.atPin && t.warnMs <= 0 ? t.atPinMs + dtMs : 0;
      if (t.atPinMs >= TENDER.offerDelayMs) {
        slackenSpool(t.spool);
        t.slackOffers += 1;
        setPhase(t, 'slack-offer');
        events.push({ type: 'slack-start' });
      }
      break;
    case 'slack-offer': {
      const p = Math.min(1, t.phaseMs / TENDER.slipMs);
      t.drift = TENDER.slackDrift * (1 - (1 - p) * (1 - p));
      if (input.pullPin && input.atPin) {
        pinPulled(t, events);
      } else if (t.phaseMs >= TENDER.slackMs) {
        // Missed it: no harm done. Take the line back up and offer again.
        for (const e of reelSpool(t.spool)) events.push({ type: 'spool', event: e });
        setPhase(t, 'cast');
        events.push({ type: 'slack-missed' });
      }
      break;
    }
    default:
      // A hostile phase left over (cannot happen); restart the routine.
      setPhase(t, 'aim');
  }
}

/** The pin is out: the counterweight takes the slab's load and the tender is free. */
function pinPulled(t: TenderSim, events: TenderEvent[]): void {
  t.mode = 'allied';
  t.slabHeld = true;
  t.offered = false;
  t.warnMs = 0;
  setPhase(t, 'handover');
  events.push({ type: 'pin-pulled' });
}

function stepAllied(t: TenderSim, input: TenderInput, dtMs: number, events: TenderEvent[]): void {
  // The counterweight draws the slab home and keeps it there.
  t.drift = approach(t.drift, 0, (TENDER.driftOut / TENDER.driftOutMs) * dtMs);
  t.facing = 1;
  const spoolStep = stepSpool(t.spool, dtMs, mountPoint(t));
  for (const e of spoolStep.events) events.push({ type: 'spool', event: e });

  switch (t.phase) {
    case 'handover':
      // Let go of the slab once the weight has it.
      if (t.phaseMs >= TENDER.handoverMs && isLatched(t.spool) && t.spool.anchorId === t.setup.anchor.id) {
        releaseSpool(t.spool);
      }
      if (t.phaseMs >= TENDER.handoverMs && t.spool.phase === 'stowed') setPhase(t, 'reconnect');
      break;
    case 'reconnect':
      if (t.spool.phase === 'stowed' && t.phaseMs >= TENDER.aimMs) {
        const surface = TENDER.surface;
        const plan = planCast(mountPoint(t), surface, [surface], input.blockers);
        for (const e of fireSpool(t.spool, plan)) events.push({ type: 'spool', event: e });
        t.launches += 1;
        t.phaseMs = 0;
      } else if (t.spool.phase === 'reeling' && t.spool.anchorId === TENDER.surface.id) {
        holdSpool(t.spool);
        setPhase(t, 'drive');
        events.push({ type: 'reconnected' });
      }
      break;
    case 'drive':
      // On the surface cable for good. Back on it if it ever came loose.
      if (!isLatched(t.spool)) setPhase(t, 'reconnect');
      break;
    default:
      setPhase(t, 'reconnect');
  }
}

function stepHostile(t: TenderSim, input: TenderInput, dtMs: number, near: number, events: TenderEvent[]): void {
  t.drift = approach(t.drift, TENDER.driftOut, (TENDER.driftOut / TENDER.driftOutMs) * dtMs);

  t.outOfContactMs = near > TENDER.contactRange ? t.outOfContactMs + dtMs : 0;
  if (t.outOfContactMs >= TENDER.calmMs) {
    events.push(...calmTender(t));
    return;
  }

  switch (t.phase) {
    case 'ready':
      if (t.spool.phase === 'stowed') {
        setPhase(t, 'brace');
        events.push({ type: 'brace' });
      }
      break;
    case 'brace':
      if (t.phaseMs >= TENDER.braceMs) {
        const from = mountPoint(t);
        const plan = planCast(from, input.explorer, [], input.blockers, SPOOL.range);
        t.lane = { from, dir: plan.dir, length: plan.planned, blocked: plan.end === 'blocked' };
        setPhase(t, 'mark');
        events.push({ type: 'mark' });
      }
      break;
    case 'mark':
      if (t.phaseMs >= TENDER.markMs && t.lane) {
        const lane = t.lane;
        const plan = { dir: lane.dir, planned: lane.length, end: lane.blocked ? ('blocked' as const) : ('range' as const), anchorId: null };
        for (const e of fireSpool(t.spool, plan)) events.push({ type: 'spool', event: e });
        t.launches += 1;
        setPhase(t, 'launch');
      }
      break;
    case 'launch':
      if (t.spool.phase === 'retracting') {
        releaseSpool(t.spool, TENDER.rewindSpeed);
        t.lane = null;
        setPhase(t, 'rewind');
      }
      break;
    case 'rewind':
      if (t.spool.phase === 'retracting') {
        t.phaseMs = 0;
      } else {
        t.lane = null;
        if (t.phaseMs >= TENDER.rewindPauseMs) {
          setPhase(t, 'brace');
          events.push({ type: 'brace' });
        }
      }
      break;
    default:
      setPhase(t, 'ready');
  }
}

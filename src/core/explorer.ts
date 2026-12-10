import { moveAndSlide, normalize, type Rect, type Vec } from './geometry';
import type { Facing } from './rooms/types';

/** Tuning. Speeds in room pixels per second, times in milliseconds. */
export const MOVE = {
  walkSpeed: 104,
  dodgeSpeed: 340,
  dodgeMs: 200,
  /** Invulnerable for the whole roll plus a little after. */
  invulnerableMs: 240,
  /** Measured from the end of the roll. */
  dodgeCooldownMs: 420,
  attackMs: 220,
  attackCooldownMs: 360,
  attackReach: 28,
  attackArcDeg: 110,
  /** Getting hit: shoved back along the blow, then briefly untouchable. */
  knockbackSpeed: 300,
  knockbackMs: 170,
  hurtInvulnerableMs: 900,
} as const;

/** Collision box at the feet, so the head can overlap walls in front of it. */
export const FOOT = { w: 12, h: 6 } as const;

/** Height above the feet where the body's center sits (for aim and hits). */
export const BODY_CENTER_Y = 16;

/** Largest move per collision pass; thinner than any solid in the rooms. */
const MAX_STEP = 6;

export interface ExplorerInput {
  /** -1, 0 or 1 per axis, from held keys. */
  moveX: number;
  moveY: number;
  /** Aim target in room pixels (the mouse). */
  aim: Vec;
  /** True on the frame the key or button went down. */
  dodge: boolean;
  attack: boolean;
  /** Attacks need a weapon. */
  canAttack: boolean;
  /** Being reeled by the spool: no walking, dodging or swinging. */
  locked?: boolean;
}

export interface ExplorerSim {
  x: number;
  y: number;
  facing: Facing;
  moving: boolean;
  /** Time spent walking, drives the walk frames. */
  walkMs: number;
  dodge: { elapsedMs: number; dir: Vec } | null;
  dodgeCooldownMs: number;
  invulnerableMs: number;
  attack: { elapsedMs: number; angle: number } | null;
  attackCooldownMs: number;
  /** Counters for tests and the debug hook. */
  dodges: number;
  attacks: number;
  /** Direction of the most recent swing, in radians. */
  lastAttackAngle: number | null;
  knockback: { elapsedMs: number; dir: Vec } | null;
  /** Times hit. */
  hurts: number;
}

export function createExplorerSim(x: number, y: number, facing: Facing): ExplorerSim {
  return {
    x,
    y,
    facing,
    moving: false,
    walkMs: 0,
    dodge: null,
    dodgeCooldownMs: 0,
    invulnerableMs: 0,
    attack: null,
    attackCooldownMs: 0,
    dodges: 0,
    attacks: 0,
    lastAttackAngle: null,
    knockback: null,
    hurts: 0,
  };
}

/**
 * A blow along `dir`. Ignored while invulnerable (a dodge or the moments after
 * the last hit). Returns whether it landed; the caller takes the health.
 */
export function hurtExplorer(sim: ExplorerSim, dir: Vec): boolean {
  if (isInvulnerable(sim)) return false;
  sim.knockback = { elapsedMs: 0, dir: normalize(dir) };
  sim.invulnerableMs = MOVE.hurtInvulnerableMs;
  sim.dodge = null;
  sim.attack = null;
  sim.hurts += 1;
  return true;
}

export function footBox(x: number, y: number): Rect {
  return { x: x - FOOT.w / 2, y: y - FOOT.h, w: FOOT.w, h: FOOT.h };
}

export function facingFromVector(v: Vec, previous: Facing): Facing {
  if (v.x === 0 && v.y === 0) return previous;
  const horizontal: Facing = v.x < 0 ? 'left' : 'right';
  const vertical: Facing = v.y < 0 ? 'up' : 'down';
  if (Math.abs(Math.abs(v.x) - Math.abs(v.y)) < 1e-6) {
    // Exact diagonal: keep the current facing if it is one of the two.
    return previous === horizontal || previous === vertical ? previous : horizontal;
  }
  return Math.abs(v.x) > Math.abs(v.y) ? horizontal : vertical;
}

export function facingVector(f: Facing): Vec {
  switch (f) {
    case 'up':
      return { x: 0, y: -1 };
    case 'down':
      return { x: 0, y: 1 };
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
  }
}

export function isInvulnerable(sim: ExplorerSim): boolean {
  return sim.invulnerableMs > 0;
}

/** Advance the explorer by dtMs. Mutates and returns `sim`. */
export function stepExplorer(sim: ExplorerSim, input: ExplorerInput, dtMs: number, solids: readonly Rect[]): ExplorerSim {
  const dt = Math.min(dtMs, 50);

  sim.dodgeCooldownMs = Math.max(0, sim.dodgeCooldownMs - dt);
  sim.attackCooldownMs = Math.max(0, sim.attackCooldownMs - dt);
  sim.invulnerableMs = Math.max(0, sim.invulnerableMs - dt);

  const free = !input.locked && !sim.knockback;
  const wish = free ? normalize({ x: input.moveX, y: input.moveY }) : { x: 0, y: 0 };

  // Start a dodge: along the movement keys, or the facing when standing still.
  if (free && input.dodge && !sim.dodge && sim.dodgeCooldownMs === 0) {
    const dir = wish.x === 0 && wish.y === 0 ? facingVector(sim.facing) : wish;
    sim.dodge = { elapsedMs: 0, dir };
    sim.invulnerableMs = MOVE.invulnerableMs;
    sim.attack = null;
    sim.dodges += 1;
  }

  // Start an attack toward the aim point. Not during a dodge.
  if (free && input.attack && input.canAttack && !sim.dodge && !sim.attack && sim.attackCooldownMs === 0) {
    const angle = Math.atan2(input.aim.y - (sim.y - BODY_CENTER_Y), input.aim.x - sim.x);
    sim.attack = { elapsedMs: 0, angle };
    sim.attackCooldownMs = MOVE.attackCooldownMs;
    sim.attacks += 1;
    sim.lastAttackAngle = angle;
  }

  let velocity: Vec;
  if (sim.knockback) {
    // Shoved back, easing out.
    const p = sim.knockback.elapsedMs / MOVE.knockbackMs;
    const speed = MOVE.knockbackSpeed * (1 - p);
    velocity = { x: sim.knockback.dir.x * speed, y: sim.knockback.dir.y * speed };
    sim.knockback.elapsedMs += dt;
    if (sim.knockback.elapsedMs >= MOVE.knockbackMs) sim.knockback = null;
  } else if (sim.dodge) {
    velocity = { x: sim.dodge.dir.x * MOVE.dodgeSpeed, y: sim.dodge.dir.y * MOVE.dodgeSpeed };
    sim.dodge.elapsedMs += dt;
    if (sim.dodge.elapsedMs >= MOVE.dodgeMs) {
      sim.dodge = null;
      sim.dodgeCooldownMs = MOVE.dodgeCooldownMs;
    }
  } else {
    // No acceleration: full speed on the first frame, stop on release.
    velocity = { x: wish.x * MOVE.walkSpeed, y: wish.y * MOVE.walkSpeed };
  }

  const before = { x: sim.x, y: sim.y };
  moveWithCollision(sim, (velocity.x * dt) / 1000, (velocity.y * dt) / 1000, solids);
  const moved = Math.hypot(sim.x - before.x, sim.y - before.y) > 0.01;

  if (sim.attack) {
    sim.facing = facingFromVector({ x: Math.cos(sim.attack.angle), y: Math.sin(sim.attack.angle) }, sim.facing);
    sim.attack.elapsedMs += dt;
    if (sim.attack.elapsedMs >= MOVE.attackMs) sim.attack = null;
  } else if (!sim.dodge) {
    sim.facing = facingFromVector(wish, sim.facing);
  }

  sim.moving = moved && !sim.dodge && (wish.x !== 0 || wish.y !== 0);
  sim.walkMs = sim.moving ? sim.walkMs + dt : 0;
  return sim;
}

function moveWithCollision(sim: ExplorerSim, dx: number, dy: number, solids: readonly Rect[]): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_STEP));
  for (let i = 0; i < steps; i += 1) {
    const offset = moveAndSlide(footBox(sim.x, sim.y), dx / steps, dy / steps, solids);
    sim.x += offset.x;
    sim.y += offset.y;
  }
}

/** The swing's reach for hit tests (used from step 2 on). */
export function attackArc(sim: ExplorerSim): { x: number; y: number; angle: number; reach: number; halfArc: number } | null {
  if (!sim.attack) return null;
  return {
    x: sim.x,
    y: sim.y - BODY_CENTER_Y,
    angle: sim.attack.angle,
    reach: MOVE.attackReach,
    halfArc: ((MOVE.attackArcDeg / 2) * Math.PI) / 180,
  };
}

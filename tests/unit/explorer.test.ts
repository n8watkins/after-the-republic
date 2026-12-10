import { describe, expect, it } from 'vitest';
import {
  MOVE,
  createExplorerSim,
  footBox,
  hurtExplorer,
  isInvulnerable,
  stepExplorer,
  type ExplorerInput,
  type ExplorerSim,
} from '../../src/core/explorer';
import { rectsOverlap, type Rect } from '../../src/core/geometry';
import { getRoom } from '../../src/core/rooms';

const idle: ExplorerInput = { moveX: 0, moveY: 0, aim: { x: 0, y: 0 }, dodge: false, attack: false, canAttack: true };

function run(sim: ExplorerSim, input: Partial<ExplorerInput>, ms: number, solids: Rect[] = []): ExplorerSim {
  const frame = 1000 / 60;
  for (let t = 0; t < ms; t += frame) stepExplorer(sim, { ...idle, ...input }, frame, solids);
  return sim;
}

describe('explorer movement', () => {
  it('reaches full speed on the first frame and stops on release', () => {
    const sim = createExplorerSim(100, 100, 'down');
    stepExplorer(sim, { ...idle, moveX: 1 }, 100, []);
    expect(sim.x).toBeCloseTo(100 + MOVE.walkSpeed * 0.05, 5); // dt is capped at 50 ms
    const x = sim.x;
    stepExplorer(sim, idle, 16, []);
    expect(sim.x).toBe(x);
  });

  it('moves diagonally at the same speed as straight', () => {
    const straight = run(createExplorerSim(0, 0, 'down'), { moveX: 1 }, 1000);
    const diagonal = run(createExplorerSim(0, 0, 'down'), { moveX: 1, moveY: 1 }, 1000);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(Math.hypot(straight.x, straight.y), 3);
  });

  it('faces the way it walks', () => {
    expect(run(createExplorerSim(0, 0, 'down'), { moveX: -1 }, 50).facing).toBe('left');
    expect(run(createExplorerSim(0, 0, 'down'), { moveY: -1 }, 50).facing).toBe('up');
  });

  it('stops at walls and slides along them', () => {
    const wall: Rect = { x: 120, y: 0, w: 32, h: 400 };
    const sim = run(createExplorerSim(100, 200, 'right'), { moveX: 1, moveY: 1 }, 1000, [wall]);
    expect(sim.x + 6).toBeLessThanOrEqual(120);
    expect(sim.y).toBeGreaterThan(260); // kept sliding down the wall
  });

  it('dodges a clear distance, briefly invulnerable, then cools down', () => {
    const sim = createExplorerSim(100, 100, 'right');
    stepExplorer(sim, { ...idle, dodge: true }, 16, []);
    expect(isInvulnerable(sim)).toBe(true);
    run(sim, {}, MOVE.dodgeMs + 20);
    const distance = sim.x - 100;
    expect(distance).toBeGreaterThan(60);
    expect(sim.dodge).toBeNull();
    run(sim, {}, MOVE.invulnerableMs);
    expect(isInvulnerable(sim)).toBe(false);

    // Cooldown: an immediate second press does nothing.
    stepExplorer(sim, { ...idle, dodge: true }, 16, []);
    expect(sim.dodge).toBeNull();
    run(sim, {}, MOVE.dodgeCooldownMs);
    stepExplorer(sim, { ...idle, dodge: true }, 16, []);
    expect(sim.dodge).not.toBeNull();
    expect(sim.dodges).toBe(2);
  });

  it('dodges along the movement keys when held', () => {
    const sim = createExplorerSim(100, 100, 'right');
    stepExplorer(sim, { ...idle, moveY: 1, dodge: true }, 16, []);
    run(sim, { moveY: 1 }, MOVE.dodgeMs);
    expect(sim.y - 100).toBeGreaterThan(60);
  });

  it('cannot dodge through the water channel', () => {
    const solids = getRoom('gallery').colliders;
    const sim = createExplorerSim(630, 300, 'right');
    for (let i = 0; i < 10; i += 1) {
      stepExplorer(sim, { ...idle, moveX: 1, dodge: true }, 16, solids);
      run(sim, { moveX: 1 }, 700, solids);
    }
    expect(sim.x).toBeLessThanOrEqual(640 - 6);
    for (const s of solids) expect(rectsOverlap(footBox(sim.x, sim.y), s)).toBe(false);
  });

  it('swings toward the aim point, only with a weapon', () => {
    const sim = createExplorerSim(100, 100, 'down');
    stepExplorer(sim, { ...idle, attack: true, canAttack: false, aim: { x: 200, y: 84 } }, 16, []);
    expect(sim.attack).toBeNull();
    stepExplorer(sim, { ...idle, attack: true, aim: { x: 200, y: 84 } }, 16, []);
    expect(sim.attack?.angle).toBeCloseTo(0, 5);
    expect(sim.facing).toBe('right');
    run(sim, {}, MOVE.attackMs);
    expect(sim.attack).toBeNull();
    expect(sim.attacks).toBe(1);
  });
});

describe('getting hit', () => {
  it('knocks the explorer back along the blow, then grants a moment of invulnerability', () => {
    const sim = createExplorerSim(100, 100, 'right');
    expect(hurtExplorer(sim, { x: -3, y: 0 })).toBe(true);
    expect(sim.hurts).toBe(1);
    // Input is ignored while knocked back.
    run(sim, { moveX: 1 }, MOVE.knockbackMs + 20);
    expect(sim.x).toBeLessThan(100 - 20);
    expect(sim.knockback).toBeNull();
    expect(isInvulnerable(sim)).toBe(true);
    // A second blow inside the window does nothing.
    expect(hurtExplorer(sim, { x: 1, y: 0 })).toBe(false);
    run(sim, {}, MOVE.hurtInvulnerableMs);
    expect(hurtExplorer(sim, { x: 1, y: 0 })).toBe(true);
  });

  it('cannot be hit mid-dodge', () => {
    const sim = createExplorerSim(100, 100, 'right');
    stepExplorer(sim, { ...idle, dodge: true }, 16, []);
    expect(hurtExplorer(sim, { x: 1, y: 0 })).toBe(false);
    expect(sim.hurts).toBe(0);
  });

  it('is not knocked into the water', () => {
    const solids = getRoom('gallery').colliders;
    const sim = createExplorerSim(630, 300, 'left');
    hurtExplorer(sim, { x: 1, y: 0 });
    run(sim, {}, 400, solids);
    expect(sim.x).toBeLessThanOrEqual(640 - 6);
  });

  it('stands still while locked (being reeled)', () => {
    const sim = createExplorerSim(100, 100, 'right');
    run(sim, { moveX: 1, dodge: true, attack: true, locked: true }, 200);
    expect(sim.x).toBe(100);
    expect(sim.dodges).toBe(0);
    expect(sim.attacks).toBe(0);
  });
});

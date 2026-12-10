import { expect, type Page } from '@playwright/test';
import type { DebugHook } from '../src/game/debugHook';

/**
 * Everything the page reports as wrong: uncaught errors and console errors or
 * warnings. A playthrough must leave this empty. Call before the first goto.
 */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`console ${m.type()}: ${m.text()}`);
  });
  return errors;
}

type Explorer = NonNullable<ReturnType<DebugHook['explorer']>>;
export type Tender = NonNullable<ReturnType<DebugHook['tender']>>;

/**
 * The game opens on its title screen. Tests that are not about the title skip
 * it with a query parameter: `?new` starts a fresh game and `?skip` continues
 * the save (both go straight into play). Reload with `./?skip`, never `./`.
 */
export async function boot(page: Page, path = './?new'): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  // Let the room fade in so input reaches it.
  await page.waitForTimeout(350);
}

/**
 * A save in the gallery at the lift, carrying the pry bar: plain data, as the
 * game writes it. Overrides are merged into the state.
 */
export function gallerySave(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    roomId: 'gallery',
    explorer: { name: 'Ines', x: 112, y: 392, facing: 'right', health: 5, maxHealth: 5 },
    inventory: [{ uid: 'item-1', defId: 'pry-bar' }],
    equipped: 'item-1',
    flags: { 'taken:camp.pry-bar': true },
    voicePlayed: {},
    nextUid: 2,
    tender: { health: 6 },
    ...overrides,
  };
}

/**
 * Boot from a prepared save. Only the first load is seeded, so reloads read
 * the game's own save. Without an outcome, one is derived as the game would:
 * salvage if the tender is defeated, otherwise none.
 */
export async function bootWithSave(page: Page, state: Record<string, unknown>): Promise<void> {
  await seedSave(page, state);
  await boot(page, './?skip');
}

/** Put a prepared save in storage before the next page load (first load only), without loading. */
export async function seedSave(page: Page, state: Record<string, unknown>): Promise<void> {
  const flags = (state.flags ?? {}) as Record<string, boolean>;
  // Version 4: who is exploring (name, cloak, generation) and the bodies of the fallen.
  const ex = { cloak: 'ochre', ...((state.explorer ?? {}) as Record<string, unknown>) };
  const full = { outcome: flags['tender.defeated'] ? 'salvage' : 'none', generation: 1, bodies: [], ...state, explorer: ex };
  const raw = JSON.stringify({ version: 4, savedAt: '2026-12-10T00:00:00.000Z', state: full });
  await page.addInitScript((save) => {
    if (sessionStorage.getItem('atr-seeded')) return;
    localStorage.setItem('after-the-republic.save', save);
    sessionStorage.setItem('atr-seeded', '1');
  }, raw);
}

export async function tender(page: Page): Promise<Tender> {
  const t = await page.evaluate(() => window.__atr?.tender() ?? null);
  if (!t) throw new Error('no tender in this room');
  return t;
}

/** Poll the tender until a condition holds. */
export async function waitForTender(page: Page, cond: (t: Tender) => boolean, timeoutMs = 20_000): Promise<Tender> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const t = await tender(page);
    if (cond(t)) return t;
    if (Date.now() > deadline) throw new Error(`tender never reached the condition; last ${JSON.stringify(t)}`);
    await page.waitForTimeout(25);
  }
}

/** Click a room point with a mouse button (left swings, right fires the spool). */
export async function clickRoom(page: Page, x: number, y: number, button: 'left' | 'right' = 'left'): Promise<void> {
  const p = await page.evaluate(([rx, ry]) => window.__atr?.roomToClient(rx, ry) ?? null, [x, y] as const);
  if (!p) throw new Error('roomToClient unavailable');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down({ button });
  await page.mouse.up({ button });
}

export async function explorer(page: Page): Promise<Explorer> {
  const e = await page.evaluate(() => window.__atr?.explorer() ?? null);
  if (!e) throw new Error('explorer not available');
  return e;
}

export async function room(page: Page): Promise<string> {
  return page.evaluate(() => window.__atr?.state().roomId ?? '');
}

const KEYS = { left: 'a', right: 'd', up: 'w', down: 's' } as const;

/**
 * Walk to a room point with real key presses, steering by the debug hook.
 * Waypoints are chosen by the caller to avoid obstacles.
 */
export async function walkTo(page: Page, x: number, y: number, tolerance = 3, timeoutMs = 15_000): Promise<Explorer> {
  const held = new Set<string>();
  const set = async (key: string, down: boolean) => {
    if (down && !held.has(key)) {
      await page.keyboard.down(key);
      held.add(key);
    } else if (!down && held.has(key)) {
      await page.keyboard.up(key);
      held.delete(key);
    }
  };
  const deadline = Date.now() + timeoutMs;
  // On a slow machine a key held across one poll can carry the explorer past
  // the target. Near it, move one rendered frame at a time; if an axis still
  // swings back and forth, accept a little more slack on that axis.
  const NEAR = 14;
  const slack = { x: tolerance, y: tolerance };
  let lastSign = { x: 0, y: 0 };
  const frame = () => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
  try {
    for (;;) {
      const e = await explorer(page);
      const dx = x - e.x;
      const dy = y - e.y;
      if (Math.abs(dx) <= slack.x && Math.abs(dy) <= slack.y) return e;
      if (Date.now() > deadline) throw new Error(`walkTo(${x}, ${y}) stuck at (${e.x.toFixed(1)}, ${e.y.toFixed(1)})`);
      const sign = { x: Math.abs(dx) > slack.x ? Math.sign(dx) : 0, y: Math.abs(dy) > slack.y ? Math.sign(dy) : 0 };
      for (const axis of ['x', 'y'] as const) {
        if (sign[axis] !== 0 && lastSign[axis] === -sign[axis]) slack[axis] = Math.min(slack[axis] + 1.5, tolerance + 6);
      }
      if (sign.x !== 0 || sign.y !== 0) lastSign = sign;
      await set(KEYS.right, sign.x > 0);
      await set(KEYS.left, sign.x < 0);
      await set(KEYS.down, sign.y > 0);
      await set(KEYS.up, sign.y < 0);
      if (Math.abs(dx) < NEAR && Math.abs(dy) < NEAR) {
        await frame();
        for (const key of [...held]) await set(key, false);
        await frame();
      } else {
        await page.waitForTimeout(16);
      }
    }
  } finally {
    for (const key of held) await page.keyboard.up(key);
    // Let the last frame of movement settle.
    await page.waitForTimeout(50);
  }
}

/** Hold a direction until the explorer stops moving (it hit something). */
export async function pushUntilBlocked(page: Page, dir: keyof typeof KEYS, timeoutMs = 12_000): Promise<Explorer> {
  await page.keyboard.down(KEYS[dir]);
  const deadline = Date.now() + timeoutMs;
  let last = await explorer(page);
  let still = 0;
  try {
    while (Date.now() < deadline) {
      await page.waitForTimeout(100);
      const e = await explorer(page);
      still = Math.hypot(e.x - last.x, e.y - last.y) < 0.5 ? still + 1 : 0;
      last = e;
      if (still >= 3) return e;
    }
    throw new Error(`pushUntilBlocked(${dir}) never stopped`);
  } finally {
    await page.keyboard.up(KEYS[dir]);
  }
}

export async function pressInteract(page: Page, expectedPrompt: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.__atr?.prompt())).toBe(expectedPrompt);
  await page.keyboard.press('e');
}

export async function waitForRoom(page: Page, id: string): Promise<void> {
  await expect.poll(() => room(page), { timeout: 5_000 }).toBe(id);
  await expect.poll(() => page.evaluate(() => window.__atr?.transitioning()), { timeout: 5_000 }).toBe(false);
  await page.waitForTimeout(350);
}

/** Click at a point relative to the explorer's feet, in room pixels. */
export async function clickNearExplorer(page: Page, dx: number, dy: number): Promise<void> {
  const e = await explorer(page);
  const p = await page.evaluate(([x, y]) => window.__atr?.roomToClient(x, y) ?? null, [e.x + dx, e.y + dy] as const);
  if (!p) throw new Error('roomToClient unavailable');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.up();
}

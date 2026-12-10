import { expect, type Page } from '@playwright/test';
import type { DebugHook } from '../src/game/debugHook';

type Explorer = NonNullable<ReturnType<DebugHook['explorer']>>;

export async function boot(page: Page, path = './?new'): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  // Let the room fade in so input reaches it.
  await page.waitForTimeout(350);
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
  try {
    for (;;) {
      const e = await explorer(page);
      const dx = x - e.x;
      const dy = y - e.y;
      if (Math.abs(dx) <= tolerance && Math.abs(dy) <= tolerance) return e;
      if (Date.now() > deadline) throw new Error(`walkTo(${x}, ${y}) stuck at (${e.x.toFixed(1)}, ${e.y.toFixed(1)})`);
      await set(KEYS.right, dx > tolerance);
      await set(KEYS.left, dx < -tolerance);
      await set(KEYS.down, dy > tolerance);
      await set(KEYS.up, dy < -tolerance);
      await page.waitForTimeout(16);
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

import { expect, type Page } from '@playwright/test';
import { clickRoom, explorer, pressInteract, room, waitForRoom, walkTo } from './helpers';

/**
 * Moves on the far bank by real input, shared by the e2e specs and the demo
 * recording: crossing a gap with the spool (timed against the boom on the
 * third), asking the allied tender for a lift, and the doorways.
 */
export const LEDGES = { a: [32, 256], b: [352, 512], c: [608, 768], d: [880, 1056] } as const;
export type Ledge = keyof typeof LEDGES;

/** The explorer's anchors, named by ledge and side. */
export const ANCHORS = {
  aEast: { x: 200, y: 330 },
  bWest: { x: 408, y: 200 },
  bEast: { x: 456, y: 330 },
  cWest: { x: 664, y: 200 },
  cEast: { x: 712, y: 304 },
  dWest: { x: 936, y: 262 },
} as const;

/** Where to stand to fire across each gap, eastbound and westbound. */
export const SHOTS = {
  gap1East: { stand: { x: 244, y: 200 }, anchor: ANCHORS.bWest, to: 'b' },
  gap2East: { stand: { x: 500, y: 222 }, anchor: ANCHORS.cWest, to: 'c' },
  gap3East: { stand: { x: 756, y: 262 }, anchor: ANCHORS.dWest, to: 'd' },
  gap3West: { stand: { x: 900, y: 304 }, anchor: ANCHORS.cEast, to: 'c' },
  gap2West: { stand: { x: 624, y: 346 }, anchor: ANCHORS.bEast, to: 'b' },
  gap1West: { stand: { x: 368, y: 346 }, anchor: ANCHORS.aEast, to: 'a' },
} as const;

/** The spool latches at carry height: aim at an anchor's head. */
const CARRY = 16;

/** In the gallery, just inside its far bank, by the dark doorway. */
export const BY_FAR_DOOR = { x: 832, y: 150 } as const;

export const TENDER_CARRY_LINE = 'My run goes over here. Stand by my arch. I have you.';

export async function onLedge(page: Page): Promise<Ledge | null> {
  const e = await explorer(page);
  for (const [id, [x0, x1]] of Object.entries(LEDGES)) if (e.x > x0 && e.x < x1) return id as Ledge;
  return null;
}

/** Hold a direction until a doorway takes the explorer to another room. */
export async function walkUntilRoom(page: Page, key: string, id: string): Promise<void> {
  await page.keyboard.down(key);
  try {
    await expect.poll(() => room(page), { timeout: 8_000 }).toBe(id);
  } finally {
    await page.keyboard.up(key);
  }
  await waitForRoom(page, id);
}

/** From the gallery's far bank through the dark doorway onto ledge A. */
export async function enterFarBank(page: Page): Promise<void> {
  await walkTo(page, BY_FAR_DOOR.x, 120, 3);
  await walkUntilRoom(page, 'w', 'farbank');
  expect(await onLedge(page)).toBe('a');
}

/** From ledge A back through the doorway in the south wall. */
export async function leaveFarBank(page: Page): Promise<void> {
  // Short of the doorway's zone (y 398 on), then on through it: a slow
  // runner's overshoot would otherwise change room in the middle of walkTo.
  await walkTo(page, 136, 380);
  await walkUntilRoom(page, 's', 'gallery');
}

/** Walk east to the railing; the overlook opens on the way the first time. */
export async function walkToLip(page: Page): Promise<void> {
  await page.keyboard.down('d');
  try {
    await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen()), { timeout: 8_000 }).toBe(true);
  } finally {
    await page.keyboard.up('d');
  }
}

export async function spoolStowed(page: Page): Promise<boolean> {
  return (await page.evaluate(() => window.__atr?.spool()?.phase)) === 'stowed';
}

export async function sweepClearMs(page: Page, to: { x: number; y: number }): Promise<number> {
  return page.evaluate(([x, y]) => window.__atr?.sweep(x, y)?.clearMs ?? 0, [to.x, to.y] as const);
}

/** Wait until the line from the explorer to `to` will stay clear of the boom for `minMs`. */
export async function waitForClearLine(page: Page, to: { x: number; y: number }, minMs: number): Promise<void> {
  await expect.poll(async () => (await sweepClearMs(page, to)) >= minMs, { timeout: 15_000, intervals: [30] }).toBe(true);
}

/**
 * Walk to the firing spot and fire the spool at the anchor across, then wait
 * until across. On the boom's gap, wait first until the line will stay clear
 * for the whole crossing.
 */
export async function spoolAcross(page: Page, shot: (typeof SHOTS)[keyof typeof SHOTS], timed = false): Promise<void> {
  // North or south first, then along: clear of the anchor posts by the landings.
  await walkTo(page, (await explorer(page)).x, shot.stand.y);
  await walkTo(page, shot.stand.x, shot.stand.y);
  if (timed) await waitForClearLine(page, shot.anchor, 2200);
  await clickRoom(page, shot.anchor.x, shot.anchor.y - CARRY, 'right');
  await expect.poll(() => onLedge(page), { timeout: 10_000 }).toBe(shot.to);
  await expect.poll(() => spoolStowed(page), { timeout: 10_000 }).toBe(true);
}

/** The lifts by the north wall, where the tender stands: ledge and side. */
export const LIFTS = {
  aEast: { x: 216, prompt: 'Ask for a lift across', to: 'b' },
  bEast: { x: 472, prompt: 'Ask for a lift across', to: 'c' },
  cEast: { x: 728, prompt: 'Ask for a lift across', to: 'd' },
  dWest: { x: 920, prompt: 'Ask for a lift back', to: 'c' },
  cWest: { x: 648, prompt: 'Ask for a lift back', to: 'b' },
  bWest: { x: 392, prompt: 'Ask for a lift back', to: 'a' },
} as const;

/** Walk to the tender's station on this ledge and ride across with it. */
export async function liftAcross(page: Page, lift: (typeof LIFTS)[keyof typeof LIFTS]): Promise<void> {
  await walkTo(page, lift.x, 166);
  const before = (await page.evaluate(() => window.__atr?.companion()))?.carries ?? 0;
  await pressInteract(page, lift.prompt);
  await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.riding).toBe(true);
  await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.carries, { timeout: 15_000 }).toBe(before + 1);
  expect(await onLedge(page)).toBe(lift.to);
}

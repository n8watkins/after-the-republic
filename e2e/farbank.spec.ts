import { expect, test, type Page } from '@playwright/test';
import { bootWithSave, clickRoom, explorer, gallerySave, pressInteract, room, waitForRoom, walkTo } from './helpers';

/**
 * The far bank (PRD step 4), by real keys and mouse: three gaps crossed on
 * the salvage route with the explorer's own spool and on the alliance route
 * carried by the tender, the timed boom, the overlook, the keepsake, and a
 * reload on every ledge. Set ATR_SCREENSHOTS=<folder> to save a frame of
 * each beat (ATR_VIEWPORT=1024x640 for another size).
 */
const shots = process.env.ATR_SCREENSHOTS;
const viewport = process.env.ATR_VIEWPORT?.match(/^(\d+)x(\d+)$/);
if (viewport) test.use({ viewport: { width: Number(viewport[1]), height: Number(viewport[2]) } });
async function snap(page: Page, name: string): Promise<void> {
  if (!shots) return;
  const v = page.viewportSize();
  await page.screenshot({ path: `${shots}/farbank-${name}-${v?.width}x${v?.height}.png` });
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const LEDGES = { a: [32, 256], b: [352, 512], c: [608, 768], d: [880, 1056] } as const;
type Ledge = keyof typeof LEDGES;
/** The spool latches at carry height: aim at an anchor's head. */
const CARRY = 16;

/** In the gallery, just inside its far bank, by the dark doorway. */
const BY_FAR_DOOR = { x: 832, y: 150 } as const;

const salvageSave = (overrides: Record<string, unknown> = {}) =>
  gallerySave({
    explorer: { name: 'Ines', x: BY_FAR_DOOR.x, y: BY_FAR_DOOR.y, facing: 'up', health: 5, maxHealth: 5 },
    inventory: [
      { uid: 'item-1', defId: 'pry-bar' },
      { uid: 'item-2', defId: 'spool' },
    ],
    nextUid: 3,
    flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true },
    tender: { health: 0 },
    outcome: 'salvage',
    ...overrides,
  });

const allianceSave = () =>
  gallerySave({
    explorer: { name: 'Ines', x: BY_FAR_DOOR.x, y: BY_FAR_DOOR.y, facing: 'up', health: 5, maxHealth: 5 },
    flags: { 'taken:camp.pry-bar': true, 'inspected:counterweight': true, 'counterweight.proposed': true },
    outcome: 'alliance',
  });

async function state(page: Page) {
  return page.evaluate(() => window.__atr?.state() ?? null);
}

async function onLedge(page: Page): Promise<Ledge | null> {
  const e = await explorer(page);
  for (const [id, [x0, x1]] of Object.entries(LEDGES)) if (e.x > x0 && e.x < x1) return id as Ledge;
  return null;
}

/** Walk through the gallery's far doorway onto the far bank. */
async function enterFarBank(page: Page): Promise<void> {
  await walkTo(page, BY_FAR_DOOR.x, 120, 3);
  await walkUntilRoom(page, 'w', 'farbank');
  expect(await onLedge(page)).toBe('a');
}

/** Walk east to the railing; the overlook opens on the way the first time. */
async function walkToLip(page: Page): Promise<void> {
  await page.keyboard.down('d');
  try {
    await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen()), { timeout: 8_000 }).toBe(true);
  } finally {
    await page.keyboard.up('d');
  }
}

/** Hold a direction until a doorway takes the explorer to another room. */
async function walkUntilRoom(page: Page, key: string, id: string): Promise<void> {
  await page.keyboard.down(key);
  try {
    await expect.poll(() => room(page), { timeout: 8_000 }).toBe(id);
  } finally {
    await page.keyboard.up(key);
  }
  await waitForRoom(page, id);
}

async function spoolStowed(page: Page): Promise<boolean> {
  return (await page.evaluate(() => window.__atr?.spool()?.phase)) === 'stowed';
}

/**
 * Fire the spool at an anchor and wait until the explorer is across. For the
 * boom's gap, wait first until the line will stay clear for the whole crossing.
 */
async function spoolAcross(page: Page, anchor: { x: number; y: number }, to: Ledge, timed = false): Promise<void> {
  if (timed) await waitForClearLine(page, anchor, 2200);
  await clickRoom(page, anchor.x, anchor.y - CARRY, 'right');
  await expect.poll(() => onLedge(page), { timeout: 10_000 }).toBe(to);
  await expect.poll(() => spoolStowed(page), { timeout: 10_000 }).toBe(true);
}

async function waitForClearLine(page: Page, to: { x: number; y: number }, minMs: number): Promise<void> {
  await expect
    .poll(async () => (await page.evaluate(([x, y]) => window.__atr?.sweep(x, y)?.clearMs ?? 0, [to.x, to.y] as const)) >= minMs, {
      timeout: 15_000,
      intervals: [30],
    })
    .toBe(true);
}

async function reloadOn(page: Page, ledge: Ledge): Promise<void> {
  await page.goto('./');
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await waitForRoom(page, 'farbank');
  expect(await onLedge(page)).toBe(ledge);
}

const ANCHORS = {
  bWest: { x: 408, y: 200 },
  bEast: { x: 456, y: 330 },
  cWest: { x: 664, y: 200 },
  cEast: { x: 712, y: 304 },
  dWest: { x: 936, y: 262 },
  aEast: { x: 200, y: 330 },
} as const;

test('salvage: the spool crosses three gaps (the third against the boom), the overlook, the keepsake, and back', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await bootWithSave(page, salvageSave());
  await enterFarBank(page);
  expect(await page.evaluate(() => window.__atr?.companion())).toBeNull();
  await snap(page, 'ledge-a');

  // Gap 1, the flooded cut.
  await walkTo(page, 244, 200);
  await spoolAcross(page, ANCHORS.bWest, 'b');
  await snap(page, 'salvage-gap1');
  await reloadOn(page, 'b');

  // Gap 2, the drop.
  await walkTo(page, 392, 222);
  await walkTo(page, 500, 222);
  await spoolAcross(page, ANCHORS.cWest, 'c');
  await snap(page, 'salvage-gap2');
  await reloadOn(page, 'c');

  // Gap 3, the turning boom. First a shot into it: knocked aside (time) or
  // thrown back (health), never stranded.
  await walkTo(page, 648, 240);
  await walkTo(page, 756, 262);
  const before = (await state(page))?.explorer.health ?? 0;
  await waitForClearLine(page, ANCHORS.dWest, 1);
  await expect
    .poll(async () => (await page.evaluate(([x, y]) => window.__atr?.sweep(x, y)?.clearMs ?? 9999, [ANCHORS.dWest.x, ANCHORS.dWest.y] as const)) < 250, {
      timeout: 15_000,
      intervals: [20],
    })
    .toBe(true);
  await clickRoom(page, ANCHORS.dWest.x, ANCHORS.dWest.y - CARRY, 'right');
  await snap(page, 'salvage-boom');
  await expect.poll(() => spoolStowed(page), { timeout: 10_000 }).toBe(true);
  expect(await onLedge(page)).toBe('c');
  const sfx = await page.evaluate(() => window.__atr?.sfx() ?? []);
  const hurt = ((await state(page))?.explorer.health ?? 0) < before;
  expect(hurt || sfx.includes('clank')).toBe(true);

  // Then across when the boom has just gone by.
  await walkTo(page, 756, 262);
  await spoolAcross(page, ANCHORS.dWest, 'd', true);
  await snap(page, 'salvage-gap3');
  await reloadOn(page, 'd');

  // The keepsake by the lip.
  await walkTo(page, 1010, 360);
  await pressInteract(page, 'Pick up the worn tooth');
  await expect.poll(async () => (await state(page))?.inventory.some((i) => i.defId === 'tooth')).toBe(true);

  // The overlook, once on its own, saved; any key returns.
  await walkTo(page, 1010, 300);
  await walkToLip(page);
  expect((await state(page))?.flags['overlook.seen']).toBe(true);
  await expect(page.locator('.overlook-text')).toContainText('Something down here is still making parts.');
  await page.waitForTimeout(1500);
  await snap(page, 'overlook');
  await page.keyboard.press('x');
  await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen())).toBe(false);
  // It does not open again by walking; it can be asked for.
  await walkTo(page, 1000, 300);
  await walkTo(page, 1040, 300, 4);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__atr?.overlookOpen())).toBe(false);
  await walkTo(page, 1036, 230, 4);
  await pressInteract(page, 'Look out over the hall');
  await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen())).toBe(true);
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen())).toBe(false);
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(false);

  // Back the way they came: all three gaps westbound.
  await walkTo(page, 900, 304);
  await spoolAcross(page, ANCHORS.cEast, 'c', true);
  await walkTo(page, 624, 330);
  await spoolAcross(page, ANCHORS.bEast, 'b');
  await walkTo(page, 368, 330);
  await spoolAcross(page, ANCHORS.aEast, 'a');
  await walkTo(page, 136, 400);
  await walkUntilRoom(page, 's', 'gallery');
  expect((await state(page))?.inventory.filter((i) => i.defId === 'tooth')).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('alliance: the tender comes along its cable run and carries the explorer over each gap and back', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await bootWithSave(page, allianceSave());
  await enterFarBank(page);
  await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.x).toBe(216);

  const lift = async (prompt: string, to: Ledge, n: number) => {
    await pressInteract(page, prompt);
    await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.riding).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__atr?.subtitle()?.text)).toBe('My run goes over here. Stand by my arch. I have you.');
    await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.carries, { timeout: 15_000 }).toBe(n);
    expect(await onLedge(page)).toBe(to);
  };

  await walkTo(page, 216, 166);
  await snap(page, 'alliance-ledge-a');
  await lift('Ask for a lift across', 'b', 1);
  await snap(page, 'alliance-gap1');
  await reloadOn(page, 'b');
  // After a reload the tender is already beside them.
  await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.x).toBe(392);

  await walkTo(page, 472, 166);
  await lift('Ask for a lift across', 'c', 1);
  await snap(page, 'alliance-gap2');
  await reloadOn(page, 'c');
  await walkTo(page, 728, 166);
  await lift('Ask for a lift across', 'd', 1);
  await snap(page, 'alliance-gap3');
  await reloadOn(page, 'd');

  await walkTo(page, 1010, 360);
  await pressInteract(page, 'Pick up the worn tooth');
  await walkTo(page, 1010, 300);
  await walkToLip(page);
  await page.waitForTimeout(1500);
  await snap(page, 'overlook-alliance');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen())).toBe(false);

  // And back, all the way.
  await walkTo(page, 920, 166);
  await lift('Ask for a lift back', 'c', 1);
  await walkTo(page, 648, 166);
  await lift('Ask for a lift back', 'b', 2);
  await walkTo(page, 392, 166);
  await lift('Ask for a lift back', 'a', 3);
  await walkTo(page, 136, 400);
  await walkUntilRoom(page, 's', 'gallery');
  expect(errors).toEqual([]);
});

test('without the spool or the alliance, the far bank ends at the first gap', async ({ page }) => {
  const errors = trackErrors(page);
  // Before any outcome: across the slab while the tender holds it, then through the door.
  await bootWithSave(
    page,
    gallerySave({ explorer: { name: 'Ines', x: BY_FAR_DOOR.x, y: BY_FAR_DOOR.y, facing: 'up', health: 5, maxHealth: 5 } }),
  );
  await enterFarBank(page);
  expect(await page.evaluate(() => window.__atr?.companion())).toBeNull();
  // No lift is offered, and walking east stops at the water.
  await walkTo(page, 216, 166);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__atr?.prompt())).toBeNull();
  await walkTo(page, 240, 200);
  await page.keyboard.down('d');
  await page.waitForTimeout(1200);
  await page.keyboard.up('d');
  expect(await onLedge(page)).toBe('a');
  expect(errors).toEqual([]);
});

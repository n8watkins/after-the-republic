import { expect, test, type Page } from '@playwright/test';
import { bootWithSave, clickRoom, explorer, gallerySave, pressInteract, tender, waitForRoom, waitForTender, walkTo } from './helpers';

/**
 * Death and the successor (PRD step 4), by real keys and mouse: the fall,
 * the card naming them, the next explorer at camp, the body found and
 * searched once, its marker, and reloads in the middle of it all. Set
 * ATR_SCREENSHOTS=<folder> to save a frame of each beat.
 */
const shots = process.env.ATR_SCREENSHOTS;
const viewport = process.env.ATR_VIEWPORT?.match(/^(\d+)x(\d+)$/);
if (viewport) test.use({ viewport: { width: Number(viewport[1]), height: Number(viewport[2]) } });
async function snap(page: Page, name: string): Promise<void> {
  if (!shots) return;
  const v = page.viewportSize();
  await page.screenshot({ path: `${shots}/death-${name}-${v?.width}x${v?.height}.png` });
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function state(page: Page) {
  const s = await page.evaluate(() => window.__atr?.state() ?? null);
  if (!s) throw new Error('no state');
  return s;
}

async function reload(page: Page): Promise<void> {
  await page.goto('./?skip');
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
}

const subtitle = (page: Page) => page.evaluate(() => window.__atr?.subtitle()?.text ?? null);
const prompt = (page: Page) => page.evaluate(() => window.__atr?.prompt() ?? null);

/** Read the card, then any key goes on as the successor. */
async function readDeathCard(page: Page, lines: string[], name: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.__atr?.deathCardOpen()), { timeout: 15_000 }).toBe(true);
  await expect(page.locator('.death-card h1')).toHaveText(name);
  await expect(page.locator('.death-lines p')).toHaveText(lines);
  await page.waitForTimeout(1300);
  await snap(page, 'card');
  await page.keyboard.press('x');
  await expect.poll(() => page.evaluate(() => window.__atr?.deathCardOpen())).toBe(false);
}

/** Down the camp lift to the gallery. */
async function downToGallery(page: Page): Promise<void> {
  await waitForRoom(page, 'camp');
  await walkTo(page, 496, 300);
  await walkTo(page, 496, 444);
  await pressInteract(page, 'Ride the lift down');
  await waitForRoom(page, 'gallery');
}

const WATCH = { x: 300, y: 300 } as const;
const BESIDE = { x: 556, y: 274 } as const;
const TENDER_BODY = { x: 556, y: 230 } as const;

test('killed by the tender: card, successor at camp, the body found and searched once, its marker after a reload', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await bootWithSave(
    page,
    gallerySave({
      explorer: { name: 'Ines', x: 112, y: 392, facing: 'right', health: 1, maxHealth: 5 },
      flags: { 'taken:camp.pry-bar': true, 'tender.warned': true },
    }),
  );
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await expect.poll(async () => (await tender(page)).mode).toBe('hostile');
  // Stand in the lane and take the hit: the fall is saved at once.
  await expect.poll(async () => (await state(page)).generation, { timeout: 20_000 }).toBe(2);
  // The HUD still shows the one who fell during the beat.
  await expect(page.locator('.health .pip:not(.empty)')).toHaveCount(0);
  await snap(page, 'beat');

  // A reload in the middle of the beat: the step is whole, the card still due.
  await reload(page);
  const after = await state(page);
  expect(after.roomId).toBe('camp');
  expect(after.explorer).toMatchObject({ name: 'Oren', cloak: 'madder', health: 5 });
  expect(after.inventory.map((i) => i.defId)).toEqual(['pry-bar']);
  expect(after.bodies).toHaveLength(1);
  expect(after.bodies[0]).toMatchObject({ name: 'Ines', roomId: 'gallery', looted: false, washed: false });
  await readDeathCard(page, ['Fell in the gallery.', 'Next down the lift: Oren.'], 'Ines');
  await expect(page.locator('.health .pip:not(.empty)')).toHaveCount(5);
  // The rigger has a word for the new arrival.
  await expect.poll(() => subtitle(page), { timeout: 10_000 }).toBe("Nobody came up the lift. You're next on the line, then. Listen before you pull.");
  await snap(page, 'successor-camp');
  // A reload now does not show the card again.
  await reload(page);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__atr?.deathCardOpen())).toBe(false);

  // Down to the body. The tender noticed.
  await downToGallery(page);
  const body = (await state(page)).bodies[0];
  if (!body) throw new Error('no body');
  await walkTo(page, WATCH.x, WATCH.y);
  await walkTo(page, body.x - 30, body.y + 10);
  await expect.poll(() => subtitle(page), { timeout: 25_000 }).toBe('There were two sets of steps coming in. Only yours are going out.');
  await snap(page, 'successor-at-body');
  await walkTo(page, body.x - 14, body.y + 6);
  await pressInteract(page, "Search Ines's body");
  await expect.poll(async () => (await state(page)).bodies[0]?.looted).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__atr?.labels())).toEqual(['Ines']);
  await page.waitForTimeout(600);
  await snap(page, 'marker');
  // Searched once: no prompt to search again, and the marker stays across a reload.
  expect(await prompt(page)).not.toBe("Search Ines's body");
  await reload(page);
  await waitForRoom(page, 'gallery');
  await expect.poll(() => page.evaluate(() => window.__atr?.labels())).toEqual(['Ines']);
  expect(await prompt(page)).not.toBe("Search Ines's body");
  expect(errors).toEqual([]);
});

test('lost to the boom with the spool and keepsake: the water brings the body back; the successor recovers both once', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await bootWithSave(page, {
    roomId: 'farbank',
    explorer: { name: 'Ines', x: 900, y: 304, facing: 'left', health: 1, maxHealth: 5 },
    inventory: [
      { uid: 'item-1', defId: 'pry-bar' },
      { uid: 'item-2', defId: 'spool' },
      { uid: 'item-3', defId: 'tooth' },
    ],
    equipped: 'item-1',
    nextUid: 4,
    flags: {
      'taken:camp.pry-bar': true,
      'tender.warned': true,
      'tender.defeated': true,
      'taken:gallery.spool': true,
      'taken:farbank.tooth': true,
      'overlook.seen': true,
    },
    voicePlayed: {},
    tender: { health: 0 },
    outcome: 'salvage',
  });
  await waitForRoom(page, 'farbank');
  // Westbound from ledge D, fire so the boom comes round as the line pulls,
  // until it throws them back (a shot it knocks aside only costs time).
  const anchor = { x: 712, y: 304 };
  // The pulling-line window is about 480-720 ms before the boom passes. A
  // slow runner fires late, so each miss (knocked aside) aims a little earlier.
  let lo = 520;
  for (let attempt = 0; attempt < 12 && (await state(page)).generation === 1; attempt += 1, lo = Math.min(lo + 40, 660)) {
    await walkTo(page, 900, 304);
    await expect
      .poll(async () => (await page.evaluate(([x, y]) => window.__atr?.sweep(x, y)?.clearMs ?? 0, [anchor.x, anchor.y] as const)) > 1500, {
        timeout: 15_000,
        intervals: [30],
      })
      .toBe(true);
    await expect
      .poll(
        async () => {
          const ms = (await page.evaluate(([x, y]) => window.__atr?.sweep(x, y)?.clearMs ?? 0, [anchor.x, anchor.y] as const)) ?? 0;
          return ms > lo && ms < lo + 90;
        },
        { timeout: 15_000, intervals: [20] },
      )
      .toBe(true);
    await clickRoom(page, anchor.x, anchor.y - 16, 'right');
    await page.waitForTimeout(2500);
    // Not across: thrown back or knocked aside, still on ledge D.
    if ((await state(page)).generation === 1) expect((await explorer(page)).x).toBeGreaterThan(880);
  }
  expect((await state(page)).generation).toBe(2);
  await readDeathCard(
    page,
    [
      'Fell on the far bank, past the boom.',
      "The water carried the body back to the gallery's near bank.",
      'It still holds the magnetic spool and worn gear tooth.',
      'Next down the lift: Oren.',
    ],
    'Ines',
  );
  const s = await state(page);
  expect(s.inventory.map((i) => i.defId)).toEqual(['pry-bar']);
  const body = s.bodies[0];
  expect(body).toMatchObject({ roomId: 'gallery', washed: true });
  if (!body) throw new Error('no body');

  await downToGallery(page);
  await walkTo(page, WATCH.x, WATCH.y);
  await walkTo(page, WATCH.x, 150);
  // From the south: the near bank's anchor post stands just west of where it came ashore.
  await walkTo(page, body.x - 30, body.y + 22);
  await walkTo(page, body.x, body.y + 16);
  await pressInteract(page, "Search Ines's body");
  await expect.poll(async () => (await state(page)).inventory.map((i) => i.defId).sort()).toEqual(['pry-bar', 'spool', 'tooth']);
  await reload(page);
  await waitForRoom(page, 'gallery');
  const final = await state(page);
  expect(final.inventory.filter((i) => i.defId === 'spool')).toHaveLength(1);
  expect(final.inventory.filter((i) => i.defId === 'tooth')).toHaveLength(1);
  expect(final.bodies[0]?.items).toEqual([]);
  const e = await explorer(page);
  expect(Math.hypot(e.x - body.x, e.y - body.y)).toBeLessThan(40);
  expect(await prompt(page)).not.toBe("Search Ines's body");
  expect(errors).toEqual([]);
});

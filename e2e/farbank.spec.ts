import { expect, test, type Page } from '@playwright/test';
import {
  BY_FAR_DOOR,
  LIFTS,
  SHOTS,
  TENDER_CARRY_LINE,
  enterFarBank,
  leaveFarBank,
  liftAcross,
  onLedge,
  spoolAcross,
  spoolStowed,
  sweepClearMs,
  walkToLip,
  type Ledge,
} from './farbankRoute';
import { bootWithSave, clickRoom, gallerySave, pressInteract, waitForRoom, walkTo } from './helpers';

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

const salvageSave = () =>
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

async function reloadOn(page: Page, ledge: Ledge): Promise<void> {
  await page.goto('./?skip');
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await waitForRoom(page, 'farbank');
  expect(await onLedge(page)).toBe(ledge);
}

const overlookOpen = (page: Page) => page.evaluate(() => window.__atr?.overlookOpen());

test('salvage: the spool crosses three gaps (the third against the boom), the overlook, the keepsake, and back', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await bootWithSave(page, salvageSave());
  await enterFarBank(page);
  expect(await page.evaluate(() => window.__atr?.companion())).toBeNull();
  await snap(page, 'ledge-a');

  await spoolAcross(page, SHOTS.gap1East);
  await snap(page, 'salvage-gap1');
  await reloadOn(page, 'b');
  await spoolAcross(page, SHOTS.gap2East);
  await snap(page, 'salvage-gap2');
  await reloadOn(page, 'c');

  // Gap 3, the turning boom. First a shot just as it comes round: knocked
  // aside (time lost) or the explorer thrown back (health), never stranded.
  await walkTo(page, 648, 262);
  await walkTo(page, SHOTS.gap3East.stand.x, SHOTS.gap3East.stand.y);
  const before = (await state(page))?.explorer.health ?? 0;
  await expect.poll(async () => (await sweepClearMs(page, SHOTS.gap3East.anchor)) > 1500, { timeout: 15_000, intervals: [30] }).toBe(true);
  await expect.poll(async () => (await sweepClearMs(page, SHOTS.gap3East.anchor)) < 250, { timeout: 15_000, intervals: [20] }).toBe(true);
  await clickRoom(page, SHOTS.gap3East.anchor.x, SHOTS.gap3East.anchor.y - 16, 'right');
  await page.waitForTimeout(250);
  await snap(page, 'salvage-boom');
  await expect.poll(() => spoolStowed(page), { timeout: 10_000 }).toBe(true);
  expect(await onLedge(page)).toBe('c');
  const sfx = await page.evaluate(() => window.__atr?.sfx() ?? []);
  const hurt = ((await state(page))?.explorer.health ?? 0) < before;
  expect(hurt || sfx.includes('clank')).toBe(true);

  // Then across, when the boom has just gone by.
  await spoolAcross(page, SHOTS.gap3East, true);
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
  await expect.poll(() => overlookOpen(page)).toBe(false);
  // Walking back to the lip does not open it again; it can be asked for.
  await walkTo(page, 1000, 300);
  await walkTo(page, 1040, 300, 4);
  await page.waitForTimeout(400);
  expect(await overlookOpen(page)).toBe(false);
  await walkTo(page, 1036, 230, 4);
  await pressInteract(page, 'Look out over the hall');
  await expect.poll(() => overlookOpen(page)).toBe(true);
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  await expect.poll(() => overlookOpen(page)).toBe(false);
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(false);
  // Seen stays seen.
  await reloadOn(page, 'd');
  expect((await state(page))?.flags['overlook.seen']).toBe(true);

  // Back the way they came: all three gaps westbound.
  await spoolAcross(page, SHOTS.gap3West, true);
  await spoolAcross(page, SHOTS.gap2West);
  await spoolAcross(page, SHOTS.gap1West);
  await leaveFarBank(page);
  expect((await state(page))?.inventory.filter((i) => i.defId === 'tooth')).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('alliance: the tender comes along its cable run and carries the explorer over each gap and back', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await bootWithSave(page, allianceSave());
  await enterFarBank(page);
  await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.x).toBe(LIFTS.aEast.x);
  await walkTo(page, LIFTS.aEast.x, 166);
  await snap(page, 'alliance-ledge-a');

  await liftAcross(page, LIFTS.aEast);
  expect(await page.evaluate(() => window.__atr?.tones().filter((t) => t.lineId === 'tender.carry').length)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__atr?.subtitle()?.text)).toBe(TENDER_CARRY_LINE);
  await snap(page, 'alliance-gap1');
  await reloadOn(page, 'b');
  // After a reload the tender is already beside them.
  await expect.poll(async () => (await page.evaluate(() => window.__atr?.companion()))?.x).toBe(LIFTS.bWest.x);

  await liftAcross(page, LIFTS.bEast);
  await snap(page, 'alliance-gap2');
  await reloadOn(page, 'c');
  await liftAcross(page, LIFTS.cEast);
  await snap(page, 'alliance-gap3');
  await reloadOn(page, 'd');

  await walkTo(page, 1010, 360);
  await pressInteract(page, 'Pick up the worn tooth');
  await walkTo(page, 1010, 300);
  await walkToLip(page);
  await page.waitForTimeout(1500);
  await snap(page, 'overlook-alliance');
  await page.keyboard.press('Enter');
  await expect.poll(() => overlookOpen(page)).toBe(false);

  // And back, all the way; it speaks at every lift.
  await liftAcross(page, LIFTS.dWest);
  await liftAcross(page, LIFTS.cWest);
  await liftAcross(page, LIFTS.bWest);
  expect(await page.evaluate(() => window.__atr?.tones().filter((t) => t.lineId === 'tender.carry').length)).toBe(3);
  await leaveFarBank(page);
  expect(errors).toEqual([]);
});

test("the keepsake goes on the rigger's bench once, gets the rigger's word, and is on the end card", async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(
    page,
    gallerySave({
      explorer: { name: 'Ines', x: 112, y: 392, facing: 'right', health: 5, maxHealth: 5 },
      inventory: [
        { uid: 'item-1', defId: 'pry-bar' },
        { uid: 'item-2', defId: 'spool' },
        { uid: 'item-3', defId: 'tooth' },
      ],
      nextUid: 4,
      flags: {
        'taken:camp.pry-bar': true,
        'tender.warned': true,
        'tender.defeated': true,
        'taken:gallery.spool': true,
        'taken:farbank.tooth': true,
        'overlook.seen': true,
      },
      tender: { health: 0 },
      outcome: 'salvage',
    }),
  );
  await walkTo(page, 112, 436);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
  // Delivered on arrival, saved: off the explorer, onto the bench.
  await expect.poll(async () => (await state(page))?.flags['keepsake.home']).toBe(true);
  expect((await state(page))?.inventory.some((i) => i.defId === 'tooth')).toBe(false);
  await expect
    .poll(() => page.evaluate(() => window.__atr?.subtitle()?.text), { timeout: 20_000 })
    .toBe("That's a drive tooth, worn on the loaded side. Whatever turns that is still pulling hard.");
  await walkTo(page, 470, 250);
  await snap(page, 'keepsake-camp');
  // A reload does not deliver it twice or replay the line.
  await page.goto('./?skip');
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await waitForRoom(page, 'camp');
  const s = await state(page);
  expect(s?.inventory.some((i) => i.defId === 'tooth')).toBe(false);
  expect(s?.voicePlayed['rigger.keepsake']).toBe(1);

  // The winch, the bridge, and the end card names it.
  await walkTo(page, 496, 300);
  await walkTo(page, 528, 228);
  await pressInteract(page, 'Mount the spool on the winch');
  await expect.poll(() => page.evaluate(() => window.__atr?.campScene()), { timeout: 10_000 }).toBeNull();
  await walkTo(page, 570, 262);
  await walkTo(page, 570, 226);
  await walkTo(page, 700, 226);
  await page.keyboard.down('d');
  await expect.poll(() => page.evaluate(() => window.__atr?.endCardOpen()), { timeout: 8_000 }).toBe(true);
  await page.keyboard.up('d');
  await expect(page.locator('.end-summary p')).toHaveText([
    'You took the spool. The winch hauled the bridge home, and the road below sank.',
    "The worn gear tooth from the far bank sits on the rigger's bench.",
  ]);
  await snap(page, 'end-card');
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
  await walkTo(page, LIFTS.aEast.x, 166);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__atr?.prompt())).toBeNull();
  await walkTo(page, 240, 200);
  await page.keyboard.down('d');
  await page.waitForTimeout(1200);
  await page.keyboard.up('d');
  expect(await onLedge(page)).toBe('a');
  // A right click does nothing without the spool.
  await clickRoom(page, 408, 184, 'right');
  await page.waitForTimeout(500);
  expect(await onLedge(page)).toBe('a');
  expect(errors).toEqual([]);
});

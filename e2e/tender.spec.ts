import { expect, test, type Page } from '@playwright/test';
import {
  bootWithSave,
  clickRoom,
  explorer,
  gallerySave,
  pressInteract,
  tender,
  waitForRoom,
  waitForTender,
  walkTo,
} from './helpers';

/**
 * The cable tender (PRD step 2), played with real keys and mouse and checked
 * through the read-only window.__atr hook. Set ATR_SCREENSHOTS=<folder> to
 * also save a frame of each beat.
 */
const shots = process.env.ATR_SCREENSHOTS;
/** ATR_VIEWPORT=1024x640 plays the same beats at another size. */
const viewport = process.env.ATR_VIEWPORT?.match(/^(\d+)x(\d+)$/);
if (viewport) test.use({ viewport: { width: Number(viewport[1]), height: Number(viewport[2]) } });
async function snap(page: Page, name: string): Promise<void> {
  if (!shots) return;
  const v = page.viewportSize();
  await page.screenshot({ path: `${shots}/tender-${name}-${v?.width}x${v?.height}.png` });
}

/** Where the explorer can watch the routine from the near bank. */
const WATCH = { x: 300, y: 300 } as const;
/** Just south of the tender, in pry bar reach. */
const BESIDE = { x: 556, y: 274 } as const;
/** Aim point on the tender's body. */
const TENDER_BODY = { x: 556, y: 230 } as const;

const defeatedWithSpool = (x: number, y: number) =>
  gallerySave({
    explorer: { name: 'Ines', x, y, facing: 'right', health: 5, maxHealth: 5 },
    inventory: [
      { uid: 'item-1', defId: 'pry-bar' },
      { uid: 'item-2', defId: 'spool' },
    ],
    nextUid: 3,
    flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true },
    tender: { health: 0 },
  });

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('the tender works its line: the slab is reeled into its lane and can be walked across', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(page, gallerySave());
  const start = await tender(page);
  expect(start).toMatchObject({ mode: 'working', phase: 'adrift', slabWalkable: false });
  expect(start.slab.y).toBeGreaterThan(212 + 40);

  // From the near bank, watch it cast, latch, go taut and reel.
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.spool.phase === 'flying');
  await snap(page, 'routine-cast');
  await waitForTender(page, (t) => t.spool.phase === 'reeling');
  await snap(page, 'routine-reel');
  const held = await waitForTender(page, (t) => t.phase === 'hold');
  expect(held).toMatchObject({ slabWalkable: true, drift: 0, slab: { x: 640, y: 212, w: 96, h: 36 } });
  expect(held.spool.anchorId).toBe('far-anchor-1');
  const sounds = await page.evaluate(() => window.__atr?.sfx() ?? []);
  expect(sounds).toEqual(expect.arrayContaining(['launch', 'taut', 'reel']));

  // Coming close for the first time: its greeting.
  await walkTo(page, 600, 300);
  await walkTo(page, 630, 232);
  await expect
    .poll(() => page.evaluate(() => window.__atr?.subtitle()))
    .toEqual({ speaker: 'tender', text: 'Mind the yellow step. It used to be a little higher.' });

  // Across the slab to the far bank, and back.
  await walkTo(page, 690, 232);
  await snap(page, 'on-slab');
  const across = await walkTo(page, 760, 232);
  expect(across.x).toBeGreaterThan(736);
  const back = await walkTo(page, 620, 232);
  expect(back.x).toBeLessThan(640);
  expect(errors).toEqual([]);
});

test('one warning, then hostility; retreating calms it and its damage stays', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(page, gallerySave());
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);

  // First hit: the threat line, and time to back off. It still holds the road.
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await expect.poll(async () => (await tender(page)).warning).toBe(true);
  await expect
    .poll(() => page.evaluate(() => window.__atr?.subtitle()))
    .toEqual({ speaker: 'tender', text: 'Behind the pier, please. Last time I missed.' });
  await snap(page, 'warning');
  expect(await tender(page)).toMatchObject({ mode: 'working', health: 5, slabWalkable: true });
  expect(await page.evaluate(() => window.__atr?.state().flags['tender.warned'])).toBe(true);

  // Second hit: hostile, and the slab is let go.
  await page.waitForTimeout(450);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await expect.poll(async () => (await tender(page)).mode).toBe('hostile');
  expect((await tender(page)).slabWalkable).toBe(false);
  expect(await page.evaluate(() => window.__atr?.state().tender.health)).toBe(4);

  // Back off out of contact: it reholsters and goes back to holding the road.
  await walkTo(page, 300, 380);
  await waitForTender(page, (t) => t.mode === 'working', 15_000);
  await waitForTender(page, (t) => t.phase === 'hold', 15_000);
  expect((await tender(page)).health).toBe(4);

  // Leaving by the lift and coming back: still working, damage kept.
  await walkTo(page, 112, 380);
  await walkTo(page, 112, 436);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
  await walkTo(page, 496, 430);
  await pressInteract(page, 'Ride the lift down');
  await waitForRoom(page, 'gallery');
  expect(await tender(page)).toMatchObject({ mode: 'working', health: 4, warned: true });
  expect(errors).toEqual([]);
});

test('the fight, by real input: dodge across the marked lane, close in on the rewind', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await bootWithSave(page, gallerySave({ flags: { 'taken:camp.pry-bar': true, 'tender.warned': true } }));
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await expect.poll(async () => (await tender(page)).mode).toBe('hostile');

  const deadline = Date.now() + 100_000;
  let dodgedLaunch = -1;
  let cleanDodges = 0;
  let shotMark = false;
  let shotRewind = false;
  for (;;) {
    const t = await tender(page);
    if (t.mode === 'defeated') break;
    if (Date.now() > deadline) throw new Error(`fight did not end: ${JSON.stringify(t)}`);
    const e = await explorer(page);

    if (t.phase === 'mark' && dodgedLaunch !== t.launches && t.lane) {
      if (!shotMark) {
        await snap(page, 'fight-mark');
        shotMark = true;
      }
      // Roll across the lane: sideways to it.
      const sideways = Math.abs(t.lane.dirY) > Math.abs(t.lane.dirX) ? (e.x > 470 ? 'a' : 'd') : e.y > 300 ? 'w' : 's';
      const hurtsBefore = e.hurts;
      await page.keyboard.down(sideways);
      await page.keyboard.press('Space');
      await page.waitForTimeout(260);
      await page.keyboard.up(sideways);
      dodgedLaunch = t.launches;
      // The launch passes; count it if it missed.
      await waitForTender(page, (s) => s.phase === 'rewind' || s.mode !== 'hostile', 6000);
      if ((await explorer(page)).hurts === hurtsBefore) cleanDodges += 1;
      continue;
    }
    if (t.phase === 'rewind' || t.phase === 'ready' || t.phase === 'brace') {
      if (t.phase === 'rewind' && !shotRewind) {
        await snap(page, 'fight-rewind');
        shotRewind = true;
      }
      if (Math.hypot(e.x - BESIDE.x, e.y - BESIDE.y) > 6) {
        await walkTo(page, BESIDE.x, BESIDE.y, 4);
      }
      await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
      await page.waitForTimeout(380);
      continue;
    }
    await page.waitForTimeout(30);
  }

  expect(cleanDodges).toBeGreaterThan(0);
  await snap(page, 'fight-defeated');
  const state = await page.evaluate(() => window.__atr?.state());
  expect(state?.flags['tender.defeated']).toBe(true);
  expect(state?.tender.health).toBe(0);
  expect(errors).toEqual([]);
});

test('defeat drops the spool; it is named on pickup and survives a reload once', async ({ page }) => {
  const errors = trackErrors(page);
  // Warned already, one hit from going down.
  await bootWithSave(page, gallerySave({ flags: { 'taken:camp.pry-bar': true, 'tender.warned': true }, tender: { health: 1 } }));
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await waitForTender(page, (t) => t.mode === 'defeated');
  await expect.poll(() => page.evaluate(() => window.__atr?.sfx().includes('wreck'))).toBe(true);
  await expect.poll(async () => (await tender(page)).drift).toBe(26);
  expect((await tender(page)).slabWalkable).toBe(false);
  // It went down where it stood and was saved at once.
  expect(await page.evaluate(() => window.__atr?.state().flags['tender.defeated'])).toBe(true);

  // The spool lies where it stood, with no name yet.
  await walkTo(page, 536, 280);
  await snap(page, 'drop');
  await pressInteract(page, 'Pick it up');
  await expect(page.locator('.found-name')).toHaveText('Magnetic spool');
  await expect(page.locator('.found')).toHaveCSS('opacity', '1');
  await expect(page.locator('.carrying')).toHaveText('Pry bar, Magnetic spool');
  await snap(page, 'pickup');
  await expect.poll(() => page.evaluate(() => window.__atr?.prompt())).toBeNull();
  const spools = (s: Awaited<ReturnType<typeof readState>>) => s?.inventory.filter((i) => i.defId === 'spool') ?? [];
  expect(spools(await readState(page))).toHaveLength(1);

  // Reload: still defeated, the slab still sunk, one spool, nothing to pick up.
  await page.reload();
  await page.waitForFunction(() => window.__atr?.ready === true);
  await page.waitForTimeout(350);
  const reloaded = await readState(page);
  expect(spools(reloaded)).toHaveLength(1);
  expect(reloaded?.flags['tender.defeated']).toBe(true);
  expect(await tender(page)).toMatchObject({ mode: 'defeated', slabWalkable: false, drift: 26 });
  await walkTo(page, 536, 280);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__atr?.prompt())).toBeNull();
  expect(errors).toEqual([]);
});

async function readState(page: Page) {
  return page.evaluate(() => window.__atr?.state());
}

test('the spool in hand: crossing the water both ways, and a miss', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(page, defeatedWithSpool(630, 236));
  expect((await tender(page)).slabWalkable).toBe(false);

  // Right click the far anchor's head: it latches and reels the explorer across.
  await clickRoom(page, 784, 220, 'right');
  await expect.poll(() => page.evaluate(() => window.__atr?.spool()?.phase)).toBe('flying');
  await snap(page, 'spool-flying');
  await expect.poll(async () => (await explorer(page)).x, { timeout: 5000 }).toBeGreaterThan(740);
  await expect.poll(() => page.evaluate(() => window.__atr?.spool()?.phase)).toBe('stowed');
  const far = await explorer(page);
  expect(far.x).toBeLessThan(784);
  expect(await page.evaluate(() => window.__atr?.sfx())).toEqual(expect.arrayContaining(['launch', 'taut', 'reel']));

  // And back, to a near anchor.
  await clickRoom(page, 604, 124, 'right');
  await page.waitForTimeout(250);
  await snap(page, 'spool-back');
  await expect.poll(async () => (await explorer(page)).x, { timeout: 5000 }).toBeLessThan(634);
  await expect.poll(() => page.evaluate(() => window.__atr?.spool()?.phase)).toBe('stowed');
  expect(await page.evaluate(() => window.__atr?.spool()?.crossings)).toBe(2);

  // A miss: it flies out, winds back, and the explorer stays put.
  const before = await explorer(page);
  await clickRoom(page, before.x - 150, before.y - 16, 'right');
  await expect.poll(() => page.evaluate(() => window.__atr?.spool()?.launches)).toBe(3);
  await expect.poll(() => page.evaluate(() => window.__atr?.spool()?.phase)).toBe('stowed');
  const after = await explorer(page);
  expect([after.x, after.y]).toEqual([before.x, before.y]);
  expect(errors).toEqual([]);
});

test('at zero health the explorer is put back at the lift, whole, and the tender calms (step 4 hook)', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(
    page,
    gallerySave({
      explorer: { name: 'Ines', x: 112, y: 392, facing: 'right', health: 1, maxHealth: 5 },
      flags: { 'taken:camp.pry-bar': true, 'tender.warned': true },
    }),
  );
  await expect(page.locator('.health .pip:not(.empty)')).toHaveCount(1);
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await expect.poll(async () => (await tender(page)).mode).toBe('hostile');
  // Stand in the lane and take the hit.
  await waitForTender(page, (t) => t.phase === 'launch' || t.phase === 'rewind', 10_000);
  await expect.poll(() => page.evaluate(() => window.__atr?.transitioning()), { timeout: 5000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__atr?.state().explorer.health), { timeout: 5000 }).toBe(5);
  await waitForRoom(page, 'gallery');
  const e = await explorer(page);
  expect([e.x, e.y]).toEqual([112, 392]);
  expect((await tender(page)).mode).toBe('working');
  await expect(page.locator('.health .pip:not(.empty)')).toHaveCount(5);
  expect(errors).toEqual([]);
});

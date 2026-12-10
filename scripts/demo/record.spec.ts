import { test, type Page } from '@playwright/test';
import {
  BY_FAR_DOOR,
  LIFTS,
  SHOTS,
  enterFarBank,
  leaveFarBank,
  liftAcross,
  spoolAcross,
  walkToLip,
} from '../../e2e/farbankRoute';
import { clickRoom, explorer, gallerySave, pressInteract, seedSave, tender, waitForRoom, waitForTender, walkTo } from '../../e2e/helpers';

/**
 * The demo clips, played by real keyboard and mouse input against the built
 * game, saved as WebM (1280x720) in ATR_DEMO_DIR:
 *   salvage.webm   from a fresh save: the fight, the spool, the far bank and
 *                  the overlook, the keepsake home, the winch and the end card
 *   alliance.webm  from a fresh save: the pin, the tender's lifts over the far
 *                  bank, the overlook, the keepsake home and the end card
 *   death.webm     a fall in the fight, the card, the successor at camp, the
 *                  body found and its marker
 */
const DIR = process.env.ATR_DEMO_DIR ?? '';

/**
 * Open the game as a player does: the title screen is shown for a beat, then
 * the button is pressed (New game on a clean browser, Continue over a save).
 */
async function startFromTitle(page: Page, button: 'New game' | 'Continue'): Promise<void> {
  await page.goto('./');
  await page.locator('.title-screen').waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await page.waitForTimeout(2600);
  await page.locator('.title-menu button', { hasText: button }).click();
  await page.locator('.title-screen').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => window.__atr?.sceneRunning() === true);
  await page.waitForTimeout(500);
}

const talkView =(page: Page) => page.evaluate(() => window.__atr?.talk() ?? null);

/** Read the line, then pick a reply by its number key. */
async function reply(page: Page, text: string, readMs = 900): Promise<void> {
  await page.waitForFunction(() => window.__atr?.talk()?.revealed === true);
  await page.waitForTimeout(readMs);
  const t = await talkView(page);
  const i = t?.choices.indexOf(text) ?? -1;
  if (i < 0) throw new Error(`no reply "${text}"`);
  // Walk the focus down to it, so the clip shows the choice being made.
  for (let k = t?.focus ?? 0; k < i; k += 1) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(220);
  }
  await page.keyboard.press('Enter');
}

async function quiet(page: Page, timeout = 8000): Promise<void> {
  await page.waitForFunction(() => window.__atr?.subtitle() === null, null, { timeout });
}

async function save(page: Page, name: string): Promise<void> {
  const video = page.video();
  await page.close();
  await video?.saveAs(`${DIR}/${name}.webm`);
}

async function finish(page: Page, name: string): Promise<void> {
  await page.waitForFunction(() => window.__atr?.endCardOpen() === true);
  await page.waitForTimeout(3500);
  await save(page, name);
}

async function crossBridge(page: Page): Promise<void> {
  await walkTo(page, 570, 262);
  await walkTo(page, 570, 226);
  await walkTo(page, 700, 226);
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.__atr?.endCardOpen() === true, null, { timeout: 5000 }).finally(() => page.keyboard.up('d'));
}

async function downToGallery(page: Page): Promise<void> {
  await walkTo(page, 496, 300);
  await walkTo(page, 496, 444);
  await pressInteract(page, 'Ride the lift down');
  await waitForRoom(page, 'gallery');
}

async function upToCamp(page: Page): Promise<void> {
  await walkTo(page, 112, 300);
  await walkTo(page, 112, 436);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
}

/** The tooth, then the overlook (held a while), then back to play. */
async function keepsakeAndOverlook(page: Page): Promise<void> {
  await walkTo(page, 1010, 360);
  await pressInteract(page, 'Pick up the worn tooth');
  await page.waitForTimeout(1600);
  await walkTo(page, 1010, 300);
  await walkToLip(page);
  await page.waitForTimeout(5500);
  await page.keyboard.press('x');
  await page.waitForTimeout(700);
}

const WATCH = { x: 300, y: 300 } as const;
const BESIDE = { x: 556, y: 274 } as const;
const TENDER_BODY = { x: 556, y: 230 } as const;

/** Hit it once for the warning, again to start the fight. */
async function provoke(page: Page): Promise<void> {
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await page.waitForFunction(() => window.__atr?.tender()?.warning === true);
  await page.waitForTimeout(1800);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  await page.waitForFunction(() => window.__atr?.tender()?.mode === 'hostile');
}

/** The fight by real input: roll across each marked lane, close in on the rewind. */
async function fight(page: Page): Promise<void> {
  let dodgedLaunch = -1;
  const deadline = Date.now() + 120_000;
  for (;;) {
    const t = await tender(page);
    if (t.mode === 'defeated') return;
    if (Date.now() > deadline) throw new Error('the fight did not end');
    const e = await explorer(page);
    if (t.phase === 'mark' && dodgedLaunch !== t.launches && t.lane) {
      const sideways = Math.abs(t.lane.dirY) > Math.abs(t.lane.dirX) ? (e.x > 470 ? 'a' : 'd') : e.y > 300 ? 'w' : 's';
      await page.keyboard.down(sideways);
      await page.keyboard.press('Space');
      await page.waitForTimeout(260);
      await page.keyboard.up(sideways);
      dodgedLaunch = t.launches;
      await waitForTender(page, (s) => s.phase === 'rewind' || s.mode !== 'hostile', 6000);
      continue;
    }
    if (t.phase === 'rewind' || t.phase === 'ready' || t.phase === 'brace') {
      if (Math.hypot(e.x - BESIDE.x, e.y - BESIDE.y) > 6) await walkTo(page, BESIDE.x, BESIDE.y, 4);
      await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
      await page.waitForTimeout(380);
      continue;
    }
    await page.waitForTimeout(30);
  }
}

test('salvage: from a fresh save, the fight, the far bank and the overlook, home with the keepsake', async ({ page }) => {
  test.setTimeout(420_000);
  await startFromTitle(page, 'New game');
  // The pry bar from the crate first: it is what the fight is fought with.
  await walkTo(page, 200, 362);
  await walkTo(page, 256, 362);
  await pressInteract(page, 'Take the pry bar');
  await page.waitForTimeout(900);
  await walkTo(page, 420, 300);
  await downToGallery(page);
  await provoke(page);
  await fight(page);
  await page.waitForTimeout(1200);
  await walkTo(page, 536, 280);
  await pressInteract(page, 'Pick it up');
  await page.waitForTimeout(1800);

  // Over the gallery's water with the spool, to the far bank and its doorway.
  await walkTo(page, 600, 280);
  await walkTo(page, 630, 236);
  await clickRoom(page, 784, 220, 'right');
  await page.waitForFunction(() => (window.__atr?.explorer()?.x ?? 0) > 740 && window.__atr?.spool()?.phase === 'stowed', null, { timeout: 8000 });
  await walkTo(page, BY_FAR_DOOR.x, 200);
  await walkTo(page, BY_FAR_DOOR.x, BY_FAR_DOOR.y);
  await enterFarBank(page);

  await spoolAcross(page, SHOTS.gap1East);
  await walkTo(page, 392, 222);
  await spoolAcross(page, SHOTS.gap2East);
  await walkTo(page, 648, 240);
  await spoolAcross(page, SHOTS.gap3East, true);
  await keepsakeAndOverlook(page);

  await spoolAcross(page, SHOTS.gap3West, true);
  await spoolAcross(page, SHOTS.gap2West);
  await spoolAcross(page, SHOTS.gap1West);
  await leaveFarBank(page);

  // Back over the water to the near bank and up the lift.
  await walkTo(page, 760, 140);
  await clickRoom(page, 604, 124, 'right');
  await page.waitForFunction(() => (window.__atr?.explorer()?.x ?? 999) < 640 && window.__atr?.spool()?.phase === 'stowed', null, { timeout: 8000 });
  await upToCamp(page);
  await page.waitForTimeout(2500);
  await quiet(page, 12_000);
  await walkTo(page, 496, 300);
  await walkTo(page, 528, 228);
  await pressInteract(page, 'Mount the spool on the winch');
  await page.waitForFunction(() => window.__atr?.campScene() === null, null, { timeout: 10_000 });
  await quiet(page);
  await crossBridge(page);
  await finish(page, 'salvage');
});

test('alliance: from a fresh save, the pin, the tender carries the explorer over the far bank, home with the keepsake', async ({ page }) => {
  test.setTimeout(420_000);
  await startFromTitle(page, 'New game');
  await walkTo(page, 420, 290);
  await quiet(page);
  await downToGallery(page);
  await walkTo(page, 112, 300);
  await walkTo(page, 300, 300);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, 332, 160);
  await walkTo(page, 332, 104);
  await pressInteract(page, 'Inspect the pin');
  await page.waitForFunction(() => window.__atr?.talk()?.revealed === true, null, { timeout: 8000 });
  await page.waitForTimeout(2600);
  await page.keyboard.press('Enter');

  await walkTo(page, 332, 268);
  await walkTo(page, 506, 268);
  await quiet(page);
  await pressInteract(page, 'Talk');
  await reply(page, 'Can I have that spool?');
  await reply(page, 'Your counterweight is jammed by a bent pin. I can pull it.', 1500);
  await reply(page, "I'll go to the pin.", 1600);

  await walkTo(page, 332, 268);
  await walkTo(page, 332, 104);
  await waitForTender(page, (t) => t.slackOpen, 20_000);
  await page.waitForTimeout(900);
  await pressInteract(page, 'Pull the pin');
  await waitForTender(page, (t) => t.phase === 'drive', 15_000);
  await page.waitForTimeout(1500);

  // Over the slab, held for good now, and through the far doorway.
  await walkTo(page, 332, 232);
  await walkTo(page, 630, 232);
  await walkTo(page, 760, 232);
  await walkTo(page, BY_FAR_DOOR.x, BY_FAR_DOOR.y);
  await enterFarBank(page);
  await page.waitForTimeout(800);

  await liftAcross(page, LIFTS.aEast);
  await page.waitForTimeout(600);
  await liftAcross(page, LIFTS.bEast);
  await page.waitForTimeout(600);
  await liftAcross(page, LIFTS.cEast);
  await keepsakeAndOverlook(page);
  await liftAcross(page, LIFTS.dWest);
  await liftAcross(page, LIFTS.cWest);
  await liftAcross(page, LIFTS.bWest);
  await leaveFarBank(page);

  await walkTo(page, 760, 232);
  await walkTo(page, 620, 232);
  await walkTo(page, 332, 300);
  await upToCamp(page);
  await page.waitForFunction(() => window.__atr?.campScene() === null, null, { timeout: 8000 });
  await page.waitForTimeout(1000);
  await quiet(page, 15_000);
  await crossBridge(page);
  await finish(page, 'alliance');
});

test('death: a fall in the fight, the card, the successor, and the body found', async ({ page }) => {
  test.setTimeout(240_000);
  // A save in the gallery with one health left: the title offers Continue, so that is pressed.
  await seedSave(
    page,
    gallerySave({
      explorer: { name: 'Ines', x: 112, y: 392, facing: 'right', health: 1, maxHealth: 5 },
      flags: { 'taken:camp.pry-bar': true, 'tender.warned': true },
    }),
  );
  await startFromTitle(page, 'Continue');
  await walkTo(page, WATCH.x, WATCH.y);
  await waitForTender(page, (t) => t.phase === 'hold');
  await walkTo(page, BESIDE.x - 40, BESIDE.y);
  await walkTo(page, BESIDE.x, BESIDE.y);
  await clickRoom(page, TENDER_BODY.x, TENDER_BODY.y);
  // Stand in the lane.
  await page.waitForFunction(() => window.__atr?.deathCardOpen() === true, null, { timeout: 30_000 });
  await page.waitForTimeout(3500);
  await page.keyboard.press('x');
  await page.waitForTimeout(4500);
  await downToGallery(page);
  const body = (await page.evaluate(() => window.__atr?.state().bodies[0])) ?? null;
  if (!body) throw new Error('no body');
  await walkTo(page, WATCH.x, WATCH.y);
  await walkTo(page, body.x - 30, body.y + 10);
  await page.waitForFunction(() => window.__atr?.subtitle()?.text.startsWith('There were two sets') === true, null, { timeout: 25_000 });
  await page.waitForTimeout(1500);
  await walkTo(page, body.x - 14, body.y + 6);
  await pressInteract(page, "Search Ines's body");
  await page.waitForTimeout(4000);
  await save(page, 'death');
});

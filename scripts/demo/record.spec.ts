import { test, type Page } from '@playwright/test';
import { boot, bootWithSave, gallerySave, pressInteract, waitForRoom, waitForTender, walkTo } from '../../e2e/helpers';

/**
 * The demo clips: each ending, from camp to the end card, played by real
 * keyboard input against the built game. Saved as <ending>.webm in ATR_DEMO_DIR.
 */
const DIR = process.env.ATR_DEMO_DIR ?? '';

const talkView = (page: Page) => page.evaluate(() => window.__atr?.talk() ?? null);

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

async function finish(page: Page, name: string): Promise<void> {
  await page.waitForFunction(() => window.__atr?.endCardOpen() === true);
  await page.waitForTimeout(3500);
  const video = page.video();
  await page.close();
  await video?.saveAs(`${DIR}/${name}.webm`);
}

async function crossBridge(page: Page): Promise<void> {
  await walkTo(page, 570, 262);
  await walkTo(page, 570, 226);
  await walkTo(page, 700, 226);
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.__atr?.endCardOpen() === true, null, { timeout: 5000 }).finally(() => page.keyboard.up('d'));
}

test('alliance: from camp, free the counterweight, home across the bridge', async ({ page }) => {
  await boot(page);
  await walkTo(page, 420, 290);
  await quiet(page);
  await walkTo(page, 470, 262);
  await pressInteract(page, 'Talk');
  await reply(page, 'What are you listening for?', 1400);
  await page.waitForFunction(() => window.__atr?.talk()?.revealed === true);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');

  await walkTo(page, 496, 300);
  await walkTo(page, 496, 444);
  await pressInteract(page, 'Ride the lift down');
  await waitForRoom(page, 'gallery');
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

  await walkTo(page, 332, 300);
  await walkTo(page, 112, 300);
  await walkTo(page, 112, 436);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
  await page.waitForFunction(() => window.__atr?.campScene() === null, null, { timeout: 8000 });
  await quiet(page);
  await crossBridge(page);
  await finish(page, 'alliance');
});

test('salvage: from camp with the spool won in the fight, the winch hauls the bridge', async ({ page }) => {
  await bootWithSave(
    page,
    gallerySave({
      roomId: 'camp',
      explorer: { name: 'Ines', x: 496, y: 444, facing: 'up', health: 4, maxHealth: 5 },
      inventory: [
        { uid: 'item-1', defId: 'pry-bar' },
        { uid: 'item-2', defId: 'spool' },
      ],
      nextUid: 3,
      flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true },
      tender: { health: 0 },
    }),
  );
  await page.waitForTimeout(800);
  await walkTo(page, 496, 300);
  await walkTo(page, 528, 228);
  await pressInteract(page, 'Mount the spool on the winch');
  await page.waitForFunction(() => window.__atr?.campScene() === null, null, { timeout: 10_000 });
  await quiet(page);
  await page.waitForTimeout(600);
  await walkTo(page, 470, 262);
  await pressInteract(page, 'Talk');
  await page.waitForFunction(() => window.__atr?.talk()?.revealed === true);
  await page.waitForTimeout(1600);
  await page.keyboard.press('Escape');
  await crossBridge(page);
  await finish(page, 'salvage');
});

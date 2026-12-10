import { test, type Page } from '@playwright/test';
import { boot, gallerySave, seedSave } from '../../e2e/helpers';

/**
 * `pnpm shots`: the screens a person meets first (title, the New game question,
 * the pause menu with its Controls open, camp), saved as PNGs at 1920x1080 and
 * 1024x640 in ATR_SHOTS_DIR. The in-game beats come from the e2e specs run with
 * ATR_SCREENSHOTS and ATR_VIEWPORT (see the header of each spec).
 */
const DIR = process.env.ATR_SHOTS_DIR ?? '';
const SIZES = [
  { width: 1920, height: 1080 },
  { width: 1024, height: 640 },
] as const;

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });
    const snap = (page: Page, name: string) => page.screenshot({ path: `${DIR}/${name}-${size.width}x${size.height}.png` });

    test('title, with and without a saved game', async ({ page }) => {
      await page.goto('./');
      await page.locator('.title-screen').waitFor({ state: 'visible' });
      await page.waitForFunction(() => window.__atr?.ready === true);
      await page.waitForTimeout(500);
      await snap(page, 'title');
    });

    test('title with the New game question', async ({ page }) => {
      await seedSave(page, gallerySave());
      await page.goto('./');
      await page.locator('.title-screen').waitFor({ state: 'visible' });
      await page.waitForFunction(() => window.__atr?.ready === true);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.locator('.confirm').waitFor({ state: 'visible' });
      await page.waitForTimeout(300);
      await snap(page, 'title-confirm');
    });

    test('camp, and the pause menu with Controls open', async ({ page }) => {
      await boot(page);
      await page.waitForTimeout(1500);
      await snap(page, 'camp');
      await page.keyboard.press('Escape');
      await page.locator('.pause').waitFor({ state: 'visible' });
      await page.waitForTimeout(300);
      await snap(page, 'pause');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.locator('.pause-controls').waitFor({ state: 'visible' });
      await page.waitForTimeout(300);
      await snap(page, 'pause-controls');
    });
  });
}

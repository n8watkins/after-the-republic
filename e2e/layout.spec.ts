import { expect, test } from '@playwright/test';
import { boot, clickNearExplorer, pressInteract, waitForRoom, walkTo } from './helpers';

/**
 * The jam's window sizes. The canvas must cover the window with no bars and
 * keep text inside it. Set ATR_SCREENSHOTS=<folder> to also save screenshots
 * of camp and the gallery at each size for a visual check.
 */
const SIZES = [
  [1920, 1080],
  [1366, 768],
  [1024, 640],
  [2560, 1440],
  [3440, 1440],
] as const;

const shots = process.env.ATR_SCREENSHOTS;

async function checkCover(page: import('@playwright/test').Page, w: number, h: number): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  expect(box.x).toBeLessThanOrEqual(0);
  expect(box.y).toBeLessThanOrEqual(0);
  expect(box.x + box.width).toBeGreaterThanOrEqual(w - 0.5);
  expect(box.y + box.height).toBeGreaterThanOrEqual(h - 0.5);
}

async function checkTextInside(page: import('@playwright/test').Page, w: number, h: number): Promise<void> {
  for (const sel of ['.subtitle', '.prompt', '.hint', '.carrying']) {
    const el = page.locator(sel);
    if (!(await el.isVisible())) continue;
    const b = await el.boundingBox();
    if (!b) continue;
    expect(b.x, sel).toBeGreaterThanOrEqual(0);
    expect(b.y, sel).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, sel).toBeLessThanOrEqual(w);
    expect(b.y + b.height, sel).toBeLessThanOrEqual(h);
  }
}

for (const [w, h] of SIZES) {
  test(`fills a ${w}x${h} window and keeps text inside`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await boot(page);
    await checkCover(page, w, h);

    // Camp, with the pry bar prompt and the rigger's subtitle on screen.
    await walkTo(page, 200, 362);
    await walkTo(page, 256, 362);
    await pressInteract(page, 'Take the pry bar');
    await walkTo(page, 420, 362);
    await walkTo(page, 440, 262);
    await expect(page.locator('.subtitle')).toBeVisible();
    await walkTo(page, 470, 256);
    await checkTextInside(page, w, h);
    if (shots) await page.screenshot({ path: `${shots}/camp-${w}x${h}.png` });

    await walkTo(page, 496, 300);
    await walkTo(page, 496, 444);
    await pressInteract(page, 'Ride the lift down');
    await waitForRoom(page, 'gallery');
    // The room title and the controls hint never overlap.
    const title = await page.locator('.room-title').boundingBox();
    const hint = await page.locator('.hint').boundingBox();
    if (title && hint) {
      const apart =
        title.x + title.width <= hint.x ||
        hint.x + hint.width <= title.x ||
        title.y + title.height <= hint.y ||
        hint.y + hint.height <= title.y;
      expect(apart, `title ${JSON.stringify(title)} hint ${JSON.stringify(hint)}`).toBe(true);
    }
    await walkTo(page, 112, 300);
    await walkTo(page, 520, 300);
    await checkTextInside(page, w, h);
    if (shots) await page.screenshot({ path: `${shots}/gallery-${w}x${h}.png` });
    await walkTo(page, 330, 140);
    await clickNearExplorer(page, 60, -16);
    await page.waitForTimeout(90);
    if (shots) await page.screenshot({ path: `${shots}/gallery-north-${w}x${h}.png` });

    // Resizing to another size refits the canvas.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => page.evaluate(() => window.__atr?.viewport()?.height)).toBe(400);
    await checkCover(page, 1280, 800);
  });
}

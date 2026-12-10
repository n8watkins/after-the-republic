import { expect, test, type Page } from '@playwright/test';
import {
  boot,
  bootWithSave,
  clickNearExplorer,
  explorer,
  gallerySave,
  pressInteract,
  seedSave,
  trackErrors,
  waitForRoom,
  walkTo,
} from './helpers';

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

/**
 * The canvas covers the window. Retried, because a resize is applied a frame
 * or two after setViewportSize returns, and the logical view height can be the
 * same before and after (1024x640 and 1280x800 are both 640x400), so waiting
 * on the view size alone does not wait for the refit.
 */
async function checkCover(page: import('@playwright/test').Page, w: number, h: number): Promise<void> {
  await expect(async () => {
    const box = await page.locator('#game canvas').boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.x).toBeLessThanOrEqual(0);
    expect(box.y).toBeLessThanOrEqual(0);
    expect(box.x + box.width).toBeGreaterThanOrEqual(w - 0.5);
    expect(box.y + box.height).toBeGreaterThanOrEqual(h - 0.5);
  }).toPass({ timeout: 10_000 });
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

// ---- Every other screen: the title, the menus, a conversation, the slack cue, the far bank,
// ---- the overlook, the death card and the end card, at each size and after a live resize.

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const contains = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;

async function visibleBoxes(page: Page, selector: string): Promise<Box[]> {
  const boxes: Box[] = [];
  for (const el of await page.locator(selector).all()) {
    if (!(await el.isVisible())) continue;
    const b = await el.boundingBox();
    if (b && b.width > 0 && b.height > 0) boxes.push(b);
  }
  return boxes;
}

/** Everything matching the selectors is on screen: inside the window, nothing clipped or scrolled. */
async function expectInside(page: Page, selectors: string[]): Promise<void> {
  const size = page.viewportSize();
  if (!size) throw new Error('no viewport');
  for (const sel of selectors) {
    const boxes = await visibleBoxes(page, sel);
    expect(boxes.length, `${sel} is shown`).toBeGreaterThan(0);
    for (const b of boxes) {
      expect(b.x, `${sel} left`).toBeGreaterThanOrEqual(-0.5);
      expect(b.y, `${sel} top`).toBeGreaterThanOrEqual(-0.5);
      expect(b.x + b.width, `${sel} right`).toBeLessThanOrEqual(size.width + 0.5);
      expect(b.y + b.height, `${sel} bottom`).toBeLessThanOrEqual(size.height + 0.5);
    }
  }
  const scroll = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
  expect(scroll.w, 'no horizontal scroll').toBeLessThanOrEqual(size.width);
  expect(scroll.h, 'no vertical scroll').toBeLessThanOrEqual(size.height);
  // No text cut off inside its own box.
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#hud *')]
      .filter((el) => el.offsetParent !== null && el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
      .map((el) => `${el.className || el.tagName}: ${el.scrollWidth} > ${el.clientWidth}`),
  );
  expect(clipped, 'text is not clipped').toEqual([]);
}

/** A player's head and feet in window pixels. */
async function explorerOnScreen(page: Page): Promise<{ feet: { x: number; y: number }; head: { x: number; y: number } }> {
  const e = await explorer(page);
  const feet = await page.evaluate(([x, y]) => window.__atr?.roomToClient(x, y) ?? null, [e.x, e.y] as const);
  const head = await page.evaluate(([x, y]) => window.__atr?.roomToClient(x, y - 32) ?? null, [e.x, e.y] as const);
  if (!feet || !head) throw new Error('roomToClient unavailable');
  return { feet, head };
}

async function openMenuTitle(page: Page, withSave: boolean): Promise<void> {
  if (withSave) await seedSave(page, gallerySave());
  await page.goto('./');
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
}

/** A salvage save on the far bank, carrying the pry bar and the spool. */
const farBankSave = (x: number, y: number) =>
  gallerySave({
    roomId: 'farbank',
    explorer: { name: 'Ines', x, y, facing: 'right', health: 5, maxHealth: 5 },
    inventory: [
      { uid: 'item-1', defId: 'pry-bar' },
      { uid: 'item-2', defId: 'spool' },
    ],
    nextUid: 3,
    flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true },
    tender: { health: 0 },
  });

const TALK_SPOT = { x: 506, y: 268 } as const;
const PIN_SPOT = { x: 332, y: 104 } as const;

for (const [w, h] of SIZES) {
  test(`title, pause and the question fit a ${w}x${h} window, and survive a resize`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: w, height: h });
    await openMenuTitle(page, true);
    const title = ['.title-panel', '.title-panel h1', '.title-premise', '.title-menu button', '.title-controls', '.controls-row'];
    await expectInside(page, title);
    await checkCover(page, w, h);
    expect(await page.locator('.title-menu button:visible').allTextContents()).toEqual(['Continue', 'New game', 'Sound: on']);
    if (shots) await page.screenshot({ path: `${shots}/title-${w}x${h}.png` });

    // The question before a saved game is thrown away.
    await page.locator('.title-menu button', { hasText: 'New game' }).click();
    await expect(page.locator('.confirm')).toBeVisible();
    await expectInside(page, ['.confirm-panel', '.confirm-actions button']);
    if (shots) await page.screenshot({ path: `${shots}/confirm-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, ['.confirm-panel', '.confirm-actions button']);
    await page.setViewportSize({ width: w, height: h });
    await page.keyboard.press('Escape');
    await expect(page.locator('.confirm')).toBeHidden();

    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, title);
    await page.setViewportSize({ width: w, height: h });
    await expectInside(page, title);

    // Into the game, then the pause menu with its controls open.
    await page.locator('.title-menu button', { hasText: 'Continue' }).click();
    await expect(page.locator('.title-screen')).toBeHidden();
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause')).toBeVisible();
    await page.locator('.pause button', { hasText: 'Controls' }).click();
    const pause = ['.pause-panel', '.pause-panel button', '.pause-controls', '.pause-controls .controls-row'];
    await expectInside(page, pause);
    if (shots) await page.screenshot({ path: `${shots}/pause-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => page.evaluate(() => window.__atr?.viewport()?.height)).toBe(400);
    await expectInside(page, pause);
    await checkCover(page, 1280, 800);
    expect(errors).toEqual([]);
  });

  test(`a conversation and the slack cue fit a ${w}x${h} window`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await bootWithSave(page, gallerySave({ explorer: { name: 'Ines', x: TALK_SPOT.x, y: TALK_SPOT.y, facing: 'right', health: 5, maxHealth: 5 }, flags: { 'taken:camp.pry-bar': true, 'inspected:counterweight': true } }));
    await expect.poll(() => page.evaluate(() => window.__atr?.subtitle()?.text ?? null), { timeout: 20_000 }).toBeNull();
    await pressInteract(page, 'Talk');
    await expect(page.locator('.talk')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__atr?.talk()?.revealed), { timeout: 15_000 }).toBe(true);
    const talk = ['.talk', '.talk-body', '.talk-portrait', '.talk-choice', '.talk-keys'];
    await expectInside(page, talk);
    // The explorer is still in view, clear of the panel.
    const [panel] = await visibleBoxes(page, '.talk');
    const me = await explorerOnScreen(page);
    if (!panel) throw new Error('no panel');
    expect(contains(panel, me.feet.x, me.feet.y), 'feet clear of the panel').toBe(false);
    expect(contains(panel, me.head.x, me.head.y), 'head clear of the panel').toBe(false);
    expect(me.head.y).toBeGreaterThan(0);
    if (shots) await page.screenshot({ path: `${shots}/conversation-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, talk);
    await page.setViewportSize({ width: w, height: h });

    // Propose freeing the counterweight, then go to the pin for the slack cue.
    const reply = async (text: string) => {
      await expect.poll(() => page.evaluate(() => window.__atr?.talk()?.revealed), { timeout: 15_000 }).toBe(true);
      const choices = (await page.evaluate(() => window.__atr?.talk()?.choices)) ?? [];
      const i = choices.indexOf(text);
      if (i < 0) throw new Error(`no reply "${text}" in ${JSON.stringify(choices)}`);
      await page.keyboard.press(String(i + 1));
    };
    await reply('Your counterweight is jammed by a bent pin. I can pull it.');
    await reply("I'll go to the pin.");
    await expect.poll(() => page.evaluate(() => window.__atr?.talk() ?? null)).toBeNull();
    await walkTo(page, PIN_SPOT.x, TALK_SPOT.y);
    await walkTo(page, PIN_SPOT.x, PIN_SPOT.y);
    await expect.poll(() => page.evaluate(() => window.__atr?.cue()), { timeout: 40_000 }).toBe('Pull the pin');
    await expect(page.locator('.cue')).toBeVisible();
    await expectInside(page, ['.cue', '.cue-text', '.cue-bar']);
    const [cue] = await visibleBoxes(page, '.cue');
    const cueMe = await explorerOnScreen(page);
    if (!cue) throw new Error('no cue');
    expect(contains(cue, cueMe.feet.x, cueMe.feet.y), 'feet clear of the cue').toBe(false);
    expect(contains(cue, cueMe.head.x, cueMe.head.y), 'head clear of the cue').toBe(false);
    for (const b of await visibleBoxes(page, '.subtitle')) expect(overlaps(cue, b), 'cue and subtitle apart').toBe(false);
    if (shots) await page.screenshot({ path: `${shots}/slack-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, ['.cue']);
  });

  test(`the far bank fits a ${w}x${h} window`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await bootWithSave(page, farBankSave(440, 250));
    await checkCover(page, w, h);
    await expectInside(page, ['.hint', '.health', '.carrying']);
    if (shots) await page.screenshot({ path: `${shots}/farbank-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => page.evaluate(() => window.__atr?.viewport()?.height)).toBe(400);
    await checkCover(page, 1280, 800);
    await expectInside(page, ['.hint', '.health', '.carrying']);
  });

  test(`the overlook fits a ${w}x${h} window`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: w, height: h });
    await bootWithSave(page, farBankSave(980, 250));
    await page.keyboard.down('d');
    await expect.poll(() => page.evaluate(() => window.__atr?.overlookOpen()), { timeout: 15_000 }).toBe(true);
    await page.keyboard.up('d');
    await page.waitForTimeout(1700);
    // The explorer is small on the lip, the text clear of them, all inside the window.
    await expectInside(page, ['.overlook-text', '.overlook-text p']);
    const [text] = await visibleBoxes(page, '.overlook-text');
    const scale = Math.max(w / 640, h / 360);
    const lipX = (w - 640 * scale) * 0.35 + 122 * scale;
    const lipY = (h - 360 * scale) * 0.6 + 302 * scale;
    if (!text) throw new Error('no overlook text');
    expect(lipX, 'the figure is in the window').toBeGreaterThan(0);
    expect(lipX, 'the figure is in the window').toBeLessThan(w);
    expect(lipY, 'the figure is in the window').toBeLessThan(h);
    expect(contains(text, lipX, lipY - 20 * scale), 'text clear of the figure').toBe(false);
    if (shots) await page.screenshot({ path: `${shots}/overlook-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, ['.overlook-text']);
    expect(errors).toEqual([]);
  });

  test(`the death card fits a ${w}x${h} window`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    // A successor at camp, and the card for the one who fell.
    await bootWithSave(
      page,
      gallerySave({
        roomId: 'camp',
        explorer: { name: 'Oren', cloak: 'madder', x: 200, y: 248, facing: 'down', health: 5, maxHealth: 5 },
        generation: 2,
        bodies: [
          { id: 'body-1', name: 'Ines', cloak: 'ochre', roomId: 'gallery', x: 300, y: 300, items: [], looted: false, place: 'on the far bank, past the boom', washed: true },
        ],
        flags: { 'taken:camp.pry-bar': true, 'deathcard.due': true },
      }),
    );
    await expect.poll(() => page.evaluate(() => window.__atr?.deathCardOpen()), { timeout: 15_000 }).toBe(true);
    await page.waitForTimeout(1400);
    await expectInside(page, ['.death-panel', '.death-panel h1', '.death-lines p']);
    if (shots) await page.screenshot({ path: `${shots}/death-card-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, ['.death-panel']);
  });

  test(`the end card keeps the fixed bridge in view at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: h });
    await bootWithSave(
      page,
      gallerySave({
        roomId: 'camp',
        explorer: { name: 'Ines', x: 570, y: 226, facing: 'right', health: 5, maxHealth: 5 },
        inventory: [
          { uid: 'item-1', defId: 'pry-bar' },
          { uid: 'item-2', defId: 'spool' },
        ],
        nextUid: 3,
        flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true, 'bridge.fixed': true },
        tender: { health: 0 },
      }),
    );
    await walkTo(page, 690, 226);
    await page.keyboard.down('d');
    await expect.poll(() => page.evaluate(() => window.__atr?.endCardOpen()), { timeout: 15_000 }).toBe(true);
    await page.keyboard.up('d');
    const end = ['.end-panel', '.end-panel h1', '.end-summary p', '.end-credits p', '.end-actions button'];
    await expectInside(page, end);
    expect(await page.locator('.end-credits p').allTextContents()).toEqual([
      'A proof-of-concept demo by Nathan Watkins',
      'Built with Phaser 3',
      'All art and sound in this build are placeholders generated in code.',
    ]);
    // The explorer and the fixed bridge are not under the card.
    const [panel] = await visibleBoxes(page, '.end-panel');
    if (!panel) throw new Error('no end panel');
    const me = await explorerOnScreen(page);
    expect(contains(panel, me.feet.x, me.feet.y), 'feet clear of the card').toBe(false);
    expect(contains(panel, me.head.x, me.head.y), 'head clear of the card').toBe(false);
    for (const x of [608, 656, 704]) {
      const p = await page.evaluate(([bx, by]) => window.__atr?.roomToClient(bx, by) ?? null, [x, 224] as const);
      if (!p) throw new Error('roomToClient unavailable');
      expect(contains(panel, p.x, p.y), `bridge at ${x} clear of the card`).toBe(false);
      expect(p.x, `bridge at ${x} in the window`).toBeGreaterThan(0);
    }
    if (shots) await page.screenshot({ path: `${shots}/end-card-${w}x${h}.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectInside(page, end);
  });
}

test('a high-density screen (device scale factor 2) fills the window and fits the menus', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = trackErrors(page);
  await page.goto('./');
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await expectInside(page, ['.title-panel', '.title-menu button', '.controls-row']);
  await page.locator('.title-menu button', { hasText: 'New game' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
  await page.waitForTimeout(500);
  await checkCover(page, 1366, 768);
  const v = await page.evaluate(() => window.__atr?.viewport());
  // Whole device pixels per game pixel: 2732 / 640 fits 4 (not 2 CSS pixels' worth of a soft 2x).
  expect(v?.deviceZoom).toBe(4);
  // The canvas is a game-pixel backing store drawn at 4 device pixels (2 CSS pixels) each: crisp, covering the window.
  const canvas = await page.evaluate(() => {
    const c = document.querySelector('#game canvas') as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return { w: c.width, h: c.height, cssW: r.width, cssH: r.height };
  });
  expect(canvas.cssW / canvas.w).toBeCloseTo(2, 1);
  expect(canvas.cssH / canvas.h).toBeCloseTo(2, 1);
  expect(canvas.cssW).toBeGreaterThanOrEqual(1366 - 1);
  expect(canvas.cssH).toBeGreaterThanOrEqual(768 - 1);
  await expectInside(page, ['.hint', '.health']);
  if (shots) await page.screenshot({ path: `${shots}/hidpi-1366x768.png` });
  await page.setViewportSize({ width: 1024, height: 640 });
  await expect.poll(() => page.evaluate(() => window.__atr?.viewport()?.deviceZoom)).toBe(3);
  await checkCover(page, 1024, 640);
  await expectInside(page, ['.hint', '.health']);
  expect(errors).toEqual([]);
  await context.close();
});

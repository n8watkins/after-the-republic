import { expect, test, type Page } from '@playwright/test';
import { boot, bootWithSave, explorer, gallerySave, pressInteract, seedSave, trackErrors, waitForRoom, walkTo } from './helpers';

/**
 * The title screen, the pause menu and what the game does when the browser
 * will not keep a save. These load the page without `?new` or `?skip`, as a
 * player does.
 */
const SAVE_KEY = 'after-the-republic.save';
const PREFS_KEY = 'after-the-republic.prefs';

const titleOpen = (page: Page) => page.evaluate(() => window.__atr?.titleOpen());

async function openTitle(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
}

/** The focused element has a visible outline. */
async function focusIsVisible(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    return s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) >= 2;
  });
}

/** The crate's pry bar is reached from the west: the crate itself blocks a straight line from the start. */
async function takePryBar(page: Page): Promise<void> {
  await walkTo(page, 200, 362);
  await walkTo(page, 256, 362);
  await pressInteract(page, 'Take the pry bar');
}

const focusedText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

test('the game opens on a title screen that holds the world still', async ({ page }) => {
  const errors = trackErrors(page);
  const started = Date.now();
  await page.goto('./');
  await expect(page.locator('.title-screen')).toBeVisible({ timeout: 5000 });
  expect(Date.now() - started, 'the title is up within a few seconds even on a slow runner').toBeLessThan(5000);
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await expect(page.locator('.title-screen h1')).toHaveText('After the Republic');
  await expect(page.locator('.title-premise')).not.toBeEmpty();
  // No save yet: no Continue.
  expect(await page.locator('.title-menu button:visible').allTextContents()).toEqual(['New game', 'Sound: on']);
  expect(await page.locator('.controls-row').count()).toBeGreaterThanOrEqual(6);
  expect(await titleOpen(page)).toBe(true);
  expect(await page.evaluate(() => window.__atr?.sceneRunning())).toBe(false);
  // Keys do not move the world behind it.
  const before = await explorer(page);
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  await page.keyboard.up('d');
  expect((await explorer(page)).x).toBe(before.x);
  // Esc does not open a pause menu over the title.
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeHidden();
  expect(errors).toEqual([]);
});

test('keyboard and mouse both work, with a visible focus', async ({ page }) => {
  await openTitle(page);
  expect(await focusedText(page)).toBe('New game');
  expect(await focusIsVisible(page)).toBe(true);
  await page.keyboard.press('ArrowDown');
  expect(await focusedText(page)).toBe('Sound: on');
  expect(await focusIsVisible(page)).toBe(true);
  // S and W move too, and wrap around the two buttons.
  await page.keyboard.press('s');
  expect(await focusedText(page)).toBe('New game');
  await page.keyboard.press('w');
  expect(await focusedText(page)).toBe('Sound: on');
  expect(await focusIsVisible(page)).toBe(true);
  // Space toggles the focused sound button (a native button).
  await page.keyboard.press('Space');
  expect(await focusedText(page)).toBe('Sound: off');
  expect(await page.evaluate(() => window.__atr?.soundOn())).toBe(false);
  // Enter on New game starts (nothing to lose, so no question), by keyboard.
  await page.keyboard.press('ArrowUp');
  expect(await focusedText(page)).toBe('New game');
  await page.keyboard.press('Enter');
  await expect(page.locator('.title-screen')).toBeHidden();
  expect(await titleOpen(page)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.__atr?.sceneRunning())).toBe(true);
  await page.waitForTimeout(400);
  // Taking the pry bar saves the game, so the next visit offers Continue.
  await takePryBar(page);
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).not.toBeNull();

  // The mouse works the same way.
  await openTitle(page);
  await expect(page.locator('.title-menu button', { hasText: 'Continue' })).toBeVisible();
  await page.locator('.title-menu button', { hasText: 'Continue' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
});

test('New game asks before it discards a saved game; Continue goes on from it', async ({ page }) => {
  const errors = trackErrors(page);
  await seedSave(page, gallerySave({ explorer: { name: 'Ines', x: 300, y: 300, facing: 'right', health: 4, maxHealth: 5 } }));
  await openTitle(page);
  expect(await page.locator('.title-menu button:visible').allTextContents()).toEqual(['Continue', 'New game', 'Sound: on']);
  expect(await focusedText(page)).toBe('Continue');

  // Ask, then back out with Esc: nothing is lost, and focus returns to the button.
  await page.keyboard.press('ArrowDown');
  expect(await focusedText(page)).toBe('New game');
  await page.keyboard.press('Enter');
  await expect(page.locator('.confirm')).toBeVisible();
  await expect(page.locator('.confirm [role], .confirm-panel h2')).toHaveText('Start over?');
  expect(await focusedText(page)).toBe('Keep my game');
  expect(await focusIsVisible(page)).toBe(true);
  await page.keyboard.press('ArrowRight');
  expect(await focusedText(page)).toBe('Discard and start over');
  await page.keyboard.press('Escape');
  await expect(page.locator('.confirm')).toBeHidden();
  expect(await focusedText(page)).toBe('New game');
  expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).not.toBeNull();

  // "Keep my game" closes the question too.
  await page.locator('.title-menu button', { hasText: 'New game' }).click();
  await page.locator('.confirm button', { hasText: 'Keep my game' }).click();
  await expect(page.locator('.confirm')).toBeHidden();
  expect(await titleOpen(page)).toBe(true);

  // Continue: the explorer is where the save left them, in the gallery.
  await page.locator('.title-menu button', { hasText: 'Continue' }).click();
  await waitForRoom(page, 'gallery');
  expect(await explorer(page)).toMatchObject({ x: 300, y: 300 });
  expect(await page.evaluate(() => window.__atr?.state().explorer.health)).toBe(4);

  // Quit to the title and start over for real: discarded, at camp, a fresh explorer.
  await page.keyboard.press('Escape');
  await page.locator('.pause button', { hasText: 'Quit to title' }).click();
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.locator('.title-menu button', { hasText: 'New game' }).click();
  await page.locator('.confirm button', { hasText: 'Discard and start over' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__atr?.state().roomId)).toBe('camp');
  expect(await page.evaluate(() => window.__atr?.state().inventory.length)).toBe(0);
  expect(await page.evaluate(() => window.__atr?.state().explorer.health)).toBe(5);
  await expect.poll(() => page.evaluate(() => window.__atr?.sceneRunning())).toBe(true);
  await page.waitForTimeout(400);
  await walkTo(page, 230, 248);
  expect(errors).toEqual([]);
});

test('the pause menu: resume, controls, sound and quit to title', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page);
  await walkTo(page, 230, 248);
  const stood = await explorer(page);

  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeVisible();
  expect(await page.locator('.pause-panel > button').allTextContents()).toEqual(['Resume', 'Controls', 'Sound: on', 'Quit to title']);
  expect(await focusedText(page)).toBe('Resume');
  expect(await focusIsVisible(page)).toBe(true);
  // Arrows move between its buttons; Esc resumes.
  await page.keyboard.press('ArrowDown');
  expect(await focusedText(page)).toBe('Controls');
  await page.keyboard.press('Enter');
  await expect(page.locator('.pause-controls')).toBeVisible();
  expect(await page.locator('.pause-controls .controls-row').count()).toBeGreaterThanOrEqual(6);
  await page.keyboard.press('Enter');
  await expect(page.locator('.pause-controls')).toBeHidden();

  // Sound: off, remembered apart from the save and across a new game.
  await page.locator('.pause button', { hasText: 'Sound: on' }).click();
  await expect(page.locator('.pause button', { hasText: 'Sound: off' })).toBeVisible();
  expect(await page.evaluate(() => window.__atr?.soundOn())).toBe(false);
  expect(await page.evaluate((k) => localStorage.getItem(k), PREFS_KEY)).toBe('{"sound":false}');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__atr?.sceneRunning())).toBe(true);

  // Quit to title: the world is held, Continue is offered, and it resumes where it was.
  await page.keyboard.press('Escape');
  await page.locator('.pause button', { hasText: 'Quit to title' }).click();
  await expect(page.locator('.title-screen')).toBeVisible();
  await expect(page.locator('.pause')).toBeHidden();
  expect(await page.evaluate(() => window.__atr?.sceneRunning())).toBe(false);
  expect(await page.locator('.title-menu button:visible').allTextContents()).toEqual(['Continue', 'New game', 'Sound: off']);
  await page.locator('.title-menu button', { hasText: 'Continue' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__atr?.sceneRunning())).toBe(true);
  expect(await explorer(page)).toMatchObject({ x: stood.x, y: stood.y });
  await page.waitForTimeout(400);
  await walkTo(page, stood.x + 30, stood.y);

  // The choice survives a reload and a new game.
  await openTitle(page);
  await expect(page.locator('.title-menu button', { hasText: 'Sound: off' })).toBeVisible();
  await page.locator('.title-menu button', { hasText: 'New game' }).click();
  await page.locator('.confirm button', { hasText: 'Discard and start over' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
  expect(await page.evaluate(() => window.__atr?.soundOn())).toBe(false);
  expect(await page.evaluate((k) => localStorage.getItem(k), PREFS_KEY)).toBe('{"sound":false}');

  // Muted: a line still shows as a subtitle, with its tone only recorded, never started.
  await page.waitForTimeout(400);
  await walkTo(page, 420, 262);
  await expect.poll(() => page.evaluate(() => window.__atr?.subtitle()?.text)).toBe('Still on the far bank. I can hear the hook.');
  expect(errors).toEqual([]);
});

test('without storage the game still plays, and says once that progress will not be saved', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
  });
  await page.goto('./');
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await expect(page.locator('.title-note')).toHaveText('Progress will not be saved in this browser.');
  expect(await page.locator('.title-menu button:visible').allTextContents()).toEqual(['New game', 'Sound: on']);
  await page.locator('.title-menu button', { hasText: 'New game' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
  // Said on the title, so not again over the game.
  await expect(page.locator('.notice')).toBeHidden();
  await page.waitForTimeout(500);
  await takePryBar(page);
  await expect.poll(() => page.evaluate(() => window.__atr?.state().inventory.map((i) => i.defId))).toEqual(['pry-bar']);
  // A sound choice still works for this visit.
  await page.keyboard.press('Escape');
  await page.locator('.pause button', { hasText: 'Sound: on' }).click();
  await expect(page.locator('.pause button', { hasText: 'Sound: off' })).toBeVisible();
  await page.keyboard.press('Escape');
  // Quit to title still offers Continue from the game under way.
  await page.keyboard.press('Escape');
  await page.locator('.pause button', { hasText: 'Quit to title' }).click();
  await expect(page.locator('.title-menu button', { hasText: 'Continue' })).toBeVisible();
  await page.locator('.title-menu button', { hasText: 'Continue' }).click();
  await expect(page.locator('.title-screen')).toBeHidden();
  expect(errors).toEqual([]);
});

test('with the title skipped and no storage, a notice says it once over the game', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
  });
  await boot(page);
  await expect(page.locator('.notice')).toHaveText('Progress will not be saved in this browser.');
  await takePryBar(page);
  await expect.poll(() => page.evaluate(() => window.__atr?.state().inventory.length)).toBe(1);
  expect(errors).toEqual([]);
});

test('a save that fails later is reported once and play goes on', async ({ page }) => {
  const errors = trackErrors(page);
  await boot(page);
  // The probe at start-up passed; now the browser starts refusing writes.
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
  });
  await takePryBar(page);
  await expect(page.locator('.notice')).toHaveText('Progress will not be saved in this browser.');
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.notice')?.setAttribute('hidden', '');
  });
  // The second failed save does not say it again.
  await walkTo(page, 420, 362);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(page.locator('.notice')).toBeHidden();
  expect(await page.evaluate(() => window.__atr?.state().inventory.length)).toBe(1);
  expect(errors).toEqual([]);
});

test('losing window focus mid-conversation pauses and resumes cleanly', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(page, gallerySave({ explorer: { name: 'Ines', x: 506, y: 268, facing: 'right', health: 5, maxHealth: 5 } }));
  await expect.poll(() => page.evaluate(() => window.__atr?.subtitle()?.text ?? null), { timeout: 20_000 }).toBeNull();
  await pressInteract(page, 'Talk');
  await expect.poll(() => page.evaluate(() => window.__atr?.talk()?.revealed), { timeout: 15_000 }).toBe(true);
  const said = await page.evaluate(() => window.__atr?.talk()?.text);

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.pause')).toBeVisible();
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(true);
  // Keys pressed while stopped do nothing (the conversation does not take them either).
  // (Enter would press the focused Resume button, as it should, so only a choice key is tried.)
  await page.keyboard.press('2');
  expect((await page.evaluate(() => window.__atr?.talk()?.text)) ?? null).toBe(said);
  await page.locator('.pause button', { hasText: 'Resume' }).click();
  await expect(page.locator('.pause')).toBeHidden();
  // Back in the same conversation, which still answers the keyboard.
  expect(await page.evaluate(() => window.__atr?.talk()?.text)).toBe(said);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__atr?.talk() ?? null)).toBeNull();
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(false);
  expect(errors).toEqual([]);
});

test('losing window focus mid-fight pauses the fight and leaves no key stuck', async ({ page }) => {
  const errors = trackErrors(page);
  // Already warned, so one blow turns the tender on the explorer (a slow runner cannot miss a warning window).
  await bootWithSave(
    page,
    gallerySave({
      explorer: { name: 'Ines', x: 556, y: 274, facing: 'up', health: 5, maxHealth: 5 },
      flags: { 'taken:camp.pry-bar': true, 'tender.warned': true },
    }),
  );
  await expect.poll(() => page.evaluate(() => window.__atr?.tender()?.phase), { timeout: 20_000 }).toBe('hold');
  const hit = async () => {
    const p = await page.evaluate(() => window.__atr?.roomToClient(556, 230) ?? null);
    if (!p) throw new Error('roomToClient unavailable');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
  };
  await hit();
  await expect.poll(() => page.evaluate(() => window.__atr?.tender()?.mode), { timeout: 15_000 }).toBe('hostile');

  // Hold a key away from it, lose focus, let go of the key while stopped.
  await page.keyboard.down('a');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.pause')).toBeVisible();
  const frozen = await explorer(page);
  const phase = await page.evaluate(() => window.__atr?.tender()?.phase);
  await page.waitForTimeout(500);
  expect(await explorer(page)).toMatchObject({ x: frozen.x, y: frozen.y });
  expect(await page.evaluate(() => window.__atr?.tender()?.phase)).toBe(phase);
  await page.keyboard.up('a');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__atr?.sceneRunning())).toBe(true);

  // Nothing is held: the explorer stands where it was and does not drift.
  const resumed = await explorer(page);
  await page.waitForTimeout(400);
  const later = await explorer(page);
  expect(Math.hypot(later.x - resumed.x, later.y - resumed.y)).toBeLessThan(1);
  expect(later.moving).toBe(false);
  expect(errors).toEqual([]);
});

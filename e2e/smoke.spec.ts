import { expect, test } from '@playwright/test';
import { boot, clickNearExplorer, explorer, pressInteract, pushUntilBlocked, room, waitForRoom, walkTo } from './helpers';

test('camp to gallery and back: pickup, voice line, lift, collision, dodge, swing', async ({ page }) => {
  const foreignRequests: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol !== 'data:') foreignRequests.push(r.url());
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await boot(page);
  expect(await room(page)).toBe('camp');

  // Pick up the pry bar from the crate.
  await walkTo(page, 200, 362);
  await walkTo(page, 256, 362);
  await pressInteract(page, 'Take the pry bar');
  await expect.poll(() => page.evaluate(() => window.__atr?.state().inventory.map((i) => i.defId))).toEqual(['pry-bar']);
  await expect(page.locator('.carrying')).toHaveText('Pry bar');

  // Walk up to the rigger: one line, as a subtitle with a tone.
  await walkTo(page, 420, 362);
  await walkTo(page, 420, 280);
  await expect
    .poll(() => page.evaluate(() => window.__atr?.subtitle()))
    .toEqual({ speaker: 'rigger', text: 'Still on the far bank. I can hear the hook.' });
  await expect(page.locator('.subtitle')).toBeVisible();
  await expect(page.locator('.subtitle .line')).toHaveText('Still on the far bank. I can hear the hook.');
  expect(await page.evaluate(() => window.__atr?.tones())).toEqual([
    { lineId: 'rigger.hear-the-hook', speaker: 'rigger', kind: 'tone' },
  ]);

  // Ride the lift down.
  await walkTo(page, 496, 300);
  await walkTo(page, 496, 444);
  await pressInteract(page, 'Ride the lift down');
  await waitForRoom(page, 'gallery');
  const arrived = await explorer(page);
  expect([arrived.x, arrived.y]).toEqual([112, 392]);

  // The water channel blocks the way east.
  await walkTo(page, 112, 300);
  const atWater = await pushUntilBlocked(page, 'right');
  expect(atWater.x).toBeGreaterThan(620);
  expect(atWater.x).toBeLessThanOrEqual(634);

  // The north wall blocks the way up.
  const atWall = await pushUntilBlocked(page, 'up');
  expect(atWall.y).toBeGreaterThanOrEqual(102);
  expect(atWall.y).toBeLessThan(106);

  // Dodge west with Space while holding A: covers far more ground than walking.
  await walkTo(page, 560, 200);
  const before = await explorer(page);
  await page.keyboard.down('a');
  await page.keyboard.press('Space');
  const during = await explorer(page);
  await page.waitForTimeout(240);
  await page.keyboard.up('a');
  const after = await explorer(page);
  expect(after.dodges).toBe(before.dodges + 1);
  expect(during.invulnerable || during.dodging || after.dodges > before.dodges).toBe(true);
  expect(before.x - after.x).toBeGreaterThan(60);

  // Dodging cannot cross the water either.
  await page.keyboard.down('d');
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(700);
  }
  await page.keyboard.up('d');
  expect((await explorer(page)).x).toBeLessThanOrEqual(634);

  // Swing the pry bar toward the mouse: east, then west.
  await page.waitForTimeout(400);
  await clickNearExplorer(page, 80, -16);
  await expect.poll(async () => (await explorer(page)).attacks).toBe(1);
  expect(Math.abs((await explorer(page)).lastAttackAngle ?? 99)).toBeLessThan(0.1);
  expect((await explorer(page)).facing).toBe('right');
  await page.waitForTimeout(450);
  await clickNearExplorer(page, 0, 80);
  await expect.poll(async () => (await explorer(page)).attacks).toBe(2);
  const swing = await explorer(page);
  expect(Math.abs((swing.lastAttackAngle ?? 99) - Math.PI / 2)).toBeLessThan(0.1);
  expect(swing.facing).toBe('down');

  // Back up the lift.
  await walkTo(page, 400, 200);
  await walkTo(page, 112, 200);
  await walkTo(page, 112, 444);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
  const home = await explorer(page);
  expect([home.x, home.y]).toEqual([496, 384]);

  // The trip was saved: a reload restores camp with the pry bar, once.
  await page.goto('./?skip');
  await page.waitForFunction(() => window.__atr?.ready === true);
  const reloaded = await page.evaluate(() => window.__atr?.state());
  expect(reloaded?.roomId).toBe('camp');
  expect(reloaded?.inventory.map((i) => i.defId)).toEqual(['pry-bar']);

  expect(foreignRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('Esc pauses and resumes; paused input does not move the explorer', async ({ page }) => {
  await boot(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeVisible();
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(true);
  const before = await explorer(page);
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  await page.keyboard.up('d');
  expect((await explorer(page)).x).toBe(before.x);
  expect(await page.evaluate(() => window.__atr?.sceneRunning())).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeHidden();
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(false);
  expect(await page.evaluate(() => window.__atr?.sceneRunning())).toBe(true);
  await walkTo(page, before.x + 30, before.y);
});

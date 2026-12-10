import { expect, test, type Page } from '@playwright/test';
import {
  boot,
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
 * Step 3, played by real input: conversation, the peaceful route, the two
 * endings at camp and the end card. Set ATR_SCREENSHOTS=<folder> to save a
 * frame of each beat, and ATR_VIEWPORT=1024x640 to play at another size.
 */
/*
 * Waits on voice lines are generous: frames are capped at 50 ms of game
 * time, so on a slow CI runner (10 fps or so) game time runs at half speed.
 */
const shots = process.env.ATR_SCREENSHOTS;
const viewport = process.env.ATR_VIEWPORT?.match(/^(\d+)x(\d+)$/);
if (viewport) test.use({ viewport: { width: Number(viewport[1]), height: Number(viewport[2]) } });

async function snap(page: Page, name: string): Promise<void> {
  if (!shots) return;
  const v = page.viewportSize();
  await page.screenshot({ path: `${shots}/loop-${name}-${v?.width}x${v?.height}.png` });
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const talk = (page: Page) => page.evaluate(() => window.__atr?.talk() ?? null);
const state = (page: Page) => page.evaluate(() => window.__atr?.state());
const subtitle = (page: Page) => page.evaluate(() => window.__atr?.subtitle()?.text ?? null);

/** Load the page again from the game's own save (never `?new`, which starts over). */
async function reload(page: Page): Promise<void> {
  await page.goto('./?skip');
  await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
  await page.waitForTimeout(350);
}

/** Wait for the line to finish typing, then pick a reply by its text with the number key. */
async function reply(page: Page, text: string): Promise<void> {
  await expect.poll(async () => (await talk(page))?.revealed, { timeout: 10_000 }).toBe(true);
  const t = await talk(page);
  const i = t?.choices.indexOf(text) ?? -1;
  if (i < 0) throw new Error(`no reply "${text}" in ${JSON.stringify(t?.choices)}`);
  await page.keyboard.press(String(i + 1));
}

/** Where the explorer talks to the tender from, west of its bay. */
const TALK_SPOT = { x: 506, y: 268 } as const;
/** At the counterweight's pin, below the alcove. */
const PIN_SPOT = { x: 332, y: 104 } as const;

/** Over the fixed bridge onto the far shore, until the end card stops the world. */
async function crossToFarShore(page: Page): Promise<void> {
  await walkTo(page, 570, 226);
  await walkTo(page, 700, 226);
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.__atr?.endCardOpen() === true, null, { timeout: 10_000 }).finally(() => page.keyboard.up('d'));
}

async function walkToTender(page: Page): Promise<void> {
  const e = await explorer(page);
  if (e.y < 200) await walkTo(page, e.x, TALK_SPOT.y);
  await walkTo(page, TALK_SPOT.x, TALK_SPOT.y);
}

async function walkToPin(page: Page): Promise<void> {
  const e = await explorer(page);
  if (e.y > 150) await walkTo(page, PIN_SPOT.x, e.y);
  await walkTo(page, PIN_SPOT.x, PIN_SPOT.y);
}

test('conversation by keyboard only: open, choose, skip, Esc; the routine pauses and movement resumes', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(page, gallerySave({ explorer: { name: 'Ines', x: 300, y: 300, facing: 'right', health: 5, maxHealth: 5 } }));
  // Mid-cast, so a paused routine is visible in the numbers.
  await waitForTender(page, (t) => t.spool.phase === 'flying' || t.spool.phase === 'reeling');
  await walkToTender(page);
  // Let the first greeting play out, then talk.
  await expect.poll(() => subtitle(page), { timeout: 16_000 }).toBeNull();
  await pressInteract(page, 'Talk');
  await expect.poll(async () => (await talk(page))?.id).toBe('tender');
  const opened = await talk(page);
  expect(opened).toMatchObject({ speaker: 'tender', mood: 'attentive', text: 'Go on. I am listening.', focus: 0 });
  expect(opened?.choices).toEqual(['Can I have that spool?', 'What are you doing?', 'I need the spool anyway.', 'Leave.']);
  await expect(page.locator('.talk')).toBeVisible();
  await expect(page.locator('.talk-portrait')).toBeVisible();
  // The bottom prompt makes way for the panel.
  await expect(page.locator('.hud-bottom')).toBeHidden();

  // The tender's routine holds still while a choice is open.
  const before = await tender(page);
  const at = await explorer(page);
  await page.waitForTimeout(800);
  const still = await tender(page);
  expect([still.phase, still.spool.phase, still.spool.x, still.spool.y, still.drift]).toEqual([
    before.phase,
    before.spool.phase,
    before.spool.x,
    before.spool.y,
    before.drift,
  ]);

  // Arrows move the focus (with a readable focus state); W and S do too and never move the explorer.
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await talk(page))?.focus).toBe(1);
  await expect(page.locator('.talk-choice.is-focus')).toHaveText(/What are you doing\?/);
  await page.keyboard.press('s');
  await page.keyboard.press('w');
  expect((await talk(page))?.focus).toBe(1);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await talk(page))?.text).toMatch(/slab is the road/);
  // A line can be skipped: Enter shows all of it at once.
  expect((await talk(page))?.revealed).toBe(false);
  await page.keyboard.press('Enter');
  expect((await talk(page))?.revealed).toBe(true);
  await snap(page, 'talk-tender');

  // Number keys pick directly.
  await page.keyboard.press('1');
  await expect.poll(async () => (await talk(page))?.text).toBe('You can have it when someone else holds the road.');
  expect(await page.evaluate(() => window.__atr?.state().voicePlayed['tender.ask-spool'])).toBe(1);

  // Esc closes it; the explorer never moved, and moves the instant it closes.
  await page.keyboard.press('Escape');
  await expect.poll(() => talk(page)).toBeNull();
  expect(await page.evaluate(() => window.__atr?.paused())).toBe(false);
  const after = await explorer(page);
  expect([after.x, after.y]).toEqual([at.x, at.y]);
  await page.keyboard.down('a');
  await page.waitForTimeout(250);
  await page.keyboard.up('a');
  expect((await explorer(page)).x).toBeLessThan(at.x - 10);

  // "I need the spool anyway": the warning, and the conversation closes.
  await walkTo(page, TALK_SPOT.x, TALK_SPOT.y);
  await pressInteract(page, 'Talk');
  await reply(page, 'I need the spool anyway.');
  await expect.poll(() => talk(page)).toBeNull();
  await expect.poll(() => subtitle(page)).toBe('Behind the pier, please. Last time I missed.');
  expect(await tender(page)).toMatchObject({ warning: true, mode: 'working', health: 6 });
  expect((await state(page))?.flags['tender.warned']).toBe(true);
  // No talking while it warns.
  await expect.poll(() => page.evaluate(() => window.__atr?.prompt())).toBeNull();
  expect(errors).toEqual([]);
});

test('the alliance route from camp to the end card, with reloads along the way', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await boot(page);

  // The rigger, with a portrait; a reply picked with the mouse.
  await walkTo(page, 420, 290);
  await expect.poll(() => subtitle(page)).toBe('Still on the far bank. I can hear the hook.');
  await walkTo(page, 470, 262);
  await pressInteract(page, 'Talk');
  await expect.poll(async () => (await talk(page))?.id).toBe('rigger');
  expect(await talk(page)).toMatchObject({ text: "Span's too heavy to haul by hand. We need something stronger on the line." });
  await expect(page.locator('.talk-portrait')).toHaveAttribute('alt', 'The rigger');
  await expect.poll(async () => (await talk(page))?.revealed).toBe(true);
  await snap(page, 'talk-rigger');
  await page.locator('.talk-choice', { hasText: 'What are you listening for?' }).click();
  await expect.poll(async () => (await talk(page))?.text).toMatch(/^Tension\./);
  await page.keyboard.press('Escape');
  await expect.poll(() => talk(page)).toBeNull();

  // Down to the gallery; watch the tender hold the road.
  await walkTo(page, 496, 300);
  await walkTo(page, 496, 444);
  await pressInteract(page, 'Ride the lift down');
  await waitForRoom(page, 'gallery');
  await walkTo(page, 112, 300);
  await walkTo(page, 300, 300);
  await waitForTender(page, (t) => t.phase === 'hold');

  // Talk before investigating: no proposal yet.
  await walkToTender(page);
  await expect.poll(() => subtitle(page), { timeout: 16_000 }).toBeNull();
  await pressInteract(page, 'Talk');
  await reply(page, 'What are you doing?');
  await reply(page, 'Leave.');
  await expect.poll(() => talk(page)).toBeNull();

  // Follow the cable to the counterweight and inspect the pin.
  await walkToPin(page);
  await pressInteract(page, 'Inspect the pin');
  await expect.poll(async () => (await talk(page))?.id).toBe('note.pin');
  expect((await talk(page))?.text).toMatch(/scrapes in the paint run straight down/);
  await expect.poll(async () => (await talk(page))?.revealed, { timeout: 16_000 }).toBe(true);
  await snap(page, 'note-pin');
  await page.keyboard.press('Enter');
  await expect.poll(() => talk(page)).toBeNull();
  expect((await state(page))?.flags['inspected:counterweight']).toBe(true);
  const stood = await explorer(page);

  // Reload: the inspection is remembered, and the explorer is where they stood.
  await reload(page);
  expect((await state(page))?.flags['inspected:counterweight']).toBe(true);
  const back = await explorer(page);
  expect(Math.hypot(back.x - stood.x, back.y - stood.y)).toBeLessThan(1);

  // Propose freeing the counterweight.
  await walkToTender(page);
  await pressInteract(page, 'Talk');
  await reply(page, 'Your counterweight is jammed by a bent pin. I can pull it.');
  await expect.poll(async () => (await talk(page))?.text).toBe('You found the pin? Good. When I say slack, pull.');
  await reply(page, "I'll go to the pin.");
  await expect.poll(() => talk(page)).toBeNull();
  expect((await tender(page)).offered).toBe(true);

  // At the pin: the slack interval comes, with the line, a slack cable and a cue. Miss the first one.
  await walkToPin(page);
  await waitForTender(page, (t) => t.slackOpen, 20_000);
  await expect.poll(() => page.evaluate(() => window.__atr?.cue())).toBe('Pull the pin');
  await expect.poll(() => subtitle(page)).toBe('Now. Easy ... there.');
  expect(await page.evaluate(() => window.__atr?.prompt())).toBe('Pull the pin');
  await snap(page, 'slack');
  await waitForTender(page, (t) => !t.slackOpen, 8000);
  await expect.poll(() => subtitle(page), { timeout: 12_000 }).toBe('Taking it back up. Again, when I say.');
  expect(await page.evaluate(() => window.__atr?.cue())).toBeNull();
  expect((await tender(page)).mode).toBe('working');

  // It offers again; pull this time.
  await waitForTender(page, (t) => t.slackOpen && t.slackOffers === 2, 20_000);
  await page.waitForTimeout(400);
  await pressInteract(page, 'Pull the pin');
  await expect.poll(async () => (await state(page))?.outcome).toBe('alliance');
  await expect.poll(() => subtitle(page), { timeout: 12_000 }).toBe('There. The weight holds the road now. My line can go to the surface.');
  await page.waitForTimeout(600);
  await snap(page, 'pin-pulled');
  const allied = await waitForTender(page, (t) => t.phase === 'drive', 15_000);
  expect(allied).toMatchObject({ mode: 'allied', slabHeld: true, slabWalkable: true, health: 6 });
  expect(allied.spool.anchorId).toBe('surface-line');
  await snap(page, 'alliance-gallery');

  // Reload: the alliance holds, the tender is on the surface line.
  await reload(page);
  expect(await tender(page)).toMatchObject({ mode: 'allied', phase: 'drive', slabWalkable: true });
  // Talking to it now.
  await walkToTender(page);
  await pressInteract(page, 'Talk');
  await expect.poll(async () => (await talk(page))?.text).toBe('The road holds itself now. I pull for the surface.');
  await page.keyboard.press('Escape');

  // Home: the bridge is drawn into place from below; the rigger feels it.
  await walkTo(page, 300, 300);
  await walkTo(page, 112, 300);
  await walkTo(page, 112, 436);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
  expect(await page.evaluate(() => window.__atr?.campScene())).toBe('alliance');
  expect((await state(page))?.flags['bridge.fixed']).toBe(true);
  await page.waitForTimeout(1400);
  await snap(page, 'camp-alliance-haul');
  // Reload in the middle of it: no second haul, the line still plays once.
  await reload(page);
  expect(await page.evaluate(() => window.__atr?.campScene())).toBeNull();
  await expect.poll(async () => (await state(page))?.voicePlayed['rigger.alliance-return'], { timeout: 16_000 }).toBe(1);
  await expect.poll(() => subtitle(page), { timeout: 16_000 }).toBeNull();
  await snap(page, 'camp-alliance');

  // The rigger's ordinary greeting has changed.
  await walkTo(page, 420, 340);
  await walkTo(page, 420, 290);
  await expect.poll(() => subtitle(page), { timeout: 10_000 }).toBe('Still pulling back, now and then. Like someone saying hello.');

  // Across the bridge: the end card, once.
  await walkTo(page, 570, 290);
  await crossToFarShore(page);
  await expect(page.locator('.end-summary')).toHaveText('You freed the counterweight. The tender pulls the bridge from below.');
  await expect(page.locator('.end-card button:focus')).toHaveText('Keep exploring');
  await snap(page, 'end-card');
  expect((await state(page))?.flags['endcard.seen']).toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__atr?.endCardOpen())).toBe(false);
  // Play continues; crossing again does not bring it back.
  await walkTo(page, 680, 226);
  await walkTo(page, 760, 226);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__atr?.endCardOpen())).toBe(false);
  expect(errors).toEqual([]);
});

const defeatedWithSpool = gallerySave({
  explorer: { name: 'Ines', x: 112, y: 392, facing: 'right', health: 5, maxHealth: 5 },
  inventory: [
    { uid: 'item-1', defId: 'pry-bar' },
    { uid: 'item-2', defId: 'spool' },
  ],
  nextUid: 3,
  flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true },
  tender: { health: 0 },
});

test('the salvage route from a post-fight save to the end card, with a reload mid-haul', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await bootWithSave(page, defeatedWithSpool);
  expect((await state(page))?.outcome).toBe('salvage');
  // No talking to a wreck, and no proposal.
  expect((await tender(page)).mode).toBe('defeated');
  await walkTo(page, 112, 436);
  await pressInteract(page, 'Ride the lift up');
  await waitForRoom(page, 'camp');
  expect(await page.evaluate(() => window.__atr?.campScene())).toBeNull();

  // At the winch with the spool carried: mount it.
  await walkTo(page, 496, 300);
  await walkTo(page, 528, 228);
  await pressInteract(page, 'Mount the spool on the winch');
  await expect.poll(() => page.evaluate(() => window.__atr?.campScene())).toBe('salvage');
  expect((await state(page))?.flags['bridge.fixed']).toBe(true);
  // Locked in place while it hauls.
  const at = await explorer(page);
  await page.keyboard.down('s');
  await page.waitForTimeout(300);
  await page.keyboard.up('s');
  expect((await explorer(page)).y).toBe(at.y);
  await page.waitForTimeout(1200);
  await snap(page, 'camp-salvage-haul');
  await expect.poll(() => subtitle(page), { timeout: 10_000 }).toBe("That'll hold. Where'd you find a spool with a coat of fresh paint?");

  // Reload mid-haul: the bridge is in place, one spool, nothing to mount, the line once.
  await reload(page);
  const s = await state(page);
  expect(s?.inventory.filter((i) => i.defId === 'spool')).toHaveLength(1);
  expect(s?.flags['bridge.fixed']).toBe(true);
  expect(await page.evaluate(() => window.__atr?.campScene())).toBeNull();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__atr?.prompt())).not.toBe('Mount the spool on the winch');
  expect((await state(page))?.voicePlayed['rigger.salvage-return']).toBe(1);
  await expect.poll(() => subtitle(page), { timeout: 16_000 }).toBeNull();
  await snap(page, 'camp-salvage');

  // The rigger's greeting has changed.
  await walkTo(page, 470, 262);
  await pressInteract(page, 'Talk');
  await expect.poll(async () => (await talk(page))?.text).toBe('Bridge holds. That winch never pulled like that before.');
  await page.keyboard.press('Escape');

  // The spool still works.
  expect(await page.evaluate(() => window.__atr?.state().inventory.map((i) => i.defId))).toEqual(['pry-bar', 'spool']);

  // Across: the end card, then a new game from it by keyboard.
  await walkTo(page, 570, 262);
  await crossToFarShore(page);
  await expect(page.locator('.end-summary')).toHaveText('You took the spool. The winch hauled the bridge home, and the road below sank.');
  await snap(page, 'end-card-salvage');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.end-card button:focus')).toHaveText('New game');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page))?.outcome).toBe('none');
  expect((await state(page))?.inventory).toEqual([]);
  expect((await state(page))?.roomId).toBe('camp');
  expect(await page.evaluate(() => window.__atr?.endCardOpen())).toBe(false);
  expect(errors).toEqual([]);
});

test('after the alliance a pry bar hit gets a mild word, never a fight', async ({ page }) => {
  const errors = trackErrors(page);
  await bootWithSave(
    page,
    gallerySave({
      explorer: { name: 'Ines', x: 556, y: 274, facing: 'up', health: 5, maxHealth: 5 },
      flags: { 'taken:camp.pry-bar': true, 'inspected:counterweight': true, 'counterweight.proposed': true },
      outcome: 'alliance',
    }),
  );
  expect(await tender(page)).toMatchObject({ mode: 'allied', slabWalkable: true });
  await clickRoom(page, 556, 230);
  await expect.poll(() => subtitle(page)).toBe('Easy. That plate is new.');
  await page.waitForTimeout(500);
  await clickRoom(page, 556, 230);
  await page.waitForTimeout(500);
  expect(await tender(page)).toMatchObject({ mode: 'allied', health: 6, warning: false });
  expect((await tender(page)).nudges).toBeGreaterThanOrEqual(2);
  expect((await state(page))?.flags['tender.warned']).toBeUndefined();
  // Still walkable across the held slab.
  await walkTo(page, 630, 232);
  const across = await walkTo(page, 760, 232);
  expect(across.x).toBeGreaterThan(736);
  expect(errors).toEqual([]);
});

/**
 * `pnpm perf`: builds the game and measures it in headless Chromium at
 * 1920x1080 against the built bundle:
 *   - time from navigation to the title screen, and to the first playable frame
 *   - median and 1st percentile frame rate during the tender fight and on the far bank
 *   - JS heap after playing both (garbage collected first)
 *   - total size of dist/
 * The numbers are printed as a table and as JSON. ATR_PERF_PORT picks the port.
 *
 * Headless Chromium here draws with a software renderer (SwiftShader), which is
 * slower than a real GPU: frame rates measured this way understate what a
 * player's machine does. Frame times come from requestAnimationFrame deltas.
 */
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CHROMIUM_ARGS } from '../../chromiumArgs.ts';

const PORT = Number(process.env.ATR_PERF_PORT ?? 5253);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAMPLE_MS = 20_000;
const TARGETS = { dist: 50 * 1024 * 1024, playableMs: 10_000, fpsMedian: 45, heap: 1.2 * 1024 ** 3 };

function dirSize(dir) {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    total += s.isDirectory() ? dirSize(p) : s.size;
  }
  return total;
}

function saveFor(state) {
  const ex = { cloak: 'ochre', ...state.explorer };
  const flags = state.flags ?? {};
  const full = { outcome: flags['tender.defeated'] ? 'salvage' : 'none', generation: 1, bodies: [], ...state, explorer: ex };
  return JSON.stringify({ version: 4, savedAt: '2026-12-10T00:00:00.000Z', state: full });
}

const FIGHT_SAVE = saveFor({
  roomId: 'gallery',
  // Plenty of health, so a hit in the middle of a sample does not end it.
  explorer: { name: 'Ines', x: 556, y: 274, facing: 'up', health: 99, maxHealth: 99 },
  inventory: [{ uid: 'item-1', defId: 'pry-bar' }],
  equipped: 'item-1',
  flags: { 'taken:camp.pry-bar': true },
  voicePlayed: {},
  nextUid: 2,
  tender: { health: 6 },
});

const FARBANK_SAVE = saveFor({
  roomId: 'gallery',
  explorer: { name: 'Ines', x: 832, y: 150, facing: 'up', health: 99, maxHealth: 99 },
  inventory: [
    { uid: 'item-1', defId: 'pry-bar' },
    { uid: 'item-2', defId: 'spool' },
  ],
  equipped: 'item-1',
  flags: { 'taken:camp.pry-bar': true, 'tender.warned': true, 'tender.defeated': true, 'taken:gallery.spool': true },
  voicePlayed: {},
  nextUid: 3,
  tender: { health: 0 },
  outcome: 'salvage',
});

/** Start recording frame deltas in the page; returns a function-name pair used by stop. */
const startSampler = (page) =>
  page.evaluate(() => {
    const w = window;
    w.__perf = { deltas: [], on: true, last: performance.now() };
    const tick = (now) => {
      if (!w.__perf.on) return;
      w.__perf.deltas.push(now - w.__perf.last);
      w.__perf.last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

const stopSampler = (page) =>
  page.evaluate(() => {
    window.__perf.on = false;
    return window.__perf.deltas;
  });

function summarize(deltas) {
  // Drop the first few frames, which carry the sampler's own start-up.
  const d = deltas.slice(5).filter((x) => x > 0);
  const fps = d.map((x) => 1000 / x).sort((a, b) => a - b);
  const at = (q) => fps[Math.min(fps.length - 1, Math.max(0, Math.floor(q * fps.length)))] ?? 0;
  const sorted = [...d].sort((a, b) => a - b);
  return {
    frames: d.length,
    fpsMedian: at(0.5),
    fpsP1: at(0.01),
    worstFrameMs: sorted.at(-1) ?? 0,
    meanFrameMs: d.reduce((a, b) => a + b, 0) / Math.max(1, d.length),
  };
}

async function openWithSave(browser, raw) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`);
  });
  await page.addInitScript((save) => localStorage.setItem('after-the-republic.save', save), raw);
  return { context, page, errors };
}

async function heapBytes(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  return usedSize;
}

async function main() {
  execFileSync('pnpm', ['build'], { stdio: 'ignore' });
  const distBytes = dirSize('dist');

  const server = spawn('pnpm', ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i += 1) {
      try {
        if ((await fetch(BASE)).ok) break;
      } catch {
        /* not up yet */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    const browser = await chromium.launch({ headless: true, args: CHROMIUM_ARGS });
    const result = { distBytes };

    // Load times: a clean browser, as a first-time visitor.
    {
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
      const page = await context.newPage();
      const t0 = performance.now();
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('.title-screen').waitFor({ state: 'visible', timeout: 30_000 });
      result.titleMs = performance.now() - t0;
      await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
      await page.locator('.title-menu button', { hasText: 'New game' }).click();
      await page.waitForFunction(() => window.__atr?.sceneRunning() === true, null, { timeout: 30_000 });
      // A frame the player can move in: the explorer answers a key press.
      const x0 = await page.evaluate(() => window.__atr?.explorer()?.x ?? 0);
      await page.waitForTimeout(400);
      await page.keyboard.down('d');
      await page.waitForFunction((x) => (window.__atr?.explorer()?.x ?? 0) > x + 2, x0, { timeout: 10_000 });
      await page.keyboard.up('d');
      result.playableMs = performance.now() - t0 - 400;
      await context.close();
    }

    // The tender fight: the explorer strikes it twice, so it turns hostile and keeps attacking while the explorer stands in the arena.
    {
      const { context, page, errors } = await openWithSave(browser, FIGHT_SAVE);
      await page.goto(`${BASE}?skip`);
      await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
      await page.waitForFunction(() => window.__atr?.tender() != null, null, { timeout: 15_000 });
      await page.waitForTimeout(1500);
      const hit = async () => {
        const p = await page.evaluate(() => window.__atr?.roomToClient(556, 230) ?? null);
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        await page.mouse.up();
      };
      await hit();
      await page.waitForTimeout(450);
      await hit();
      await page.waitForFunction(() => window.__atr?.tender()?.mode === 'hostile', null, { timeout: 10_000 });
      await startSampler(page);
      const end = Date.now() + SAMPLE_MS;
      // The explorer stands in the arena while the tender attacks (health is high enough to last).
      while (Date.now() < end) await page.waitForTimeout(500);
      result.fight = summarize(await stopSampler(page));
      result.fight.mode = await page.evaluate(() => window.__atr?.tender()?.mode);
      result.heapAfterFight = await heapBytes(page);
      result.fightErrors = errors;
      await context.close();
    }

    // The far bank: walk its ledge back and forth under the turning boom.
    {
      const { context, page, errors } = await openWithSave(browser, FARBANK_SAVE);
      await page.goto(`${BASE}?skip`);
      await page.waitForFunction(() => window.__atr?.ready === true, null, { timeout: 30_000 });
      await page.waitForTimeout(1000);
      await page.keyboard.down('w');
      await page.waitForFunction(() => window.__atr?.state().roomId === 'farbank', null, { timeout: 15_000 });
      await page.keyboard.up('w');
      await page.waitForTimeout(1200);
      await startSampler(page);
      const end = Date.now() + SAMPLE_MS;
      let dir = 'd';
      while (Date.now() < end) {
        await page.keyboard.down(dir);
        await page.waitForTimeout(900);
        await page.keyboard.up(dir);
        dir = dir === 'd' ? 'a' : 'd';
      }
      result.farbank = summarize(await stopSampler(page));
      result.heapAfterFarbank = await heapBytes(page);
      result.farbankRoom = await page.evaluate(() => window.__atr?.state().roomId);
      result.farbankErrors = errors;
      await context.close();
    }
    await browser.close();
    report(result);
  } finally {
    server.kill('SIGTERM');
  }
}

const mb = (b) => (b / 1024 / 1024).toFixed(1);
const ok = (pass) => (pass ? 'ok' : 'MISS');

function report(r) {
  const heap = Math.max(r.heapAfterFight, r.heapAfterFarbank);
  const rows = [
    ['dist/ size', `${mb(r.distBytes)} MB`, '< 50 MB', ok(r.distBytes < TARGETS.dist)],
    ['to title screen', `${(r.titleMs / 1000).toFixed(2)} s`, '', ''],
    ['to first playable frame', `${(r.playableMs / 1000).toFixed(2)} s`, '< 10 s', ok(r.playableMs < TARGETS.playableMs)],
    ['fps median, tender fight', r.fight.fpsMedian.toFixed(1), '>= 45', ok(r.fight.fpsMedian >= TARGETS.fpsMedian)],
    ['fps 1st percentile, fight', r.fight.fpsP1.toFixed(1), '', ''],
    ['fps median, far bank', r.farbank.fpsMedian.toFixed(1), '>= 45', ok(r.farbank.fpsMedian >= TARGETS.fpsMedian)],
    ['fps 1st percentile, far bank', r.farbank.fpsP1.toFixed(1), '', ''],
    ['JS heap (after GC, max of both)', `${mb(heap)} MB`, '< 1200 MB', ok(heap < TARGETS.heap)],
  ];
  const w = Math.max(...rows.map((x) => x[0].length));
  for (const [a, b, c, d] of rows) console.log(`${a.padEnd(w)}  ${b.padStart(10)}  ${c.padStart(10)}  ${d}`);
  console.log(`frames sampled: fight ${r.fight.frames} (tender mode ${r.fight.mode}), far bank ${r.farbank.frames} (room ${r.farbankRoom})`);
  const errs = [...r.fightErrors, ...r.farbankErrors];
  if (errs.length) console.log(`console problems: ${errs.join(' | ')}`);
  console.log(JSON.stringify(r));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

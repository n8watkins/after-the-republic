import { defineConfig, devices } from '@playwright/test';
import { CHROMIUM_ARGS } from './chromiumArgs';

/**
 * `pnpm demo:record`: plays the built game by real input and saves one WebM
 * per ending (1280x720) to ATR_DEMO_DIR. ATR_DEMO_PORT picks the preview port.
 */
const PORT = Number(process.env.ATR_DEMO_PORT ?? 5232);
if (!process.env.ATR_DEMO_DIR) throw new Error('Set ATR_DEMO_DIR to the folder the videos go in.');

export default defineConfig({
  testDir: './scripts/demo',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 180_000,
  outputDir: `${process.env.ATR_DEMO_DIR}/.raw`,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}/`,
    headless: true,
    viewport: { width: 1280, height: 720 },
    video: { mode: 'on', size: { width: 1280, height: 720 } },
    launchOptions: { args: CHROMIUM_ARGS },
  },
  webServer: {
    command: `pnpm build && pnpm exec vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

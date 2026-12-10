import { defineConfig, devices } from '@playwright/test';
import { CHROMIUM_ARGS } from './chromiumArgs';

/** `pnpm shots`: screenshots of the first screens into ATR_SHOTS_DIR. ATR_SHOTS_PORT picks the preview port. */
const PORT = Number(process.env.ATR_SHOTS_PORT ?? 5253);
if (!process.env.ATR_SHOTS_DIR) throw new Error('Set ATR_SHOTS_DIR to the folder the screenshots go in.');

export default defineConfig({
  testDir: './scripts/shots',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 60_000,
  outputDir: `${process.env.ATR_SHOTS_DIR}/.raw`,
  use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${PORT}/`, headless: true, launchOptions: { args: CHROMIUM_ARGS } },
  webServer: {
    command: `pnpm build && pnpm exec vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

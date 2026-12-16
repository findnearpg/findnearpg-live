import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3312);
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 9000 },
  use: {
    baseURL: 'http://localhost:' + port,
    browserName: process.env.PW_BROWSER === 'firefox' ? 'firefox' : process.env.PW_BROWSER === 'webkit' ? 'webkit' : 'chromium',
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    actionTimeout: 10000,
    screenshot: 'only-on-failure',
  },
});

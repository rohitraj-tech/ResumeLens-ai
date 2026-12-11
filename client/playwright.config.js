import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../tests/e2e',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_BROWSER_PATH }
  },
  workers: 1,
  reporter: 'line'
});

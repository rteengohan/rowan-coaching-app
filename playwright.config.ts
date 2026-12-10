import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  retries: 0,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://localhost:8888', trace: 'off' },
  webServer: {
    command: 'npm run build && node tests/support/functions-server.mjs',
    url: 'http://localhost:8888',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
});

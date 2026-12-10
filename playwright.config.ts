import { defineConfig, devices } from '@playwright/test';

// E2E_PORT lets a run use its own server, so it never reuses another process's build.
const port = Number(process.env.E2E_PORT || 8888);

export default defineConfig({
  testDir: './tests/e2e',
  retries: 0,
  workers: 2,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'off' },
  webServer: {
    command: `npm run build && PORT=${port} node tests/support/functions-server.mjs`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
});

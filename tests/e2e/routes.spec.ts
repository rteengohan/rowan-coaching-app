import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Public pages render inside the app shell (not a 404), and every function route answers JSON,
// never the SPA's index.html. Local functions-server only; no real provider is called with a
// real key (none are set), and Open Food Facts egress may be blocked here.

const pages: Array<[string, RegExp]> = [
  ['/how-it-works', /how it works/i],
  ['/resources', /resources/i],
  ['/team', /team/i],
  ['/install', /install/i],
  ['/demo/check-in', /check-in|check in/i],
  ['/demo/progress', /progress/i],
  ['/demo/food', /food/i],
  ['/demo/messages', /messages/i],
  ['/demo/schedule', /schedule|call/i],
  ['/demo/notifications', /notifications/i],
  ['/demo/payments', /payments|plan/i],
  ['/auth/sign-in', /sign/i],
];

for (const [path, heading] of pages) {
  test(`page ${path} renders`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(heading);
    await expect(page.getByText('Page not found')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('check-in shows every question from content/checkin-questions.json', async ({ page }) => {
  const file = JSON.parse(readFileSync('content/checkin-questions.json', 'utf8')) as { questions: unknown[] };
  await page.goto('/demo/check-in');
  await expect(page.getByTestId('checkin-question')).toHaveCount(file.questions.length);
});

test('team page lists 16 agents', async ({ page }) => {
  await page.goto('/team');
  await expect(page.locator('main article')).toHaveCount(16);
});

test('/guide/ is the static walkthrough, not the SPA', async ({ request }) => {
  const r = await request.get('/guide/');
  expect(r.status()).toBe(200);
  const html = await r.text();
  expect(html).not.toContain('id="root"');
  expect(html).not.toMatch(/<script/i);
});

test('/version.json carries the build commit', async ({ request }) => {
  const r = await request.get('/version.json');
  expect(r.status()).toBe(200);
  const body = (await r.json()) as { commit: string };
  expect(body.commit).toMatch(/^[0-9a-f]{40}$|^unknown$/);
});

const fnRoutes: Array<[string, string, number[]]> = [
  ['GET', '/api/agents/list', [401]],
  ['POST', '/api/agents/propose', [401]],
  ['POST', '/api/agents/approve', [401]],
  ['POST', '/api/agents/reject', [401]],
  ['GET', '/api/agents/deploy-status?commit=' + 'c'.repeat(40), [401]],
  ['POST', '/api/checkout', [401]],
  ['POST', '/api/stripe-webhook', [503, 400]],
  ['GET', '/api/food?barcode=abc', [400]],
  ['GET', '/api/food?barcode=3017620422003', [200, 502, 504]],
];

for (const [method, url, statuses] of fnRoutes) {
  test(`function ${method} ${url} answers JSON, not the SPA`, async ({ request }) => {
    const r = method === 'GET' ? await request.get(url) : await request.post(url, { data: {} });
    expect(statuses).toContain(r.status());
    expect(r.headers()['content-type'] ?? '').toContain('application/json');
    const text = await r.text();
    expect(text).not.toMatch(/<!doctype/i);
    JSON.parse(text);
  });
}

test('food page shows the example lookup result or an honest error state', async ({ page }) => {
  await page.goto('/demo/food');
  await page.getByRole('button', { name: /3017620422003/ }).click();
  // Live result if the network allows it, otherwise the labelled error/offline state.
  await expect(page.locator('main')).toContainText(/Nutella|couldn.t|could not|not reach|offline|try again|error/i, { timeout: 15_000 });
});

test('/agents stays denied when signed out, even after switching the demo to Coach', async ({ page }) => {
  await page.goto('/demo/today');
  await page.getByTestId('view-switch-coach').click();
  await page.goto('/agents');
  await expect(page.getByTestId('auth-denied')).toBeVisible();
  await expect(page.getByText(/Approve and commit/i)).toHaveCount(0);
});

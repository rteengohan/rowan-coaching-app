import { test, expect } from '@playwright/test';

for (const path of ['/agents', '/app/x', '/app']) {
  test(`signed out: ${path} is denied`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByTestId('auth-denied')).toBeVisible();
  });
}

test('demo Coach view does not unlock /agents', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('try-sample-week').click();
  await page.getByTestId('view-switch-coach').click();
  await page.goto('/agents');
  await expect(page.getByTestId('auth-denied')).toBeVisible();
});

test('unknown /api route is 404, not SPA html', async ({ request }) => {
  const r = await request.get('/api/does-not-exist');
  expect(r.status()).toBe(404);
  expect((await r.text()).toLowerCase()).not.toContain('<!doctype');
});

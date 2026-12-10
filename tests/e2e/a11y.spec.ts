import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openSampleCapture, sendSample } from './helpers';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, label: string) {
  await page.waitForLoadState('networkidle');
  await page.locator('main, [role=main]').first().waitFor();
  const res = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const bad = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  for (const v of res.violations) {
    for (const n of v.nodes) console.log(`AXE ${label} [${v.impact}] ${v.id} ${n.target.join(' ')}`);
  }
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), label).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.beforeEach(async ({ page }) => { await page.emulateMedia({ colorScheme: scheme }); });

    test('/', async ({ page }) => { await page.goto('/'); await scan(page, `${scheme} /`); });
    test('/demo/today', async ({ page }) => { await page.goto('/demo/today'); await scan(page, `${scheme} /demo/today`); });
    test('open capture sheet', async ({ page }) => {
      await openSampleCapture(page);
      await expect(page.getByTestId('capture-note')).toBeVisible();
      await scan(page, `${scheme} capture sheet`);
    });
    test('/demo/inbox with one item', async ({ page }) => {
      await sendSample(page, 'a11y inbox note');
      await page.getByTestId('view-switch-coach').click();
      await expect(page.getByTestId('inbox-item')).toHaveCount(1);
      await scan(page, `${scheme} /demo/inbox`);
    });
    test('/demo/agenda', async ({ page }) => { await page.goto('/demo/agenda'); await scan(page, `${scheme} /demo/agenda`); });
    test('/install', async ({ page }) => { await page.goto('/install'); await scan(page, `${scheme} /install`); });
    for (const path of ['/demo/routines', '/demo/challenge', '/demo/sessions', '/demo/food']) {
      test(path, async ({ page }) => { await page.goto(path); await scan(page, `${scheme} ${path}`); });
    }
    test('/agents', async ({ page }) => { await page.goto('/agents'); await scan(page, `${scheme} /agents`); });
  });
}

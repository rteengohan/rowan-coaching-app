import { test, expect } from '@playwright/test';
import { openSampleCapture, sendSample } from './helpers';

const NOTE = 'Is my knee tracking OK on rep 3?';
const REPLY = 'Looks good. Push knees out a touch.';
const FOLLOW = 'Film one set from the side next week.';

test('90-second handoff: capture -> coach review -> agenda -> follow-up', async ({ page }) => {
  const t0 = Date.now();
  await sendSample(page, NOTE);
  await page.getByTestId('view-switch-coach').click();
  const item = page.getByTestId('inbox-item').first();
  await expect(item).toContainText(NOTE);
  await page.getByTestId('coach-reply-input').first().fill(REPLY);
  await page.getByTestId('coach-reply-send').first().click();
  await page.getByTestId('flag-for-call').first().click();
  await page.getByTestId('followup-input').first().fill(FOLLOW);
  await page.getByTestId('followup-add').first().click();
  await page.getByTestId('view-switch-client').click();
  const action = page.getByTestId('today-coach-action').first();
  await expect(action).toBeVisible();
  await expect(page.getByTestId('today-coach-action').filter({ hasText: REPLY }).first()).toBeVisible();
  await expect(page.getByTestId('today-coach-action').filter({ hasText: FOLLOW }).first()).toBeVisible();
  await page.goto('/demo/agenda');
  await expect(page.getByTestId('agenda-item').first()).toBeVisible();
  const ms = Date.now() - t0;
  console.log(`HANDOFF_ELAPSED_MS ${ms}`);
  expect(ms).toBeLessThan(90_000);
});

test('(a) save-draft item is not in the coach inbox', async ({ page }) => {
  await sendSample(page, 'private draft note', 'save-draft');
  await page.getByTestId('view-switch-coach').click();
  await expect(page.getByTestId('inbox-item')).toHaveCount(0);
});

test('(b) reload mid-flow keeps state', async ({ page }) => {
  await sendSample(page, NOTE);
  await page.getByTestId('view-switch-coach').click();
  await expect(page.getByTestId('inbox-item').first()).toContainText(NOTE);
  await page.reload();
  await page.getByTestId('view-switch-coach').click();
  await expect(page.getByTestId('inbox-item').first()).toContainText(NOTE);
});

test('(c) double click on send now gives exactly 1 inbox item', async ({ page }) => {
  await openSampleCapture(page);
  await page.getByTestId('capture-note').fill('double click note');
  await page.getByTestId('share-send-now').dblclick({ force: true }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0);
  await page.getByTestId('view-switch-coach').click();
  await expect(page.getByTestId('inbox-item')).toHaveCount(1);
});

test('(d) demo reset empties the inbox', async ({ page }) => {
  await sendSample(page, NOTE);
  await page.getByTestId('view-switch-coach').click();
  await expect(page.getByTestId('inbox-item')).toHaveCount(1);
  await page.getByTestId('demo-reset').click();
  await page.getByTestId('demo-reset-confirm').click();
  await expect(page.getByTestId('inbox-item')).toHaveCount(0);
});

test('(e) two browser contexts are isolated', async ({ browser }) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  const pa = await a.newPage();
  const pb = await b.newPage();
  await sendSample(pa, 'context A only');
  await pa.getByTestId('view-switch-coach').click();
  await expect(pa.getByTestId('inbox-item')).toHaveCount(1);
  await pb.goto('/');
  await pb.getByTestId('try-sample-week').click();
  await pb.getByTestId('view-switch-coach').click();
  await expect(pb.getByTestId('inbox-item')).toHaveCount(0);
  await a.close();
  await b.close();
});

test('(f) getUserMedia is never called on the sample path', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__gum = 0;
    const md = navigator.mediaDevices;
    if (md) {
      const orig = md.getUserMedia?.bind(md);
      md.getUserMedia = (...a: any[]) => { (window as any).__gum++; return orig ? (orig as any)(...a) : Promise.reject(new Error('n/a')); };
    }
  });
  await sendSample(page, NOTE);
  await page.getByTestId('view-switch-coach').click();
  expect(await page.evaluate(() => (window as any).__gum)).toBe(0);
});

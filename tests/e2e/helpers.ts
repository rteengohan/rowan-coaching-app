import type { Page } from '@playwright/test';

export async function openSampleCapture(page: Page) {
  await page.goto('/');
  await page.getByTestId('try-sample-week').click();
  await page.getByTestId('ask-rowan').click();
  await page.getByTestId('use-sample-clip').click();
}

export async function sendSample(page: Page, note: string, outcome: 'share-send-now' | 'share-save-for-call' | 'save-draft' = 'share-send-now') {
  await openSampleCapture(page);
  await page.getByTestId('capture-note').fill(note);
  await page.getByTestId(outcome).click();
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0);
}

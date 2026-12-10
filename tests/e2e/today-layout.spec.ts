import { expect, test } from '@playwright/test';
import { sendSample } from './helpers';

// Today is a workout screen: on a 390 x 844 phone the first Log set and Ask Rowan are
// reachable above the fixed tab bar on first view, replies live in their own section,
// and finishing every set leaves no "Now" state while Undo stays reachable.

test.describe('Today layout and session states', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Log set and Ask Rowan are above the tab bar on first view at 390 x 844', async ({ page }) => {
    await page.goto('/demo/today');
    const log = await page.getByTestId('set-log').first().boundingBox();
    const ask = await page.getByTestId('ask-rowan').boundingBox();
    expect(log && log.y + log.height).toBeLessThanOrEqual(770);
    expect(ask && ask.y + ask.height).toBeLessThanOrEqual(770);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('a coach reply shows in its own section, not inside the current exercise card', async ({ page }) => {
    await sendSample(page, 'Goblet squat, set 2: are my knees OK?');
    await page.getByTestId('view-switch-coach').click();
    await page.getByTestId('coach-reply-input').first().fill('Knees track well. Sit a little deeper.');
    await page.getByTestId('coach-reply-send').first().click();
    await expect(page.getByTestId('coach-reply-input').first()).toHaveValue(''); // cleared once saved
    await page.getByTestId('view-switch-client').click();
    await expect(page).toHaveURL(/\/demo\/today$/);
    await expect(page.getByTestId('ask-rowan')).toBeVisible(); // client view is active
    const reply = page.locator('[aria-labelledby="replies-title"] [data-testid="today-coach-action"]');
    await expect(reply).toContainText('Sit a little deeper');
    await expect(page.locator('.current [data-testid="today-coach-action"]')).toHaveCount(0);
  });

  test('logging every set ends the session without a "Now" state, and Undo stays reachable', async ({ page }) => {
    await page.goto('/demo/today');
    const progress = page.getByTestId('workout-progress');
    const total = Number(((await progress.textContent()) ?? '').match(/of (\d+)/)?.[1] ?? 0);
    expect(total).toBeGreaterThan(0);
    for (let i = 1; i <= total; i++) {
      await page.locator('.current [data-testid="set-log"]').click();
      await expect(progress).toContainText(`${i} of ${total}`);
    }
    await expect(page.locator('.current .ink__eyebrow')).not.toContainText(/^Now/);
    // Every earlier exercise keeps an enabled Undo in the session list.
    const undos = page.locator('.session [data-testid="set-undo"]');
    expect(await undos.count()).toBeGreaterThan(0);
    for (const u of await undos.all()) await expect(u).toBeEnabled();
    await expect(page.locator('.current [data-testid="set-undo"]')).toBeEnabled();
  });
});

import { expect, test } from '@playwright/test';

// Meal-to-meeting flow on a phone, synthetic data, practice calendar (device-only).
test.use({ viewport: { width: 390, height: 844 } });

test('meal: cancel leaves nothing; question persists, is saved for the 1-on-1 and links back to the meal', async ({ page }) => {
  await page.goto('/demo/practice?view=meals');
  await expect(page.getByRole('heading', { name: 'Meals' })).toBeVisible();
  // Choosing a type and closing saves nothing.
  await page.getByLabel('Snack').check();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('region', { name: "Today's meals" })).toHaveCount(0);

  await page.getByRole('button', { name: '+ Add a meal or snack' }).click();
  await page.getByLabel('Dinner').check();
  await page.getByLabel('Time').fill('19:00');
  await page.getByLabel('Name').fill('Synthetic pasta');
  await page.getByLabel('Calories', { exact: true }).fill('600');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Dinner: Synthetic pasta · 7:00 PM').first()).toBeVisible();

  await page.getByRole('button', { name: /^What would Rowan do\? Dinner/ }).click();
  await page.getByLabel('What would Rowan do?').fill('Is this a good choice after training?');
  await page.getByRole('button', { name: 'Save question' }).click();
  await expect(page.getByText('Private draft on this device. Rowan hasn’t received this.')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Is this a good choice after training?')).toBeVisible();
  await page.getByRole('button', { name: 'Save for my next 1-on-1' }).click();
  await expect(page.getByText(/On your call list for your next private 1-on-1/).first()).toBeVisible();

  await page.getByRole('button', { name: 'See my call list' }).click();
  await expect(page.getByRole('heading', { name: 'Ask Rowan' })).toBeVisible();
  await expect(page.getByText('Dinner: Synthetic pasta · 7:00 PM').first()).toBeVisible();
  await page.getByRole('button', { name: 'Back to meal' }).click();
  await expect(page.locator('.jr-item.is-focus')).toContainText('Synthetic pasta');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Isolation: the sample calendar (a different scope) has none of it.
  await page.goto('/demo/calendar?view=meals');
  await expect(page.getByText('Synthetic pasta')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

// Practice calendar (device-only), synthetic meeting links, phone size.
test.use({ viewport: { width: 390, height: 844 } });

test('a 1-on-1 opens its private Join link; a group session keeps private questions out', async ({ page }) => {
  await page.goto('/demo/practice');
  await page.getByRole('button', { name: 'Add event' }).click();
  await page.getByRole('button', { name: '1-on-1' }).click();
  await page.getByLabel('Title').fill('Weekly check-in call');
  await page.getByLabel('Meeting link (optional)').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Save event' }).click();
  await expect(page.getByText('Paste the full meeting link, starting with https://')).toBeVisible();
  await page.getByLabel('Meeting link (optional)').fill('https://meet.google.com/abc-defg-hij');
  await page.getByRole('button', { name: 'Save event' }).click();
  await page.getByRole('button', { name: /· 1-on-1\s*Weekly check-in call/ }).first().click();
  const join = page.getByRole('link', { name: /Join call/ });
  await expect(join).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
  await expect(join).toHaveAttribute('target', '_blank');
  await expect(join).toHaveAttribute('rel', /noopener/);
  await expect(page.getByRole('button', { name: /Prepare for your call/ })).toBeVisible();

  await page.goto('/demo/practice');
  await page.getByRole('button', { name: 'Add event' }).click();
  await page.getByRole('button', { name: 'Group' }).click();
  await page.getByLabel('Title').fill('Saturday group session');
  await page.getByRole('button', { name: 'Save event' }).click();
  await page.getByRole('button', { name: /· Group\s*Saturday group session/ }).first().click();
  await expect(page.getByText('This is a group session. Your private questions, meals and clips are never shared here.')).toBeVisible();
  await expect(page.getByText('No meeting link yet.', { exact: false })).toBeVisible();
});

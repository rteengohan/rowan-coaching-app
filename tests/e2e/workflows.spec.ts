import { expect, test } from '@playwright/test';

// New coaching workflows on fictional on-device data: routines with per-set actuals and
// set-linked questions, What Would Rowan Do?, the opt-in challenge, and the sessions boundary.

async function asCoach(page: import('@playwright/test').Page) {
  await page.goto('/demo/today');
  await page.getByTestId('view-switch-coach').click();
  await expect(page).toHaveURL(/\/demo\/inbox$/);
}
async function asClient(page: import('@playwright/test').Page) {
  await page.getByTestId('view-switch-client').click();
  await expect(page).toHaveURL(/\/demo\/today$/);
  await expect(page.getByTestId('ask-rowan')).toBeVisible();
}

test('coach assigns a routine; the client logs actual sets in lb, corrects, undoes and asks about a set', async ({ page }) => {
  await asCoach(page);
  await page.goto('/demo/routines');
  await page.getByTestId('routine-title').fill('Upper body A');
  await page.getByTestId('routine-assign').selectOption({ label: 'Juniper Vale' });
  await page.getByTestId('routine-ex-name-0').fill('Dumbbell row');
  await page.getByTestId('routine-ex-sets-0').fill('2');
  await page.getByTestId('routine-ex-reps-0').fill('10');
  await page.getByTestId('routine-ex-unit-0').selectOption('lb');
  await page.getByTestId('routine-ex-load-0').fill('30');
  await page.getByTestId('routine-save').click();
  await expect(page.getByTestId('routine-notice')).toContainText('Juniper Vale will see it on Today');

  await page.goto('/demo/today');
  await asClient(page);
  const plan = page.getByTestId('assigned-routine');
  await expect(plan).toContainText('Dumbbell row');
  await expect(plan).not.toContainText('Split squat'); // Marlo's routine stays with Marlo
  const row = plan.getByTestId('routine-set').first();
  await row.locator('input[type=number]').first().fill('9');
  await row.locator('select').selectOption('lb');
  await row.locator('input[type=number]').nth(1).fill('30');
  await row.getByRole('button', { name: 'Save set' }).click();
  await expect(row).toContainText('You did: 9 × 30 lb');
  await expect(row).toContainText('Plan: 10 · 30 lb'); // prescription unchanged
  await row.getByRole('button', { name: 'Correct' }).click();
  await row.locator('input[type=number]').first().fill('10');
  await row.getByRole('button', { name: 'Save set' }).click();
  await expect(row).toContainText('You did: 10 × 30 lb (corrected)');
  await page.reload();
  await expect(page.getByTestId('routine-set').first()).toContainText('You did: 10 × 30 lb');
  await page.getByTestId('routine-set').first().getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('routine-set').first()).toContainText('Save set');

  // Ask about set 2: the question keeps its exercise and set.
  await page.getByRole('button', { name: 'Ask Coach Rowan about Dumbbell row, set 2' }).click();
  await page.getByTestId('use-sample-clip').click();
  await expect(page.getByTestId('capture-about')).toContainText('Dumbbell row, set 2');
  await page.getByTestId('capture-note').fill('Elbow flaring?');
  await page.getByTestId('share-send-now').click();
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0);
  await page.getByTestId('view-switch-coach').click();
  await expect(page.getByTestId('inbox-item').first().getByTestId('item-about')).toContainText('Dumbbell row, set 2');
});

test('What Would Rowan Do?: preview exactly what is shared, then the coach inbox shows it with context', async ({ page }) => {
  await page.goto('/demo/food');
  await page.getByTestId('wwrd-text').fill('Pasta or grilled fish tonight?');
  await page.getByTestId('wwrd-include-numbers').check();
  await page.getByTestId('wwrd-target').fill('2000');
  const preview = page.getByTestId('wwrd-preview');
  await expect(preview).toContainText('Pasta or grilled fish tonight?');
  await expect(preview).toContainText('Daily target (set by the client): 2000 kcal');
  await expect(preview).toContainText('Remaining: 2000 kcal');
  await page.getByTestId('wwrd-draft').click();
  await expect(page.getByTestId('wwrd-notice')).toContainText('private draft');
  await page.getByTestId('wwrd-text').fill('Is a protein bar OK before training?');
  await page.getByTestId('wwrd-send').click();
  await expect(page.getByTestId('wwrd-notice')).toContainText('Sent');
  await asCoach(page);
  const items = page.getByTestId('inbox-item');
  await expect(items).toHaveCount(1); // the private draft stays private
  await expect(items.first()).toContainText('What Would Rowan Do?');
  await expect(items.first()).toContainText('protein bar');
});

test('challenge: opt in with an alias, future days refused, points and aliases-only leaderboard', async ({ page }) => {
  await page.goto('/demo/challenge');
  await page.getByTestId('challenge-alias').fill('Quiet Comet');
  await page.getByTestId('challenge-board-optin').check();
  await page.getByTestId('challenge-join').click();
  await expect(page.getByTestId('challenge-score')).toContainText('0 of 5 points');
  const future = page.locator('[data-testid^="cc-day-"]:has-text("Not yet")');
  if ((await future.count()) > 0) await expect(future.first()).toBeDisabled();
  const enabled = page.locator('[data-testid^="cc-day-"]:not([disabled])');
  await enabled.last().click();
  await expect(page.getByTestId('challenge-score')).toContainText('1 of 5 points');
  const board = page.getByTestId('challenge-board');
  await expect(board).toContainText('Quiet Comet: 1 point');
  await expect(board).toContainText('Iron Otter');
  await expect(board).not.toContainText(/Juniper|Marlo|Sasha/);
});

test('sessions: no fake call; package tracked without charging', async ({ page }) => {
  await asCoach(page);
  await page.goto('/demo/sessions');
  await page.getByTestId('call-start').click();
  await expect(page.getByTestId('call-result')).toContainText('No call was started');
  await expect(page.getByTestId('package-remaining')).toHaveText('6');
  await page.getByTestId('package-use').click();
  await expect(page.getByTestId('package-remaining')).toHaveText('5');
});

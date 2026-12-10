# Worked example: Playwright e2e for the 90-second handoff (NOT RUN: the app doesn't exist yet)

```ts
import { test, expect, devices } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ ...devices["iPhone 15"] });
test("weekly handoff in demo mode", async ({ page }) => {
  await page.goto("/?demo=1");
  await page.getByRole("button", { name: "Ask Rowan" }).click();
  await page.getByRole("button", { name: "Video" }).click();
  await page.getByRole("button", { name: /sample squat clip/i }).click();   // bundled fictional clip, no camera
  await page.getByRole("button", { name: "Save for our call" }).click();
  await page.getByRole("button", { name: "Switch to coach view" }).click();
  await page.getByRole("button", { name: "Flag for call" }).first().click();
  await page.getByRole("link", { name: /next call/i }).click();
  await expect(page.getByText(/squat clip/i)).toBeVisible();                 // rolled into agenda
  const a11y = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
  expect(a11y.violations.filter(v => ["serious","critical"].includes(v.impact!))).toEqual([]);
});
```
Run later with `npx playwright test --trace off`.

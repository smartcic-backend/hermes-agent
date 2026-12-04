import { test } from '@playwright/test';

test('blank seed', async ({ page }) => {
  await page.goto('/assetsmanager/#/confirmRequest');
});

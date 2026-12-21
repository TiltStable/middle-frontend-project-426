import { expect, test } from '@playwright/test';

test('home page opens without console errors and shows a non-empty h1', async ({ page }) => {
  const consoleErrors: string[] = [];

  page.on('console', (message) => {
    if (message.type() !== 'error') {
      return;
    }
    // An anonymous visitor's /api/me answers 401 by contract; Chromium logs
    // every non-2xx resource as a console error. That expected mechanism
    // message from the me endpoint specifically is filtered; a 401 from any
    // other resource would still fail the test.
    if (
      message.location()?.url.includes('/api/me') &&
      message.text().includes('the server responded with a status of 401')
    ) {
      return;
    }
    consoleErrors.push(message.text());
  });

  page.on('pageerror', (error) => {
    consoleErrors.push(`Uncaught exception: ${error.message}`);
  });

  await page.goto('/');

  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText(/\S/);

  expect(consoleErrors, `Console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
});

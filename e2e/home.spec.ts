import { expect, test } from '@playwright/test';

// The seed guarantees at least two promo blocks on available products, and
// the bootstrap seeds on every start, so the absolute count is stable here.
test('the home page opens at / and shows the promo blocks', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: /Магазин комплектующих/ }),
  ).toBeVisible();
  await expect(page.getByTestId('home-promo')).toBeVisible();
  const promoItems = await page.getByTestId('home-promo-item').count();
  expect(promoItems).toBeGreaterThanOrEqual(2);
});

test('clicking a promo block opens the product page of its product', async ({ page }) => {
  await page.goto('/');

  const firstPromo = page.getByTestId('home-promo-item').first();
  // The block renders the product name: the product page heading must be
  // the same product, not just any page.
  const promoText = await firstPromo.innerText();

  const productPageResponse = page.waitForResponse((response) =>
    /\/api\/products\/\d+/.test(response.url()),
  );
  await firstPromo.click();
  await productPageResponse;

  await expect(page).toHaveURL(/\/products\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const headingText = await page.getByRole('heading', { level: 1 }).innerText();
  expect(promoText).toContain(headingText);
  await expect(page.getByText(/₽/).first()).toBeVisible();
});

test('the catalog is reachable from the home page through the header link', async ({ page }) => {
  await page.goto('/');

  await page.getByTestId('nav-catalog').click();

  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page.getByTestId('catalog-list')).toBeVisible();
  await expect(page.getByTestId('catalog-item').first()).toBeVisible();
});

test('the home page has no horizontal scroll at 390 px width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('home-promo')).toBeVisible();

  const scrollWidth = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  expect(scrollWidth).toBeLessThanOrEqual(390);
});

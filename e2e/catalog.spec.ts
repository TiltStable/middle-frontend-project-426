import { expect, test, type Page } from '@playwright/test';

// The local and CI databases persist between runs, so counts are compared
// relatively (before/after, page text), never as absolute numbers.
const cardNames = async (page: Page): Promise<string[]> =>
  page.getByTestId('catalog-item-name').allInnerTexts();

const paginationText = async (page: Page): Promise<string> =>
  page.getByTestId('catalog-pagination').innerText();

// keepPreviousData keeps the previous result set on screen while a new query
// loads: every read of cards or pagination waits for the response that
// matches the URL the action just committed.
function catalogResponse(page: Page, urlPart: RegExp): Promise<unknown> {
  return page.waitForResponse(
    (response) => response.url().includes('/api/products') && urlPart.test(response.url()),
  );
}

async function selectCategory(page: Page, label: string): Promise<void> {
  await page.getByTestId('filter-category').click();
  await page.getByRole('option', { name: label }).click();
}

test('the catalog loads and product cards are visible', async ({ page }) => {
  await page.goto('/catalog');

  await expect(page.getByTestId('catalog-list')).toBeVisible();
  const cards = await page.getByTestId('catalog-item').count();
  expect(cards).toBeGreaterThan(0);
  expect(cards).toBeLessThanOrEqual(6);
});

test('a card shows a name, a price and availability', async ({ page }) => {
  await page.goto('/catalog');

  const card = page.getByTestId('catalog-item').first();
  await expect(card.getByTestId('catalog-item-name')).toBeVisible();
  const nameHref = await card.getByTestId('catalog-item-name').getAttribute('href');
  expect(nameHref).toMatch(/^\/products\/\d+$/);
  await expect(card.getByTestId('catalog-item-price')).toHaveText(/\d+ ₽/);
  const availability = card.getByTestId('catalog-item-availability');
  await expect(availability).toBeVisible();
  const availableAttribute = await availability.getAttribute('data-available');
  expect(['true', 'false']).toContain(availableAttribute);
});

test('the category filter narrows the result set', async ({ page }) => {
  await page.goto('/catalog');
  const paginationBefore = await paginationText(page);

  const responsePromise = catalogResponse(page, /category=videokarty/);
  await selectCategory(page, 'Видеокарты');
  await responsePromise;

  await expect(page).toHaveURL(/category=videokarty/);
  // The first page always shows perPage cards; the filter shows up in the
  // total page count, not in the visible card count. The poll rides out
  // the keepPreviousData window between the response and the re-render.
  await expect.poll(async () => paginationText(page)).not.toBe(paginationBefore);
  expect((await cardNames(page)).length).toBeGreaterThan(0);
});

test('a partial-name search keeps the matching products', async ({ page }) => {
  await page.goto('/catalog');
  const responsePromise = catalogResponse(page, /q=ryzen/);

  await page.getByTestId('filter-search').pressSequentially('ryzen', { delay: 30 });
  await responsePromise;

  await expect(page).toHaveURL(/q=ryzen/);
  const names = await cardNames(page);
  expect(names.length).toBeGreaterThan(0);
  for (const name of names) {
    expect(name.toLowerCase()).toContain('ryzen');
  }
});

test('the price filter changes the result set', async ({ page }) => {
  await page.goto('/catalog');
  const responsePromise = catalogResponse(page, /priceMin=100000/);

  await page.getByTestId('filter-price-min').fill('100000');
  await responsePromise;

  const prices = await page.getByTestId('catalog-item-price').allInnerTexts();
  expect(prices.length).toBeGreaterThan(0);
  for (const price of prices) {
    expect(Number.parseInt(price, 10)).toBeGreaterThanOrEqual(100000);
  }
});

test('resetting the filters returns the full list and clears the controls', async ({ page }) => {
  await page.goto('/catalog');
  const firstResponse = catalogResponse(page, /category=videokarty/);
  await selectCategory(page, 'Видеокарты');
  await firstResponse;
  await expect(page.getByTestId('filter-category')).toHaveValue('Видеокарты');
  const paginationTextBeforeReset = await paginationText(page);

  const resetResponse = catalogResponse(page, /\/api\/products$/);
  await page.getByTestId('filter-reset').click();
  await resetResponse;

  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page.getByTestId('filter-category')).toHaveValue(/^(|Все категории)$/);
  // The full catalog spans more pages than the single-category slice:
  // the pagination text changes once the reset query has landed.
  await expect.poll(async () => paginationText(page)).not.toBe(paginationTextBeforeReset);
  expect((await cardNames(page)).length).toBeGreaterThan(0);
});

test('a filter combination with no matches shows the empty state', async ({ page }) => {
  await page.goto('/catalog');
  const categoryResponse = catalogResponse(page, /category=videokarty/);
  await selectCategory(page, 'Видеокарты');
  await categoryResponse;

  const priceResponse = catalogResponse(page, /priceMax=10000/);
  await page.getByTestId('filter-price-max').fill('10000');
  await priceResponse;

  await expect(page.getByTestId('catalog-empty')).toBeVisible();
  await expect(page.getByTestId('catalog-item')).toHaveCount(0);
});

test('moving to the next page changes the cards', async ({ page }) => {
  await page.goto('/catalog');
  const firstNameOnFirstPage = (await cardNames(page))[0] ?? '';

  const pageResponse = catalogResponse(page, /page=2/);
  await page.getByTestId('catalog-page-next').click();
  await pageResponse;

  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText(/Страница 2 из/)).toBeVisible();
  const firstNameOnSecondPage = (await cardNames(page))[0] ?? '';
  expect(firstNameOnSecondPage).not.toBe(firstNameOnFirstPage);
});

test('changing a filter returns to the first page of results', async ({ page }) => {
  await page.goto('/catalog');
  const pageResponse = catalogResponse(page, /page=2/);
  await page.getByTestId('catalog-page-next').click();
  await pageResponse;
  await expect(page).toHaveURL(/page=2/);

  const filterResponse = catalogResponse(page, /category=processory/);
  await selectCategory(page, 'Процессоры');
  await filterResponse;

  await expect(page).not.toHaveURL(/page=2/);
  await expect(page.getByText(/Страница 1 из/)).toBeVisible();
  const names = await cardNames(page);
  expect(names.length).toBeGreaterThan(0);
});

test('the previous-page control is absent on the first page', async ({ page }) => {
  await page.goto('/catalog');

  await expect(page.getByTestId('catalog-page-prev')).toHaveCount(0);
  await expect(page.getByTestId('catalog-page-next')).toBeVisible();
});

test('a reload with an active filter restores the results and the controls', async ({ page }) => {
  await page.goto('/catalog');
  const categoryResponse = catalogResponse(page, /category=videokarty/);
  await selectCategory(page, 'Видеокарты');
  await categoryResponse;
  const searchResponse = catalogResponse(page, /q=rtx/);
  await page.getByTestId('filter-search').pressSequentially('rtx', { delay: 30 });
  await searchResponse;
  const availableResponse = catalogResponse(page, /available=true/);
  await page.getByTestId('filter-available').check();
  await availableResponse;
  const namesBefore = await cardNames(page);

  await page.reload();
  const reloadResponse = catalogResponse(page, /category=videokarty/);
  await reloadResponse;

  await expect(page).toHaveURL(/category=videokarty/);
  await expect(page.getByTestId('filter-search')).toHaveValue('rtx');
  await expect(page.getByTestId('filter-available')).toBeChecked();
  await expect(page.getByTestId('filter-category')).toHaveValue('Видеокарты');
  const namesAfter = await cardNames(page);
  expect(namesAfter).toEqual(namesBefore);
});

test('going back after a filter change returns the previous result set', async ({ page }) => {
  await page.goto('/catalog');
  const firstResponse = catalogResponse(page, /category=videokarty/);
  await selectCategory(page, 'Видеокарты');
  await firstResponse;
  const videoCards = await cardNames(page);

  const secondResponse = catalogResponse(page, /category=processory/);
  await selectCategory(page, 'Процессоры');
  await secondResponse;
  await expect(page).toHaveURL(/category=processory/);
  const processors = await cardNames(page);
  expect(processors).not.toEqual(videoCards);

  const backResponse = catalogResponse(page, /category=videokarty/);
  await page.goBack();
  await backResponse;

  await expect(page).toHaveURL(/category=videokarty/);
  await expect.poll(async () => cardNames(page)).toEqual(videoCards);
  await expect(page.getByTestId('filter-category')).toHaveValue('Видеокарты');
});

test('a word typed without pauses sends exactly one catalog request', async ({ page }) => {
  await page.goto('/catalog');
  await expect(page.getByTestId('catalog-item').first()).toBeVisible();

  const searchRequests: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/api/products') && url.includes('q=')) {
      searchRequests.push(url);
    }
  });

  const searchResponse = catalogResponse(page, /q=ryzen/);
  await page.getByTestId('filter-search').pressSequentially('ryzen', { delay: 40 });
  await searchResponse;

  await expect(page).toHaveURL(/q=ryzen/);
  const names = await cardNames(page);
  for (const name of names) {
    expect(name.toLowerCase()).toContain('ryzen');
  }

  expect(searchRequests).toHaveLength(1);
  expect(searchRequests[0]).toContain('q=ryzen');
});

test('the catalog has no horizontal scroll at 390 px width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/catalog');
  await expect(page.getByTestId('catalog-list')).toBeVisible();

  const scrollWidth = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  expect(scrollWidth).toBeLessThanOrEqual(390);
});

test('an invalid catalog parameter answers 400', async ({ page }) => {
  const response = await page.request.get('/api/products?page=0');

  expect(response.status()).toBe(400);
  const body = await response.json();
  expect(body.type).toBe('/problems/validation-error');
});

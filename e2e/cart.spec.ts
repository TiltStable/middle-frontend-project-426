import { expect, test, type Page } from '@playwright/test';

// Known products come from the API in every test: the seed is deterministic,
// but ids are read, not assumed.
interface KnownProduct {
  id: string;
  name: string;
  price: number;
}

async function firstProduct(page: Page, query: string): Promise<KnownProduct> {
  const response = await page.request.get(`/api/products?perPage=48&${query}`);
  expect(response.status()).toBe(200);
  const pageData = await response.json();
  const item = pageData.items[0];
  expect(item).toBeDefined();
  return { id: item.id, name: item.name, price: item.price.amount };
}

const addToCartFromProductPage = async (page: Page, productId: string): Promise<void> => {
  await page.goto(`/products/${productId}`);
  await expect(page.getByTestId('product-add-to-cart')).toBeEnabled();
  await page.getByTestId('product-add-to-cart').click();
};

test('the product card opens with its name, price and description', async ({ page }) => {
  await page.goto('/catalog');
  const known = await firstProduct(page, 'available=true');

  await page.goto(`/products/${known.id}`);

  await expect(page.getByTestId('product-name')).toHaveText(known.name);
  await expect(page.getByTestId('product-price')).toHaveText(`${known.price} ₽`);
  await expect(page.getByTestId('product-description')).toContainText(/\S/);
});

test('a product is added to the cart and appears in it', async ({ page }) => {
  await page.goto('/catalog');
  const known = await firstProduct(page, 'available=true');

  await addToCartFromProductPage(page, known.id);

  await expect(page.getByTestId('nav-cart')).toContainText('(1)');
  await page.getByTestId('nav-cart').click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('cart-item').getByText(known.name)).toBeVisible();
  await expect(page.getByTestId('cart-total')).toHaveText(`${known.price} ₽`);
});

test('changing the quantity recalculates the total', async ({ page }) => {
  await page.goto('/catalog');
  const known = await firstProduct(page, 'available=true');
  await addToCartFromProductPage(page, known.id);

  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('cart-total')).toHaveText(`${known.price} ₽`);

  await page.getByTestId('cart-item-qty').fill('3');
  await expect(page.getByTestId('cart-total')).toHaveText(`${known.price * 3} ₽`);
});

test('a position is removed from the cart', async ({ page }) => {
  await page.goto('/catalog');
  const first = await firstProduct(page, 'available=true');
  await addToCartFromProductPage(page, first.id);

  const listResponse = await page.request.get('/api/products?available=true&perPage=48');
  const listPage = await listResponse.json();
  const second = listPage.items.find((item: { id: string }) => item.id !== first.id);
  expect(second).toBeDefined();
  await addToCartFromProductPage(page, second.id as string);

  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-item')).toHaveCount(2);

  await page.getByTestId('cart-item').first().getByTestId('cart-item-remove').click();

  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('cart-item').getByText(second.name as string)).toBeVisible();
});

test('the cart contents survive a page reload', async ({ page }) => {
  await page.goto('/catalog');
  const known = await firstProduct(page, 'available=true');
  await addToCartFromProductPage(page, known.id);
  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  const totalBefore = await page.getByTestId('cart-total').innerText();

  await page.reload();

  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('cart-total')).toHaveText(totalBefore);
  // The course stores ONLY the product id and quantity in the cart — no
  // names, no prices (they are read fresh from the catalog).
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cart') ?? '[]'));
  expect(Array.isArray(stored)).toBe(true);
  expect(stored).toHaveLength(1);
  expect(Object.keys(stored[0]).sort()).toEqual(['productId', 'quantity']);
  expect(stored[0].productId).toBe(known.id);
  expect(stored[0].quantity).toBe(1);
});

test('an unavailable product cannot be added to the cart', async ({ page }) => {
  await page.goto('/catalog');
  const unavailable = await firstProduct(page, 'available=false');

  await page.goto(`/products/${unavailable.id}`);

  await expect(page.getByTestId('product-add-to-cart')).toBeDisabled();
  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-empty')).toBeVisible();
});

test('an empty cart shows its state and offers no checkout', async ({ page }) => {
  await page.goto('/cart');

  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await expect(page.getByTestId('cart-checkout')).toHaveCount(0);
});

test('a cart position for a removed product is marked and excluded', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cart', JSON.stringify([{ productId: '999999', quantity: 2 }]));
  });

  await page.goto('/cart');

  await expect(page.getByTestId('cart-item')).toHaveCount(1);

  await expect(page.getByTestId('cart-item')).toContainText('больше нет в каталоге');

  await expect(page.getByTestId('cart-total')).toHaveText(/^(|—|0 ₽)$/);

  await expect(page.getByTestId('cart-item-remove')).toBeVisible();
});

test('a cart position whose product became unavailable is marked', async ({ page }) => {
  const response = await page.request.get('/api/products?available=false&perPage=48');

  const pageData = await response.json();

  const unavailable = pageData.items[0];

  expect(unavailable).toBeDefined();

  await page.addInitScript(() => {
    localStorage.setItem('cart', JSON.stringify([{ productId: '', quantity: 1 }]));
  });

  // The unavailable id is injected after the API read, via the same

  // init-script mechanism but with the real value.

  const productId = unavailable.id;

  await page.addInitScript((id) => {
    localStorage.setItem('cart', JSON.stringify([{ productId: id, quantity: 1 }]));
  }, productId);

  await page.goto('/cart');

  await expect(page.getByTestId('cart-item')).toBeVisible();

  await expect(page.getByTestId('cart-item')).toContainText('стал недоступным');
});

test('a hand-edited storage does not crash the cart', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cart', 'not json at all');
  });

  await page.goto('/cart');

  await expect(page.getByTestId('cart-empty')).toBeVisible();
});

test('the cart page has no horizontal scroll at 390 px width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/cart');
  await expect(page.getByTestId('cart-empty')).toBeVisible();

  const scrollWidth = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  expect(scrollWidth).toBeLessThanOrEqual(390);
});

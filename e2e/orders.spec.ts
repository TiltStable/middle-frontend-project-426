import { expect, test, type Page } from '@playwright/test';

// Registration and sign-in go through the real API endpoints: the tests pin
// the same session-cookie contract the browser uses.
const signUp = async (page: Page, email: string): Promise<void> => {
  const response = await page.request.post('/api/users', {
    data: { email, password: 'secret1' },
  });
  expect(response.status()).toBe(201);
};

const signIn = async (page: Page, email: string): Promise<void> => {
  await page.goto('/signin');
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill('secret1');
  await page.getByTestId('auth-submit').click();
  await expect(page.getByTestId('nav-account')).toBeVisible();
};

const firstProductId = async (page: Page): Promise<string> => {
  const response = await page.request.get('/api/products?available=true&perPage=48');
  const pageData = await response.json();
  const item = pageData.items[0];
  expect(item).toBeDefined();
  return item.id as string;
};

const addProductToCart = async (page: Page, productId: string): Promise<void> => {
  await page.goto(`/products/${productId}`);
  await expect(page.getByTestId('product-add-to-cart')).toBeEnabled();
  await page.getByTestId('product-add-to-cart').click();
};

test('an anonymous visitor cannot check out', async ({ page }) => {
  await page.goto('/catalog');
  const productId = await firstProductId(page);
  await addProductToCart(page, productId);

  await page.goto('/checkout');

  // The checkout route is guarded: an anonymous visitor lands on /signin.
  await expect(page).toHaveURL(/\/signin$/);
});

test('an anonymous visitor cannot open an order success page', async ({ page }) => {
  await page.goto('/orders/999/success');

  // The success page is authorized-only as well: no stuck blank screens.
  await expect(page).toHaveURL(/\/signin$/);
});

test('an authorized user checks out and sees the success page', async ({ page }) => {
  const email = `order-${Date.now()}@example.com`;
  await signUp(page, email);
  await signIn(page, email);
  const productId = await firstProductId(page);
  await addProductToCart(page, productId);

  await page.goto('/checkout');
  await page.getByTestId('checkout-name').fill('Иван Тестов');
  await page.getByTestId('checkout-phone').fill('+7 900 000-00-00');
  await page.getByTestId('checkout-address').fill('ул. Тестовая, 1');
  const createResponse = page.waitForResponse(
    (response) => response.url().includes('/api/orders') && response.request().method() === 'POST',
  );
  await page.getByTestId('checkout-submit').click();
  const response = await createResponse;
  expect(response.status()).toBe(201);

  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByTestId('order-total')).toContainText(/₽/);
  // The cart is emptied after a successful checkout.
  await expect(page.getByTestId('nav-cart')).not.toContainText('(');
});

test('an empty cart cannot be checked out', async ({ page }) => {
  const email = `empty-${Date.now()}@example.com`;
  await signUp(page, email);
  await signIn(page, email);

  await page.goto('/checkout');

  await expect(page).toHaveURL(/\/cart$/);
});

test('the order total matches the sum of positions from the catalog', async ({ page }) => {
  const email = `total-${Date.now()}@example.com`;
  await signUp(page, email);
  await signIn(page, email);
  const productId = await firstProductId(page);
  await addProductToCart(page, productId);

  const priceResponse = await page.request.get(`/api/products/${productId}`);
  const product = await priceResponse.json();
  const expectedTotal = product.price.amount as number;

  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-total')).toHaveText(`${expectedTotal} ₽`);

  await page.getByTestId('cart-checkout').click();
  await page.getByTestId('checkout-name').fill('Иван Тестов');
  await page.getByTestId('checkout-phone').fill('+7 900 000-00-00');
  await page.getByTestId('checkout-address').fill('ул. Тестовая, 1');
  await page.getByTestId('checkout-submit').click();

  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByTestId('order-total')).toContainText(`${expectedTotal} ₽`);
});

test('delivery requires an address, pickup does not ask for one', async ({ page }) => {
  const email = `ship-${Date.now()}@example.com`;
  await signUp(page, email);
  await signIn(page, email);
  const productId = await firstProductId(page);
  await addProductToCart(page, productId);

  await page.goto('/checkout');
  await expect(page.getByTestId('checkout-form')).toBeVisible();
  // delivery is the default method: the address field is shown.
  await expect(page.getByTestId('checkout-address')).toBeVisible();

  await page.getByTestId('checkout-submit').click();
  await expect(page.getByTestId('order-error')).toBeVisible();

  // Switching to pickup hides the address field and lets the order through.
  await page.getByTestId('checkout-method').click();
  await page.getByRole('radio', { name: 'Самовывоз' }).check();
  await expect(page.getByTestId('checkout-address')).toHaveCount(0);
  await page.getByTestId('checkout-submit').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
});

test('an order with an unavailable product is rejected as a whole', async ({ page }) => {
  const email = `unavail-${Date.now()}@example.com`;
  await signUp(page, email);
  await signIn(page, email);

  const listResponse = await page.request.get('/api/products?available=false&perPage=48');
  const listPage = await listResponse.json();
  const unavailable = listPage.items[0];
  expect(unavailable).toBeDefined();

  await page.addInitScript((id) => {
    localStorage.setItem('cart', JSON.stringify([{ productId: id, quantity: 1 }]));
  }, unavailable.id);

  await page.goto('/checkout');
  await page.getByTestId('checkout-name').fill('Иван Тестов');
  await page.getByTestId('checkout-phone').fill('+7 900 000-00-00');
  // A valid form: the address check passes first, so the 400 really comes
  // from the unavailable-items problem, not from address-required.
  await page.getByTestId('checkout-address').fill('ул. Тестовая, 1');

  const createResponse = page.waitForResponse(
    (response) => response.url().includes('/api/orders') && response.request().method() === 'POST',
  );
  await page.getByTestId('checkout-submit').click();
  const response = await createResponse;
  const problem = (await response.json()) as { type: string };

  // The course requires the test to assert the server response code itself.
  expect(response.status()).toBe(400);
  expect(problem.type).toBe('/problems/unavailable-items');

  await expect(page.getByTestId('order-error')).toBeVisible();
});

test('the account shows own orders and not the foreign ones', async ({ page }) => {
  const emailA = `own-${Date.now()}@example.com`;
  await signUp(page, emailA);
  await signIn(page, emailA);
  const productId = await firstProductId(page);
  await addProductToCart(page, productId);

  await page.goto('/checkout');
  await page.getByTestId('checkout-name').fill('Покупатель А');
  await page.getByTestId('checkout-phone').fill('+7 900 000-00-00');
  await page.getByTestId('checkout-address').fill('ул. Тестовая, 1');
  await page.getByTestId('checkout-submit').click();
  await expect(page.getByTestId('order-success')).toBeVisible();

  // A different user sees their own (empty) history, not buyer A's order.
  await page.getByTestId('nav-signout').click();
  const emailB = `other-${Date.now()}@example.com`;
  await signUp(page, emailB);
  await signIn(page, emailB);

  await page.goto('/account');

  await expect(page.getByTestId('account-orders-empty')).toBeVisible();
  await expect(page.getByTestId('account-order-item')).toHaveCount(0);
});

test('an opened order shows the status, lines and the purchase-time total', async ({ page }) => {
  const email = `open-${Date.now()}@example.com`;
  await signUp(page, email);
  await signIn(page, email);
  const productId = await firstProductId(page);
  await addProductToCart(page, productId);

  await page.goto('/checkout');
  await page.getByTestId('checkout-name').fill('Иван Тестов');
  await page.getByTestId('checkout-phone').fill('+7 900 000-00-00');
  await page.getByTestId('checkout-address').fill('ул. Тестовая, 1');
  await page.getByTestId('checkout-submit').click();
  await expect(page.getByTestId('order-success')).toBeVisible();

  await page.goto('/account');
  await expect(page.getByTestId('account-orders')).toBeVisible();
  await page.getByTestId('account-order-toggle').click();

  const item = page.getByTestId('account-order-item').first();
  await expect(item.locator('[data-testid="order-status"]')).toHaveAttribute('data-status', 'paid');
  await expect(item.getByTestId('account-order-line')).toBeVisible();
  await expect(item.getByTestId('account-order-line-qty').first()).toContainText(/1/);
  await expect(item.getByTestId('account-order-line-price').first()).toContainText(/₽/);
  await expect(item.getByTestId('order-total')).toContainText(/₽/);
});

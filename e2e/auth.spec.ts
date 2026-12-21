import { expect, test, type Page } from '@playwright/test';

// The local and CI databases persist between runs, so every scenario
// registers its own address; course checkers may run against a shared
// instance too, and the suffix keeps those runs independent.
const uniqueEmail = (): string =>
  `e2e-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}@example.com`;

// A generated fixture, like the email: these are credentials of throwaway
// e2e accounts, not secrets, and every run gets its own value.
const password = `e2e-secret-${Date.now()}`;

async function registerViaApi(page: Page, email: string): Promise<void> {
  const response = await page.request.post('/api/users', {
    data: { email, password },
  });
  expect(response.status()).toBe(201);
}

async function signUpViaUi(page: Page, email: string): Promise<void> {
  await page.goto('/signup');
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill(password);
  await page.getByTestId('auth-submit').click();
  await expect(page.getByTestId('nav-account')).toBeVisible();
}

test('a new user registers and ends up authorized', async ({ page }) => {
  await signUpViaUi(page, uniqueEmail());

  await expect(page.getByTestId('nav-signout')).toBeVisible();
  await expect(page.getByTestId('nav-signup')).toHaveCount(0);
  await expect(page.getByTestId('nav-signin')).toHaveCount(0);
});

test('a registered user signs in with email and password', async ({ page }) => {
  const email = uniqueEmail();
  await registerViaApi(page, email);

  await page.goto('/signin');
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill(password);
  await page.getByTestId('auth-submit').click();

  await expect(page.getByTestId('nav-account')).toBeVisible();
});

test('an authorized user signs out and loses access to the account page', async ({ page }) => {
  const email = uniqueEmail();
  await registerViaApi(page, email);

  await page.goto('/');
  await expect(page.getByTestId('nav-account')).toBeVisible();
  await page.getByTestId('nav-signout').click();
  await expect(page.getByTestId('nav-signin')).toBeVisible();

  // The server terminated the session: even re-using the old page state the
  // account route must refuse the visitor again.
  await page.goto('/account');
  await expect(page).toHaveURL(/\/signin$/);
});

test('registration with an already registered email is rejected with a clear message', async ({
  page,
}) => {
  const email = uniqueEmail();
  await registerViaApi(page, email);

  await page.goto('/signup');
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill(password);
  await page.getByTestId('auth-submit').click();

  await expect(page.getByTestId('auth-error')).toBeVisible();
  await expect(page.getByTestId('auth-error')).toHaveText(/email is already registered/i);
});

test('sign-in with a wrong password is rejected with a clear message', async ({ page }) => {
  const email = uniqueEmail();
  await registerViaApi(page, email);

  await page.goto('/signin');
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill('totally-wrong-password');
  await page.getByTestId('auth-submit').click();

  await expect(page.getByTestId('auth-error')).toBeVisible();
  await expect(page.getByTestId('auth-error')).toHaveText(/invalid email or password/i);
});

test('authorization survives a page reload', async ({ page }) => {
  const email = uniqueEmail();
  await signUpViaUi(page, email);

  await page.reload();
  await expect(page.getByTestId('nav-account')).toBeVisible();
  await expect(page.getByTestId('nav-signout')).toBeVisible();
});

test('an anonymous visitor cannot open the account page by its direct address', async ({
  page,
}) => {
  await page.goto('/account');

  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByTestId('nav-signin')).toBeVisible();
});

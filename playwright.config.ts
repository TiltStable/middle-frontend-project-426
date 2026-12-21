import { defineConfig } from '@playwright/test';

// The address of the running application comes from the environment only:
// no hardcoded URLs, so local dev server, the built app and CI are all valid
// targets, and the checker can point the tests at its own instance.
const appUrl = process.env.APP_URL;

if (!appUrl) {
  throw new Error(
    'APP_URL is not set. Start the app (make start) and run: APP_URL=http://localhost:8080 make test:e2e',
  );
}

// WHATWG parsing accepts scheme-less values ("localhost:8080" parses as the
// scheme "localhost" with an opaque path), which would silently poison
// baseURL and fail far from the cause, so the protocol is checked with a
// message naming the variable.
const parsedUrl = new URL(appUrl);

if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
  throw new Error(`APP_URL must be an absolute http(s) URL, got: ${appUrl}`);
}

export default defineConfig({
  testDir: './e2e',
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: appUrl,
    // Windows dev machines use the preinstalled Edge; Linux (CI) uses the
    // Playwright chromium build installed via `npx playwright install`.
    channel: process.platform === 'win32' ? 'msedge' : 'chromium',
  },
});

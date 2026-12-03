import { defineConfig, devices } from "@playwright/test";

/**
 * FE-020. End-to-end and accessibility checks against the /mock tree, which
 * renders every screen over fixtures with no backend. Runs against a
 * production build (`npm run build` first), the same bundle that ships.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // next-intl picks the locale from Accept-Language on an unprefixed URL;
    // without this an en-US browser is sent to /en and RU is never tested.
    locale: "ru-RU",
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // The scan page is opened from a sticker, on a phone.
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/robots.txt`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

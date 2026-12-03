import { expect, type Page } from "@playwright/test";
import { NAMESPACES } from "@birlinq/i18n";

/** Every screen the /mock index links to (apps/web/src/app/[locale]/mock/page.tsx). */
export const MOCK_ROUTES = [
  "/mock",
  "/mock/dashboard",
  "/mock/dashboard/qr",
  "/mock/dashboard/qr/qr-1",
  "/mock/dashboard/interactions",
  "/mock/dashboard/business",
  "/mock/dashboard/cards",
  "/mock/dashboard/cards/new",
  "/mock/dashboard/cards/entity-3",
  "/mock/dashboard/cards/entity-5",
  "/mock/dashboard/pricing",
  "/mock/dashboard/profile",
  "/mock/p/demo",
  "/mock/p/demo/qr",
  "/mock/p/k7m2p9xq",
  "/mock/p/h3k9dn4y",
  "/mock/q/PERS1234",
  "/mock/activate",
  "/mock/q/AB12CD34",
  "/mock/q/GEELY001",
  "/mock/login",
  "/mock/register",
  "/mock/forgot-password",
  "/mock/reset-password",
  "/mock/verify-email",
] as const;

/** Public pages, served without /mock: landing, guide, legal. */
export const PUBLIC_ROUTES = ["/", "/guide", "/terms", "/privacy", "/offer", "/consent"] as const;

/** RU has no URL prefix (`localePrefix: "as-needed"`). */
export const LOCALE_PREFIXES = ["", "/kk", "/en"] as const;

/**
 * Collect what a page complains about while it loads: console errors
 * (next-intl reports a missing message there), uncaught exceptions, and
 * failed same-origin responses.
 */
export function watchForProblems(page: Page): () => string[] {
  const problems: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
  page.on("response", (res) => {
    const url = new URL(res.url());
    const sameOrigin = url.origin === new URL(page.url() || res.url()).origin;
    if (sameOrigin && res.status() >= 400) problems.push(`http ${res.status()}: ${url.pathname}`);
  });
  return () => problems;
}

/** Wait until the client components have rendered past their spinners. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main, h1").first()).toBeVisible();
}

/**
 * next-intl renders a message it cannot find as its raw key
 * (`namespace.path.to.key`). A message resolved on the server — page
 * metadata, a server component — never reaches the browser console, so the
 * rendered text and the document title are checked for keys as well.
 */
const RAW_KEY = new RegExp(`\\b(?:${NAMESPACES.join("|")})\\.[A-Za-z][\\w.]*[A-Za-z0-9]\\b`, "g");

export async function rawMessageKeys(page: Page): Promise<string[]> {
  const text = `${await page.title()}\n${await page.locator("body").innerText()}`;
  return [...new Set(text.match(RAW_KEY) ?? [])];
}

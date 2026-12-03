import { expect, test } from "@playwright/test";
import {
  LOCALE_PREFIXES,
  MOCK_ROUTES,
  PUBLIC_ROUTES,
  rawMessageKeys,
  settle,
  watchForProblems,
} from "./support";

/**
 * Every screen renders in every locale without a console error, an uncaught
 * exception or a failed request. This is the render check typecheck and the
 * unit tests cannot give: a component that throws on the fixture data, a
 * message key that exists in no locale, a broken chunk.
 */
for (const prefix of LOCALE_PREFIXES) {
  for (const route of [...PUBLIC_ROUTES, ...MOCK_ROUTES]) {
    const path = `${prefix}${route === "/" && prefix ? "" : route}`;
    test(`renders ${path}`, async ({ page }) => {
      const problems = watchForProblems(page);
      const res = await page.goto(path);
      expect(res?.status(), "document status").toBeLessThan(400);
      await settle(page);
      expect(problems()).toEqual([]);
      expect(await rawMessageKeys(page), "untranslated message keys").toEqual([]);
    });
  }
}

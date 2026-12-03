import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settle } from "./support";

/**
 * WCAG 2.1 A/AA through axe-core on the pages a stranger or a new owner lands
 * on: the landing, the guide, the scan page from a sticker, the public card,
 * activation and the auth forms. A serious or critical violation fails; the
 * cabinet is out of scope for now (FE-020).
 *
 * Fix contrast with the contrast tokens in CONVENTIONS.md, never a hex, and
 * never by excluding a rule here to get green.
 */
const PAGES = [
  "/",
  "/guide",
  "/terms",
  "/mock/q/AB12CD34",
  "/mock/q/PERS1234",
  "/mock/p/demo",
  "/mock/activate",
  "/mock/login",
  "/mock/register",
  "/mock/forgot-password",
];

for (const path of PAGES) {
  test(`no serious accessibility violations on ${path} @mobile`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const blocking = violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => ({
        rule: v.id,
        impact: v.impact,
        targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
      }));
    expect(blocking).toEqual([]);
  });
}

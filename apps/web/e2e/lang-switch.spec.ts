import { expect, test } from "@playwright/test";
import { settle } from "./support";

/**
 * FE-021: the language switcher is links (crawlable), and a click keeps the
 * query string — reset and activation links carry their token there.
 */
test.describe("language switcher @mobile", () => {
  test("is a set of links, one per locale", async ({ page }) => {
    await page.goto("/guide");
    await settle(page);
    const group = page.getByRole("group", { name: "Язык" });
    await expect(group.getByRole("link")).toHaveCount(3);
    await expect(group.getByRole("link", { name: "Рус" })).toHaveAttribute(
      "aria-current",
      "true"
    );
  });

  test("keeps the query string when switching", async ({ page }) => {
    await page.goto("/mock/reset-password?token=abc123#x");
    await settle(page);
    await page.getByRole("group", { name: "Язык" }).getByRole("link", { name: "Eng" }).click();
    await expect(page).toHaveURL(/\/en\/mock\/reset-password\?token=abc123#x$/);
    await expect(
      page.getByRole("group", { name: "Language" }).getByRole("link", { name: "Eng" })
    ).toHaveAttribute("aria-current", "true");
  });
});

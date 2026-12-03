import { expect, test } from "@playwright/test";
import { settle } from "./support";

/** FE-020: the plate field on the sticker page, over the /mock fixtures. */
test.describe("licence plate field @mobile", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/mock/dashboard/qr/qr-1");
    await settle(page);
  });

  const plateField = (page: import("@playwright/test").Page) =>
    page.getByRole("textbox", { name: "Госномер", exact: true });

  const hint = "Казахстанский формат — 123 ABC 02. Иностранный номер сохраните как есть.";

  test("normalises a plate typed on a Russian layout", async ({ page }) => {
    const field = plateField(page);
    await field.fill("");
    await field.pressSequentially("777 хус 17");
    await expect(field).toHaveValue("777XYC17");
    await expect(page.getByText(hint)).toHaveCount(0);
  });

  test("hints, without blocking, on a plate that is not Kazakh", async ({ page }) => {
    const field = plateField(page);
    await field.fill("");
    await field.pressSequentially("А123ВС77");
    await expect(field).toHaveValue("A123BC77");
    await expect(page.getByText(hint)).toBeVisible();
  });
});

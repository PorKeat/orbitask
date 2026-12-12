import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("Orbitask brand shell renders the new mark", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle(/Orbitask/);
  await expect(page.getByRole("link", { name: "Orbitask home" })).toBeVisible();

  const darkLogo = page
    .locator('img[src*="orbitask-logo-dark"]')
    .first();
  await expect(darkLogo).toBeVisible();
  expect(
    await darkLogo.evaluate(
      (image) => (image as HTMLImageElement).naturalWidth,
    ),
  ).toBeGreaterThan(0);

  const body = await page.locator("body").innerText();
  expect(body).toContain("Orbitask");
  expect(body).not.toContain("TrelloKhmer");

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await expect(
    page.locator('img[src*="orbitask-logo-light"]').first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

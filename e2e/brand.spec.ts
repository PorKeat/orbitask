import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("Orbitask brand shell renders the new mark", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle(/Orbitask/);
  await expect(page.getByRole("link", { name: "Orbitask home" })).toBeVisible();

  const darkLogo = page
    .locator('img[src="/brand/orbitask-logo-dark.svg"]')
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

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await expect(
    page.locator('img[src="/brand/orbitask-logo-light.svg"]').first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

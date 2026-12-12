import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("Orbitask brand shell renders the new mark", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle(/Orbitask/);
  await expect(page.getByRole("link", { name: "Orbitask home" })).toBeVisible();

  const mark = page.locator('img[src="/brand/orbitask-mark.svg"]').first();
  await expect(mark).toBeVisible();
  expect(
    await mark.evaluate((image) => (image as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);

  const body = await page.locator("body").innerText();
  expect(body).toContain("Orbitask");
  expect(body).not.toContain("TrelloKhmer");

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

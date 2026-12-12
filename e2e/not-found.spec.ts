import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("404 page fits the viewport and offers recovery links", async ({ page }) => {
  await signIn(page);
  await page.goto("/does-not-exist");

  await expect(
    page.getByRole("heading", { name: "Lost in orbit." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to home" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Boards" })).toBeVisible();
  await expect(page.getByRole("link", { name: "My work" })).toBeVisible();

  const sizes = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    height: window.innerHeight,
    width: window.innerWidth,
  }));
  expect(sizes.scrollHeight).toBeLessThanOrEqual(sizes.height + 1);
  expect(sizes.scrollWidth).toBeLessThanOrEqual(sizes.width + 1);
});

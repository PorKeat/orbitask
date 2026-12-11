import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("TaskFlow brand shell renders the new mark", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle(/TaskFlow/);
  await expect(page.getByRole("link", { name: "TaskFlow home" })).toBeVisible();

  const mark = page.locator('img[src="/brand/taskflow-mark.svg"]').first();
  await expect(mark).toBeVisible();
  expect(
    await mark.evaluate((image) => (image as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);

  const body = await page.locator("body").innerText();
  expect(body).toContain("TaskFlow");
  expect(body).not.toContain("TrelloKhmer");

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("light and dark mode switch, apply to boards, and persist", async ({
  page,
}) => {
  await signIn(page);
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  expect(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
  ).toBe("rgb(245, 247, 251)");
  await page.screenshot({ path: "test-results/theme-home-light.png" });

  const workspaceId = await createWorkspace(
    page,
    uniqueName("Theme Space"),
  );

  const boardName = uniqueName("Theme Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();

  await expect(page.locator("html")).toHaveClass(/light/);
  expect(
    await page
      .locator(".kanban-list")
      .first()
      .evaluate((node) => getComputedStyle(node).backgroundColor),
  ).toBe("rgba(255, 255, 255, 0.74)");

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill("Theme check card");
  await composer.press("Enter");
  await page.getByText("Theme check card", { exact: true }).click();
  const cardDialog = page.getByRole("dialog");
  await expect(cardDialog).toBeVisible();
  await cardDialog.getByRole("button", { name: "Close card" }).click();
  await expect(cardDialog).toBeHidden();

  // Toggle from the user menu as well (mobile path).
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.screenshot({ path: "test-results/theme-board-dark.png" });

  await deleteWorkspace(page, workspaceId);
});

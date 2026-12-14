import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("favorites page and board background preference", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Favorite Space"));
  const boardName = uniqueName("Favorite Board");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardUrl = page.url();

  await expect(
    page.getByRole("button", { name: "Change board background" }),
  ).toHaveCount(0);

  const star = page.getByRole("button", { name: "Star board" });
  await star.hover();
  await expect(
    page.getByRole("tooltip").filter({ hasText: "Star board" }),
  ).toBeVisible();
  await star.click();
  await expect(
    page.getByRole("button", { name: "Unstar board" }),
  ).toBeVisible();
  await page.waitForTimeout(600);

  await page.goto("/favorites");
  await expect(page).toHaveURL(/\/favorites/);
  await expect(
    page.getByRole("main").getByRole("link", { name: boardName }),
  ).toBeVisible();

  await page.goto(boardUrl);
  await page.getByRole("button", { name: "Unstar board" }).click();
  await expect(
    page.getByRole("button", { name: "Star board" }),
  ).toBeVisible();
  await page.waitForTimeout(600);
  await page.goto("/favorites");
  await expect(
    page.getByRole("main").getByRole("link", { name: boardName }),
  ).toHaveCount(0);

  await page.goto(boardUrl);
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Change board background" }).click();
  await page.getByRole("button", { name: "Ocean" }).click();
  await expect(page.getByText("Board background updated.")).toBeVisible();
  await expect(
    page.locator('[data-testid="board-cover-background"]'),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.locator('[data-testid="board-cover-background"]'),
  ).toBeVisible();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Preferences" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("switch", { name: "Use cover as board background" })
    .click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Board preferences updated.")).toBeVisible();
  await expect(
    page.locator('[data-testid="board-cover-background"]'),
  ).toHaveCount(0);

  await deleteWorkspace(page, workspaceId);
});

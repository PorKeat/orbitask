import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("global search opens boards and cards", async ({ page }) => {
  await signIn(page);

  const workspaceName = uniqueName("Search Space");
  const workspaceId = await createWorkspace(page, workspaceName);

  const boardName = uniqueName("Search Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();

  const cardName = uniqueName("Search Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await expect(page.getByText(cardName, { exact: true })).toBeVisible();

  // Search a board.
  await page.getByRole("button", { name: "Search boards and cards" }).click();
  const search = page.getByPlaceholder("Search boards and cards…");
  await search.fill(boardName);
  await page.getByRole("option", { name: new RegExp(boardName) }).click();
  await page.waitForURL(new RegExp(`/b/[^?]+$`), { timeout: 30_000 });

  // Search a card and land on its open detail.
  await page.getByRole("button", { name: "Search boards and cards" }).click();
  await search.fill(cardName);
  const cardResult = page.getByRole("option", { name: new RegExp(cardName) });
  await expect(cardResult).toBeVisible({ timeout: 15_000 });
  await cardResult.click();
  await page.waitForURL(/\/b\/.*\?card=/, { timeout: 30_000 });
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  await deleteWorkspace(page, workspaceId);
});

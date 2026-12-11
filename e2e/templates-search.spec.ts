import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("templates create lists and labels, then search finds the board and card", async ({
  page,
}) => {
  await signIn(page);

  const workspaceName = uniqueName("Template Space");
  const workspaceId = await createWorkspace(page, workspaceName);

  await page.getByRole("link", { name: "Templates" }).click();
  await page.waitForURL(/\/templates/, { timeout: 30_000 });
  await page
    .getByRole("button", { name: /Project Management/ })
    .first()
    .click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Columns and labels/)).toBeVisible();
  await dialog.getByRole("combobox").click();
  await page.getByRole("option", { name: workspaceName }).click();
  await dialog.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await expect(
    page.getByRole("heading", { name: "Project Management" }),
  ).toBeVisible();
  for (const list of ["Backlog", "To Do", "In Progress", "Review", "Done"]) {
    await expect(page.getByText(list, { exact: true })).toBeVisible();
  }
  await expect(page.locator(".kanban-card")).toHaveCount(0);

  const cardName = uniqueName("Template card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await expect(page.getByText(cardName, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Search boards and cards" }).click();
  await page.getByPlaceholder("Search boards and cards…").fill(cardName);
  const result = page.getByRole("option", { name: new RegExp(cardName) });
  await expect(result).toBeVisible({ timeout: 15_000 });
  await result.click();
  await page.waitForURL(/\/b\/.*\?card=/, { timeout: 30_000 });
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  await deleteWorkspace(page, workspaceId);
});

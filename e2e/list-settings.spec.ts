import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("list settings, archive, duplicate, and board preferences", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("List Space"));

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill("List Board");
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];
  const backlog = () =>
    page.locator(".kanban-list").filter({ hasText: "Backlog" }).first();

  // List color.
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "List color" }).click();
  await page
    .getByRole("button", { name: "Color #22A6FF", exact: true })
    .click();
  await page.getByRole("button", { name: "Save color" }).click();
  await expect(page.getByText("List color updated.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "List color" }).click();
  await expect(
    page.getByRole("button", { name: "Color #22A6FF", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Cancel" }).click();

  // Sort cards.
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "Sort cards" }).hover();
  await page.getByRole("menuitemradio", { name: "Due date" }).click();
  await expect(page.getByText("List sorting updated.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "Sort cards" }).hover();
  await expect(
    page.getByRole("menuitemradio", { name: "Due date" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");

  // Collapse persists across reloads.
  await page.getByRole("button", { name: "Collapse Backlog list" }).click();
  await expect(
    backlog().getByRole("button", { name: "Add a card" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Expand Backlog list" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Expand Backlog list" }).click();

  // Archive and restore.
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "Archive list" }).click();
  await expect(page.getByText("List archived.")).toBeVisible();
  await expect(page.locator(".kanban-list")).toHaveCount(4);

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Archived lists" }).click();
  await page.getByRole("button", { name: "Restore" }).first().click();
  await expect(page.getByText("List restored.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".kanban-list")).toHaveCount(5);

  // Duplicate with cards.
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "Duplicate list" }).click();
  await expect(page.getByText("List duplicated.")).toBeVisible();
  await expect(
    page.getByText("Backlog (copy)", { exact: true }),
  ).toBeVisible();

  // Clear completed cards.
  await backlog().getByRole("button", { name: "Add a card" }).click();
  await backlog().getByPlaceholder("Enter a title…").fill("Done card");
  await backlog().getByPlaceholder("Enter a title…").press("Enter");
  await page.getByRole("button", { name: "Done card", exact: true }).click();
  const cardDialog = page.getByRole("dialog");
  await expect(cardDialog).toBeVisible();
  await cardDialog.getByRole("button", { name: "Mark card complete" }).click();
  await page.waitForTimeout(500);
  await cardDialog.getByRole("button", { name: "Close card" }).click();

  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "Clear completed" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Clear cards" })
    .click();
  await expect(page.getByText(/completed card cleared/)).toBeVisible();
  await expect(page.getByText("Done card", { exact: true })).toHaveCount(0);

  // Board preferences.
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Preferences" }).click();
  await page.getByRole("combobox", { name: "Default view" }).click();
  await page.getByRole("option", { name: "Table" }).click();
  await page
    .getByRole("switch", { name: "Show completed cards by default" })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Board preferences updated.")).toBeVisible();

  await page.goto(`/b/${boardId}`);
  await expect(
    page.getByRole("button", { name: "View: Table. Switch view" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Preferences" }).click();
  await expect(
    page.getByRole("switch", { name: "Show completed cards by default" }),
  ).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Escape");

  await deleteWorkspace(page, workspaceId);
});

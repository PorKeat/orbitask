import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("priorities, recurrence, fields, comments, bulk actions, archive, audit, and search", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Feature Space"));
  const boardName = uniqueName("Feature Board");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];

  // Custom field definition.
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: /Manage fields/ }).click();
  const fieldsDialog = page.getByRole("dialog");
  await page.locator("#custom-field-name").fill("Estimate");
  await fieldsDialog.getByRole("button", { name: "Add field" }).click();
  await expect(fieldsDialog.getByText("Estimate", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  const cardName = uniqueName("Feature Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByText(cardName, { exact: true }).click();
  const cardDialog = page.getByRole("dialog");
  await expect(cardDialog).toBeVisible();

  // Priority.
  await cardDialog.getByRole("button", { name: "Edit priority" }).click();
  await page
    .getByRole("menuitemradio", { name: "High", exact: true })
    .click();
  await expect(
    cardDialog.getByRole("button", { name: "Edit priority" }),
  ).toContainText("High");

  // Recurrence.
  await cardDialog.getByRole("button", { name: "Edit recurrence" }).click();
  await page.getByRole("menuitemradio", { name: "Every week" }).click();
  await expect(
    cardDialog.getByRole("button", { name: "Edit recurrence" }),
  ).toContainText("Weekly");

  // Custom field value.
  await cardDialog.getByRole("button", { name: "More fields" }).click();
  const estimate = cardDialog.getByLabel("Estimate");
  await estimate.fill("5");
  await estimate.blur();
  await page.waitForTimeout(500);

  // Comment and mention text.
  await cardDialog
    .getByPlaceholder(/Write a comment/)
    .fill("Searchable widget note for the team.");
  await cardDialog.getByRole("button", { name: "Post comment" }).click();
  await expect(
    cardDialog.getByText("Searchable widget note for the team."),
  ).toBeVisible();
  await expect(
    cardDialog.getByText("Activity", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Bulk select and prioritize.
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Select cards" }).click();
  await page.getByText(cardName, { exact: true }).click();
  await expect(page.getByText("1 selected")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Set priority for selected cards" })
    .click();
  await page.getByRole("option", { name: "Urgent" }).click();
  await expect(page.getByText("1 card updated.")).toBeVisible({
    timeout: 10_000,
  });

  // Bulk move to another list.
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Select cards" }).click();
  await page.getByText(cardName, { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Move selected cards to a list" })
    .click();
  await page.getByRole("option", { name: "Done" }).click();
  await expect(
    page
      .locator(".kanban-list")
      .filter({ hasText: "Done" })
      .first()
      .getByText(cardName, { exact: true }),
  ).toBeVisible({ timeout: 10_000 });

  // Global search finds comments.
  await page.keyboard.press("Meta+k");
  const search = page.getByPlaceholder(/Search boards/).last();
  await search.fill("widget");
  await expect(page.getByText("Comments", { exact: true })).toBeVisible({
    timeout: 10_000,
  });
  await page.keyboard.press("Escape");

  // Archive, restore, and audit trail.
  await page.goto(`/b/${boardId}`);
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Archive board" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Archive board" })
    .click();
  await page.waitForURL((url) => url.pathname === `/w/${workspaceId}`, {
    timeout: 30_000,
  });

  await page.goto(`/w/${workspaceId}/settings`);
  await expect(
    page.getByRole("heading", { name: "Archived boards" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByText("Board restored.")).toBeVisible();

  await page.goto(`/w/${workspaceId}/activity`);
  await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
  await expect(page.getByText(/Created board/)).toBeVisible();

  await deleteWorkspace(page, workspaceId);
});

import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("card detail keeps extras collapsed until requested", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Card Detail"));
  const boardName = uniqueName("Detail Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    const cardName = uniqueName("Detail Card");
    await page.getByRole("button", { name: "Add a card" }).first().click();
    const composer = page.getByPlaceholder("Enter a title…").first();
    await composer.fill(cardName);
    await composer.press("Enter");
    await page
      .getByRole("button", { name: new RegExp(`^${cardName}`) })
      .first()
      .click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "More fields" }),
    ).toBeVisible();
    await expect(dialog.getByText("Definition of Done")).toBeHidden();
    await expect(dialog.getByText("Location", { exact: true })).toBeHidden();

    await dialog.getByRole("button", { name: "More fields" }).click();
    await expect(
      dialog.getByText("Definition of Done"),
    ).toBeVisible();
    await expect(dialog.getByText("Location", { exact: true })).toBeVisible();

    await dialog
      .getByRole("button", { name: "Add checklist" })
      .first()
      .click();
    await expect(dialog.getByPlaceholder("Checklist title")).toBeVisible();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});

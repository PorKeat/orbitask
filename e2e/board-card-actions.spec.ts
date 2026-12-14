import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("board cards expose rename and delete actions", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Board Actions"));
  const boardName = uniqueName("Actions Board");
  const renamed = uniqueName("Renamed Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    await page.goto(`/w/${workspaceId}`);
    const main = page.getByRole("main");
    await expect(main.getByText(boardName, { exact: true })).toBeVisible();

    await page
      .getByRole("button", { name: `Board actions for ${boardName}` })
      .click();
    await page.getByRole("menuitem", { name: "Rename board" }).click();
    const renameDialog = page.getByRole("dialog", { name: "Rename board" });
    await expect(renameDialog).toBeVisible();
    await renameDialog.getByLabel("Board name").fill(renamed);
    await renameDialog.getByRole("button", { name: "Save" }).click();

    await expect(
      page.getByRole("button", { name: `Board actions for ${renamed}` }),
    ).toBeVisible();
    await expect(main.getByText(renamed, { exact: true })).toBeVisible();

    await page
      .getByRole("button", { name: `Board actions for ${renamed}` })
      .click();
    await page.getByRole("menuitem", { name: "Delete board" }).click();
    const deleteDialog = page.getByRole("alertdialog");
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Delete board" }).click();

    await expect(
      page.getByRole("button", { name: `Board actions for ${renamed}` }),
    ).toHaveCount(0);
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});

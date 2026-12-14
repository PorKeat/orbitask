import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("shares a board link and opens the workspace invite", async ({ page }) => {
  await signIn(page);
  const workspaceName = uniqueName("Share Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  const boardName = uniqueName("Share Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    await page.getByRole("button", { name: "Share board" }).click();
    await expect(
      page.getByRole("heading", { name: `Share “${boardName}”` }),
    ).toBeVisible();
    const shareDialog = page.getByRole("dialog");
    await expect(
      shareDialog.getByText("Workspace", { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: /Make board public/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Make public & copy" })
      .click();
    await expect(
      page.getByText("Board is public. The link can now be shared."),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByLabel("Board share link")).toHaveValue(/\/share\//);

    await page.getByRole("button", { name: "Invite to workspace" }).click();
    await expect(
      page.getByRole("heading", { name: `Add people to “${workspaceName}”` }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Search people" }),
    ).toBeVisible();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});

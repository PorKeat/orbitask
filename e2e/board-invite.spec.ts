import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("invites a board-only viewer and keeps the board read-only", async ({
  browser,
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page);
  const workspaceName = uniqueName("Board Invite Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  const boardName = uniqueName("Board Invite Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    await page.getByRole("button", { name: "Share board" }).click();
    await page.getByRole("button", { name: "Generate invite link" }).click();
    const inviteInput = page.getByLabel("Board invite link");
    await expect(inviteInput).toBeVisible();
    const inviteLink = await inviteInput.inputValue();
    expect(inviteLink).toContain("/board-invite/");
    await page.getByRole("button", { name: "Close", exact: true }).click();

    const bobContext = await browser.newContext();
    const bobPage = await bobContext.newPage();
    await signIn(bobPage, "bob", "bob");
    await bobPage.goto(inviteLink);
    await expect(
      bobPage.getByRole("heading", { name: boardName }),
    ).toBeVisible();
    await bobPage.getByRole("button", { name: "Join board" }).click();
    await bobPage.waitForURL(/\/b\//, { timeout: 30_000 });

    await expect(
      bobPage.getByRole("heading", { name: boardName }),
    ).toBeVisible();
    await expect(
      bobPage.getByRole("button", { name: "Add a card" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("button", { name: "Add another list" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("button", { name: "Share board" }),
    ).toHaveCount(0);

    await bobContext.close();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});

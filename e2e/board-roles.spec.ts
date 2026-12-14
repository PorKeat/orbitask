import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("board invites grant editor and commenter access", async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await signIn(page);
  const workspaceName = uniqueName("Board Role Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  const boardName = uniqueName("Board Role Board");

  async function createInvite(role: "Editor" | "Commenter") {
    await page.getByRole("button", { name: "Share board" }).click();
    await page.getByRole("combobox", { name: "Board role" }).click();
    await page.getByRole("option", { name: role }).click();
    await page.getByRole("button", { name: "Generate invite link" }).click();
    const input = page.getByLabel("Board invite link");
    await expect(input).toBeVisible();
    const link = await input.inputValue();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    return link;
  }

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    const editorLink = await createInvite("Editor");
    const danContext = await browser.newContext();
    const danPage = await danContext.newPage();
    await signIn(danPage, "dave", "dave");
    await danPage.goto(editorLink);
    await danPage.getByRole("button", { name: "Join board" }).click();
    await danPage.waitForURL(/\/b\//, { timeout: 30_000 });
    await expect(
      danPage.getByRole("button", { name: "Add a card" }).first(),
    ).toBeVisible();
    await expect(
      danPage.getByRole("button", { name: "Share board" }),
    ).toHaveCount(0);

    await danPage.getByRole("button", { name: "Add a card" }).first().click();
    const composer = danPage.getByPlaceholder("Enter a title…").first();
    await composer.fill("Editor added card");
    await composer.press("Enter");
    await expect(
      danPage.getByRole("button", { name: "Editor added card", exact: true }),
    ).toBeVisible();
    await danContext.close();

    const commenterLink = await createInvite("Commenter");
    const erinContext = await browser.newContext();
    const erinPage = await erinContext.newPage();
    await signIn(erinPage, "erin", "erin");
    await erinPage.goto(commenterLink);
    await erinPage.getByRole("button", { name: "Join board" }).click();
    await erinPage.waitForURL(/\/b\//, { timeout: 30_000 });
    await expect(
      erinPage.getByRole("button", { name: "Add a card" }),
    ).toHaveCount(0);
    await erinPage
      .getByRole("button", { name: "Editor added card", exact: true })
      .click();
    await expect(
      erinPage.getByPlaceholder(/Write a comment/),
    ).toBeVisible();
    await erinContext.close();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});

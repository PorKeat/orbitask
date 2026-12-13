import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("My Work refreshes while idle when a teammate edits a card", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Idle Space"));

  // Add Bob to the workspace so a second real user can change the card.
  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  await page
    .getByPlaceholder("Search by name, username, or email")
    .fill("bob");
  const invite = page.getByRole("button", { name: "Invite", exact: true });
  await expect(invite).toBeVisible({ timeout: 15_000 });
  await invite.click();
  await expect(page.getByText(/is now a member/)).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press("Escape");

  await page.goto(`/w/${workspaceId}`);
  const boardName = uniqueName("Idle Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];

  const cardName = uniqueName("Idle Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByText(cardName, { exact: true }).click();
  const cardDialog = page.getByRole("dialog");
  await cardDialog.getByRole("button", { name: "Edit assignees" }).click();
  const assignMe = page.getByRole("button", { name: "Assign to me" });
  if (await assignMe.count()) {
    await assignMe.click();
    await page.waitForTimeout(700);
  }
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.goto("/my-work");
  const myWorkCard = page
    .locator("#main-content")
    .getByText(cardName, { exact: true });
  await expect(myWorkCard.first()).toBeVisible();

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");
  await bobPage.goto(`/b/${boardId}`);
  await expect(
    bobPage.getByRole("heading", { name: boardName }),
  ).toBeVisible();
  await expect(bobPage.locator(".kanban-list")).toHaveCount(5);
  await bobPage.getByText(cardName, { exact: true }).click();
  await bobPage
    .getByRole("dialog")
    .getByRole("button", { name: "Mark card complete" })
    .click();
  await bobPage.keyboard.press("Escape");

  // Alice never navigates or reloads: the app shell's user socket refreshes it.
  await expect(myWorkCard).toHaveCount(0, {
    timeout: 15_000,
  });

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

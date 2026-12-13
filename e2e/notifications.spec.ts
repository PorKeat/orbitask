import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("mentions create a persisted notification that can be marked read", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Notify Space"));

  // Add Bob as a workspace member so he can open the board.
  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  const search = page.getByPlaceholder("Search by name, username, or email");
  await search.fill("bob");
  const inviteButton = page.getByRole("button", { name: "Invite", exact: true });
  await expect(inviteButton).toBeVisible({ timeout: 15_000 });
  await inviteButton.click();
  await expect(page.getByText(/is now a member/)).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press("Escape");

  await page.goto(`/w/${workspaceId}`);
  const boardName = uniqueName("Notify Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardUrl = page.url();

  const cardName = uniqueName("Notify Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByRole("button", { name: cardName, exact: true }).click();

  const card = page.getByRole("dialog");
  await card
    .getByPlaceholder(/Write a comment/)
    .fill("@Bob Chen please review this card");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText(/please review this card/)).toBeVisible();
  await page.keyboard.press("Escape");

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");
  await bobPage.goto(boardUrl);
  const bell = bobPage.getByRole("button", { name: /Notifications, 1 unread/ });
  await expect(bell).toBeVisible({ timeout: 15_000 });
  await bell.click();
  const popover = bobPage.getByText(/mentioned you on/);
  await expect(popover).toBeVisible();

  await bobPage.getByRole("link", { name: /mentioned you on/ }).click();
  await bobPage.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(
    bobPage.getByRole("button", { name: "Notifications" }),
  ).toBeVisible({ timeout: 15_000 });

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("collaboration: presence and card edits update live", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Live Space"));

  const boardName = uniqueName("Live Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardUrl = page.url();

  const cardName = uniqueName("Live Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await expect(page.getByText(cardName, { exact: true })).toBeVisible();

  // Create a one-time link for Bob.
  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  await page.getByRole("tab", { name: "Invite link" }).click();
  await page.getByRole("button", { name: /Generate invite link/i }).click();
  const inviteLink = await page.locator("#invite-link").inputValue();
  await page.getByRole("button", { name: "Done" }).click();

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await bobPage.goto(inviteLink);
  await bobPage.getByRole("link", { name: /Sign in to join/i }).click();
  await bobPage.waitForURL(/\/login/, { timeout: 30_000 });
  await bobPage.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await bobPage.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await bobPage.fill("#username", "bob");
  await bobPage.fill("#password", "bob");
  await bobPage.click("#kc-login");
  await bobPage.waitForURL(/\/invite\//, { timeout: 60_000 });
  await bobPage.getByRole("button", { name: "Join workspace" }).click();
  await bobPage.waitForURL(new RegExp(`/w/${workspaceId}`), {
    timeout: 30_000,
  });

  await page.goto(boardUrl);
  await bobPage.goto(boardUrl);

  // Both sockets must be connected before we test the edit propagation.
  await expect(page.getByLabel("Bob Chen, online")).toBeVisible({
    timeout: 15_000,
  });
  await expect(bobPage.getByLabel("Alice Nguyen, online")).toBeVisible({
    timeout: 15_000,
  });

  const updatedTitle = `${cardName} live`;
  await bobPage
    .getByRole("button", { name: new RegExp(`^${cardName}`) })
    .click();
  const bobDialog = bobPage.getByRole("dialog");
  const titleArea = bobDialog.locator("textarea").nth(0);
  await titleArea.fill(updatedTitle);
  await titleArea.press("Tab");
  await bobPage.waitForTimeout(800);
  await bobPage.keyboard.press("Escape");

  await expect(page.getByText(updatedTitle, { exact: true })).toBeVisible({
    timeout: 15_000,
  });

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

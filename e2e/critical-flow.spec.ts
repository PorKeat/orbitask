import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("team workflow: workspace → board → card → upload → filters", async ({
  page,
}) => {
  await signIn(page);

  const workspaceName = uniqueName("E2E Space");
  const boardName = uniqueName("E2E Board");
  const cardName = uniqueName("E2E Card");
  const editedTitle = `${cardName} edited`;

  const workspaceId = await createWorkspace(page, workspaceName);
  await expect(page.getByRole("heading", { name: workspaceName })).toBeVisible();

  // Create a board from the workspace grid.
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();

  // Create a card inline.
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  const cardButton = page.getByRole("button", {
    name: new RegExp(`^${cardName}`),
  });
  await expect(cardButton).toBeVisible();

  // Open details, edit, assign, upload.
  await cardButton.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const titleArea = dialog.locator("textarea").nth(0);
  await titleArea.fill(editedTitle);
  await titleArea.press("Tab");
  await page.waitForTimeout(1000);

  await dialog
    .getByRole("button", { name: "Add a more detailed description…" })
    .click();
  const description = dialog.getByPlaceholder(
    "Add a more detailed description…",
  );
  await description.fill("Saved by the Playwright critical-flow test.");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "Edit assignees" }).click();
  const assignMe = page.getByRole("button", { name: "Assign to me" });
  if (await assignMe.count()) {
    await assignMe.click();
    await page.waitForTimeout(700);
  }
  await page.keyboard.press("Escape");

  await dialog.locator('input[type="file"]').setInputFiles({
    name: "e2e-cover.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(dialog.getByText("e2e-cover.png")).toBeVisible({
    timeout: 20_000,
  });

  // Mark complete from the card context menu, then verify filters.
  await dialog.getByRole("button", { name: "Close card" }).click();
  await expect(dialog).toBeHidden();
  const editedCard = page.getByRole("button", {
    name: new RegExp(`^${editedTitle}`),
  });
  await expect(editedCard).toBeVisible();
  await editedCard.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mark complete" }).click();
  await page.waitForTimeout(900);

  await page.getByRole("button", { name: /^Filter/ }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(editedCard).toHaveCount(0);
  await page.getByRole("button", { name: "Completed", exact: true }).click();
  await expect(editedCard).toBeVisible();
  await page.getByRole("button", { name: "Any", exact: true }).click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.keyboard.press("Escape");

  // Persistence after a full reload.
  await page.reload();
  const persistedCard = page.getByRole("button", {
    name: new RegExp(`^${editedTitle}`),
  });
  await expect(persistedCard).toBeVisible();
  await persistedCard.click();
  const persistedDialog = page.getByRole("dialog");
  await expect(
    persistedDialog.getByText("Saved by the Playwright critical-flow test."),
  ).toBeVisible();

  // Reopen the card and verify it appears in the My work queue.
  await persistedDialog.getByRole("button", { name: "Close card" }).click();
  await expect(persistedDialog).toBeHidden();
  await persistedCard.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mark incomplete" }).click();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: /My work/ }).click();
  await page.waitForURL(/\/my-work/, { timeout: 30_000 });
  const myWorkCard = page.getByRole("link", {
    name: new RegExp(`^${editedTitle}`),
  });
  await expect(myWorkCard).toBeVisible();
  await myWorkCard.click();
  const myWorkDialog = page.getByRole("dialog");
  await expect(myWorkDialog).toBeVisible();
  await myWorkDialog.getByRole("button", { name: "Close card" }).click();
  await expect(myWorkDialog).toBeHidden();

  await deleteWorkspace(page, workspaceId);
  await expect(page.getByText(workspaceName)).toHaveCount(0);
});

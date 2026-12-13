import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("cards can be archived, restored, and permanently deleted", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Archive Space"));
  const boardName = uniqueName("Archive Board");
  const cardName = uniqueName("Archive Card");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await expect(
    page.getByRole("button", { name: cardName, exact: true }),
  ).toBeVisible();

  async function archiveCard() {
    await page.getByRole("button", { name: cardName, exact: true }).click();
    const card = page.getByRole("dialog");
    await card.getByRole("button", { name: "Card actions" }).click();
    await page.getByRole("menuitem", { name: "Archive card" }).click();
    await expect(page.getByText("Card archived.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: cardName, exact: true }),
    ).toHaveCount(0);
  }

  await archiveCard();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Archived cards" }).click();
  let archived = page.getByRole("dialog");
  await expect(archived.getByText(cardName, { exact: true })).toBeVisible();
  await archived.getByRole("button", { name: `Restore ${cardName}` }).click();
  await expect(page.getByText("Card restored.")).toBeVisible();
  await archived.getByRole("button", { name: "Close" }).click();
  await expect(
    page.getByRole("button", { name: cardName, exact: true }),
  ).toBeVisible();

  await archiveCard();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Archived cards" }).click();
  archived = page.getByRole("dialog");
  await archived
    .getByRole("button", { name: `Delete ${cardName} permanently` })
    .click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByText("Card permanently deleted.")).toBeVisible();
  await archived.getByRole("button", { name: "Close" }).click();
  await expect(
    page.getByRole("button", { name: cardName, exact: true }),
  ).toHaveCount(0);

  await deleteWorkspace(page, workspaceId);
});

import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

async function drag(page: Page, source: Locator, target: Locator) {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("Drag source or target is not visible.");

  await page.mouse.move(from.x + from.width / 2, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + 16, {
    steps: 4,
  });
  await page.mouse.move(to.x + to.width / 2, to.y + 24, { steps: 14 });
  await page.waitForTimeout(180);
  await page.mouse.up();
  await page.waitForTimeout(700);
}

test("card moves and new cards made offline sync when the connection returns", async ({
  context,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Offline Space"));
  const boardName = uniqueName("Offline Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  const movedCard = uniqueName("Offline Move");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(movedCard);
  await composer.press("Enter");
  await expect(
    page.getByRole("button", { name: movedCard, exact: true }),
  ).toBeVisible();

  await page.waitForTimeout(500);
  await context.setOffline(true);

  const readyList = page
    .locator(".kanban-list")
    .filter({ hasText: "Ready" })
    .first();
  await drag(
    page,
    page.getByRole("button", { name: movedCard, exact: true }),
    readyList,
  );
  await expect(page.getByText("Card move queued for sync.")).toBeVisible();

  const queuedCard = uniqueName("Offline New");
  await page
    .locator(".kanban-list")
    .filter({ hasText: "Backlog" })
    .first()
    .getByRole("button", { name: "Add a card" })
    .click();
  await page.getByPlaceholder("Enter a title…").first().fill(queuedCard);
  await page.getByPlaceholder("Enter a title…").first().press("Enter");
  await expect(page.getByText(/queued. It will appear after sync/)).toBeVisible();
  await expect(page.getByText(/2 changes waiting to sync/)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/2 offline changes synced/)).toBeVisible({
    timeout: 20_000,
  });

  await page.reload();
  await expect(
    page
      .locator(".kanban-list")
      .filter({ hasText: "Ready" })
      .first()
      .getByText(movedCard, { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("button", { name: queuedCard, exact: true }),
  ).toBeVisible();

  await deleteWorkspace(page, workspaceId);
});

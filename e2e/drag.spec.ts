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

test("dragging reorders lists and moves cards between lists", async ({
  page,
}) => {
  await signIn(page);

  const workspaceId = await createWorkspace(page, uniqueName("Drag Space"));
  const boardName = uniqueName("Drag Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();

  // Add a card and drag it into Done.
  const cardName = uniqueName("Drag Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await expect(page.getByText(cardName, { exact: true })).toBeVisible();

  const doneList = page
    .locator(".kanban-list")
    .filter({ hasText: "Done" })
    .first();
  await drag(
    page,
    page.getByRole("button", { name: new RegExp(`^${cardName}`) }).first(),
    doneList,
  );
  await expect(doneList.getByText(cardName, { exact: true })).toBeVisible();

  // Drag the Backlog list past Review / QA, then confirm it persists.
  await page.reload();
  await page.waitForTimeout(700);
  const backlogTitle = page
    .getByRole("button", { name: /^Backlog \d+/ })
    .first();
  const reviewTitle = page
    .getByRole("button", { name: /^Review \/ QA \d+/ })
    .first();
  await drag(page, backlogTitle, reviewTitle);

  await page.reload();
  await page.waitForTimeout(700);
  const order = await page
    .locator(".kanban-list")
    .allInnerTexts()
    .then((items) => items.map((item) => item.split("\n")[0].trim()));
  expect(order.indexOf("Backlog")).toBeGreaterThan(
    order.indexOf("Review / QA"),
  );
  await expect(
    page
      .locator(".kanban-list")
      .filter({ hasText: "Done" })
      .first()
      .getByText(cardName, { exact: true }),
  ).toBeVisible();

  // Explicit list actions make reordering available without a drag handle.
  const backlogIndex = order.indexOf("Backlog");
  expect(backlogIndex).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Backlog list menu" }).click();
  await page.getByRole("menuitem", { name: "Move left" }).click();
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForTimeout(600);
  const menuOrder = await page
    .locator(".kanban-list")
    .allInnerTexts()
    .then((items) => items.map((item) => item.split("\n")[0].trim()));
  expect(menuOrder.indexOf("Backlog")).toBe(backlogIndex - 1);

  await deleteWorkspace(page, workspaceId);
});

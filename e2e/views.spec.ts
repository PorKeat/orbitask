import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  switchBoardView,
  uniqueName,
} from "./helpers";

test("methodology views, sprints, table, calendar, timeline, dashboard, and map", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Views Space"));
  const boardName = uniqueName("Views Board");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("combobox", { name: "Methodology" }).click();
  await page
    .getByRole("option", { name: "Scrum — sprints and backlog" })
    .click();
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];

  const cardName = uniqueName("Views Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");

  // Backlog: create, assign, start, and complete a sprint.
  await switchBoardView(page, "Backlog");
  await page.waitForURL(/view=backlog/);
  await page.getByRole("button", { name: "New sprint" }).click();
  await page.locator("#sprint-name").fill("Sprint One");
  await page.getByRole("button", { name: "Create sprint" }).click();
  await expect(page.getByText("Sprint One", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: `Move ${cardName}` }).click();
  await page
    .getByRole("menuitem", { name: "Sprint One" })
    .click();
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("active", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Complete sprint" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Complete sprint" })
    .click();
  await expect(page.getByText("completed", { exact: true })).toBeVisible();

  // Table: edit priority and story points.
  await switchBoardView(page, "Table");
  await page.waitForURL(/view=table/);
  const row = page.locator("tr").filter({ hasText: cardName });
  await row.getByRole("combobox").nth(1).click();
  await page.getByRole("option", { name: "High" }).click();
  const points = row.getByLabel(`Story points for ${cardName}`);
  await points.fill("8");
  await points.blur();
  await page.waitForTimeout(800);
  await page.reload();
  await expect(
    page
      .locator("tr")
      .filter({ hasText: cardName })
      .getByRole("combobox")
      .nth(1),
  ).toContainText("High");

  // Give the card a due date and location from the card detail.
  await page.locator("tr").filter({ hasText: cardName }).getByRole("button", { name: cardName, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Edit due date" }).click();
  const target = new Date();
  target.setDate(target.getDate() + 3);
  const dayKey = `${target.getMonth() + 1}/${target.getDate()}/${target.getFullYear()}`;
  await page
    .locator(`[data-slot=popover-content] button[data-day="${dayKey}"]`)
    .click();
  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "More fields" }).click();
  await dialog.getByLabel("Location name").fill("Phnom Penh");
  await dialog.getByLabel("Latitude").fill("11.5564");
  await dialog.getByLabel("Longitude").fill("104.9282");
  await dialog.getByLabel("Longitude").blur();
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");

  // Calendar, timeline, dashboard, and map render real data.
  await switchBoardView(page, "Calendar");
  await expect(page.getByText(cardName, { exact: true }).first()).toBeVisible();
  await switchBoardView(page, "Timeline");
  await expect(page.getByText(cardName, { exact: true }).first()).toBeVisible();
  await switchBoardView(page, "Dashboard");
  await expect(page.getByText("Sprint burndown")).toBeVisible();
  await expect(page.getByText("Velocity")).toBeVisible();
  await switchBoardView(page, "Map");
  await expect(
    page.getByRole("heading", { name: "Located cards" }),
  ).toBeVisible();
  await expect(page.getByText(cardName, { exact: true }).first()).toBeVisible();

  // Methodology switch.
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: /Methodology/ }).click();
  await page.getByRole("combobox").last().click();
  await page
    .getByRole("option", { name: "Kanban — continuous flow" })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: /^View:/ }).click();
  await expect(
    page.getByRole("menu").getByText("Kanban", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await deleteWorkspace(page, workspaceId);
});

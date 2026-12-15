import { expect, test, type Page } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

async function createBoard(
  page: Page,
  workspaceId: string,
  name: string,
  methodology: string,
) {
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.waitForTimeout(400);
  await page.locator("#board-name").fill(name);
  await page.getByRole("combobox", { name: "Methodology" }).click();
  await page.getByRole("option", { name: methodology }).click();
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  return new URL(page.url()).pathname.split("/")[2];
}

async function addCard(page: Page, listTitle: string, title: string) {
  const list = page
    .locator(".kanban-list")
    .filter({ hasText: listTitle })
    .first();
  await list.getByRole("button", { name: "Add a card" }).click();
  const composer = list.getByPlaceholder("Enter a title…").first();
  await composer.fill(title);
  await composer.press("Enter");
  await expect(
    page.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
}

async function selectCards(page: Page, titles: string[]) {
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Select cards" }).click();
  for (const title of titles) {
    await page.getByRole("button", { name: title, exact: true }).click();
  }
}

async function bulkMove(page: Page, listTitle: string) {
  await page
    .getByRole("combobox", { name: "Move selected cards to a list" })
    .click();
  await page.getByRole("option", { name: listTitle, exact: true }).click();
}

test("methodology profiles drive columns, views, WIP, and gates", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page);
  const workspaceId = await createWorkspace(
    page,
    uniqueName("Methodology Space"),
  );

  // Kanban: flow columns, WIP limits, no Backlog view.
  await createBoard(
    page,
    workspaceId,
    "Kanban Board",
    "Kanban — continuous flow",
  );
  await page.getByRole("button", { name: /^View:/ }).click();
  await expect(page.getByRole("menuitem", { name: "Backlog" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const inProgress = page
    .locator(".kanban-list")
    .filter({ hasText: "In Progress" })
    .first();
  await expect(inProgress).toContainText("0/3");

  for (const title of ["K1", "K2", "K3", "K4"]) {
    await addCard(page, "Backlog", title);
  }
  await selectCards(page, ["K1", "K2", "K3"]);
  await bulkMove(page, "In Progress");
  await expect(page.getByText("3 cards updated.")).toBeVisible({
    timeout: 10_000,
  });

  await selectCards(page, ["K4"]);
  await bulkMove(page, "In Progress");
  await expect(page.getByText(/WIP limit/)).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page
      .locator(".kanban-list")
      .filter({ hasText: "Backlog" })
      .first()
      .getByText("K4", { exact: true }),
  ).toBeVisible();

  // Scrum: sprints and backlog stay available.
  await createBoard(
    page,
    workspaceId,
    "Scrum Board",
    "Scrum — sprints and backlog",
  );
  await page.getByRole("button", { name: /^View:/ }).click();
  await expect(page.getByRole("menuitem", { name: "Backlog" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.locator(".kanban-list").filter({ hasText: "To Do" }).first(),
  ).toBeVisible();

  // Waterfall: default Timeline, phase columns, dependency gate.
  const waterfallId = await createBoard(
    page,
    workspaceId,
    "Waterfall Board",
    "Waterfall — phases and milestones",
  );
  await expect(
    page.getByRole("button", { name: "View: Timeline. Switch view" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^View:/ }).click();
  await expect(page.getByRole("menuitem", { name: "Backlog" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto(`/b/${waterfallId}?view=board`);
  await addCard(page, "Requirements & Specification", "Phase One");
  await addCard(page, "System & Architecture Design", "Phase Two");
  await page.getByRole("button", { name: "Phase Two", exact: true }).click();
  const waterfallCard = page.getByRole("dialog");
  await waterfallCard.getByRole("button", { name: "More fields" }).click();
  await waterfallCard.getByRole("button", { name: "Add blocker" }).click();
  await page
    .getByRole("button", { name: "Phase One", exact: true })
    .last()
    .click();
  await expect(
    waterfallCard.getByRole("button", {
      name: "Remove blocker Phase One",
    }),
  ).toBeVisible();
  await waterfallCard.getByRole("button", { name: "Close" }).click();
  await expect(waterfallCard).toBeHidden();

  await selectCards(page, ["Phase Two"]);
  await bulkMove(page, "Implementation / Build");
  await expect(page.getByText(/blocked by/i)).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page
      .locator(".kanban-list")
      .filter({ hasText: "System & Architecture Design" })
      .first()
      .getByText("Phase Two", { exact: true }),
  ).toBeVisible();

  // Agile: acceptance criteria gate.
  await createBoard(
    page,
    workspaceId,
    "Agile Board",
    "Agile / XP — stories and iterations",
  );
  await addCard(page, "Backlog", "Story One");
  await selectCards(page, ["Story One"]);
  await bulkMove(page, "In Progress");
  await expect(page.getByText(/Add acceptance criteria/)).toBeVisible({
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Clear selection" }).click();
  await page.getByRole("button", { name: "Story One", exact: true }).click();
  const agileCard = page.getByRole("dialog");
  const criteria = agileCard.getByRole("textbox", {
    name: "Acceptance criteria",
  });
  await criteria.fill("As a user, I can see the board.");
  await criteria.blur();
  await page.waitForTimeout(800);
  await agileCard.getByRole("button", { name: "Close" }).click();
  await expect(agileCard).toBeHidden();
  await selectCards(page, ["Story One"]);
  await bulkMove(page, "In Progress");
  await expect(page.getByText("1 card updated.")).toBeVisible({
    timeout: 10_000,
  });

  // Hybrid: default Timeline and milestone gate.
  const hybridId = await createBoard(
    page,
    workspaceId,
    "Hybrid Board",
    "Hybrid — board plus milestones",
  );
  await expect(
    page.getByRole("button", { name: "View: Timeline. Switch view" }),
  ).toBeVisible();
  await page.goto(`/b/${hybridId}?view=board`);
  await addCard(page, "Backlog", "Task One");
  await selectCards(page, ["Task One"]);
  await bulkMove(page, "In Progress");
  await expect(page.getByText(/to a milestone first/i)).toBeVisible({
    timeout: 10_000,
  });

  await page.goto(`/b/${hybridId}?view=dashboard`);
  const milestoneSection = page
    .locator("section")
    .filter({ hasText: "Milestones" })
    .first();
  await milestoneSection.getByRole("button", { name: "Add" }).click();
  await page.locator("#milestone-name").fill("Release 1");
  await page.getByRole("button", { name: "Milestone date" }).click();
  const target = new Date();
  target.setDate(target.getDate() + 3);
  const dayKey = `${target.getMonth() + 1}/${target.getDate()}/${target.getFullYear()}`;
  await page
    .locator(`[data-slot=popover-content] button[data-day="${dayKey}"]`)
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add milestone" })
    .click();
  await expect(page.getByText("Milestone added.")).toBeVisible({
    timeout: 10_000,
  });

  await page.goto(`/b/${hybridId}?view=board`);
  await page.getByRole("button", { name: "Task One", exact: true }).click();
  const hybridCard = page.getByRole("dialog");
  await hybridCard.getByRole("combobox", { name: "Milestone" }).click();
  await page.getByRole("option", { name: "Release 1", exact: true }).click();
  await page.waitForTimeout(800);
  await hybridCard.getByRole("button", { name: "Close" }).click();
  await expect(hybridCard).toBeHidden();
  await selectCards(page, ["Task One"]);
  await bulkMove(page, "In Progress");
  await expect(page.getByText("1 card updated.")).toBeVisible({
    timeout: 10_000,
  });

  await deleteWorkspace(page, workspaceId);
});

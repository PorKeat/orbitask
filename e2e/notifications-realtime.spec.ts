import "dotenv/config";

import { expect, test, type Page } from "@playwright/test";

import { prisma } from "../src/lib/db";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

async function addWorkspaceMember(
  page: Page,
  workspaceId: string,
  query: string,
) {
  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  const search = page.getByPlaceholder("Search by name, username, or email");
  await search.fill(query);
  const invite = page.getByRole("button", { name: "Invite", exact: true });
  await expect(invite).toBeVisible({ timeout: 15_000 });
  await invite.click();
  await expect(page.getByText(/is now a member/)).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press("Escape");
}

async function createBoardWithCard(
  page: Page,
  workspaceId: string,
  boardName: string,
  cardName: string,
) {
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  return page.url();
}

function bell(page: Page) {
  return page.getByRole("button", { name: /^Notifications/ });
}

const NOTIFICATION_TEST_RECIPIENTS = [
  "bob@example.com",
  "charlie@example.com",
];

async function resetRecipientNotifications() {
  // Keep repeated local runs deterministic: earlier failures or runs must not
  // leave unread alerts or disabled preferences for the test recipients.
  await prisma.notification.deleteMany({
    where: { user: { email: { in: NOTIFICATION_TEST_RECIPIENTS } } },
  });
  await prisma.emailOutbox.deleteMany({
    where: { recipient: { in: NOTIFICATION_TEST_RECIPIENTS } },
  });
  await prisma.notificationPreference.deleteMany({
    where: { user: { email: { in: NOTIFICATION_TEST_RECIPIENTS } } },
  });
}

test.beforeEach(resetRecipientNotifications);
test.afterEach(resetRecipientNotifications);

test("assignment and mention notifications arrive live only for the recipient", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Live Space"));
  await addWorkspaceMember(page, workspaceId, "bob");
  await addWorkspaceMember(page, workspaceId, "charlie");

  const boardName = uniqueName("Live Board");
  const cardName = uniqueName("Live Card");
  const boardUrl = await createBoardWithCard(
    page,
    workspaceId,
    boardName,
    cardName,
  );

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");
  await bobPage.goto(boardUrl);

  const charlieContext = await browser.newContext();
  const charliePage = await charlieContext.newPage();
  await signIn(charliePage, "charlie", "charlie");
  await charliePage.goto(boardUrl);

  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications");
  await expect(bell(charliePage)).toHaveAttribute(
    "aria-label",
    "Notifications",
  );
  await expect(bell(page)).toHaveAttribute("aria-label", "Notifications");

  let bobLoads = 0;
  bobPage.on("load", () => bobLoads++);
  const loadsBefore = bobLoads;

  // Assign Bob while both recipients already have the board open.
  await page.getByRole("button", { name: cardName, exact: true }).click();
  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "Edit assignees" }).click();
  const assignees = page
    .getByRole("dialog")
    .filter({ hasText: "Assign members" });
  await assignees.getByRole("button", { name: /Bob Chen/ }).click();
  await page.keyboard.press("Escape");

  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 1 unread",
    { timeout: 15_000 },
  );
  await expect(bell(charliePage)).toHaveAttribute(
    "aria-label",
    "Notifications",
  );
  expect(bobLoads).toBe(loadsBefore);

  // Mention Bob in the still-open card.
  await card
    .getByPlaceholder(/Write a comment/)
    .fill("@Bob Chen please review this");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText(/please review this/)).toBeVisible();

  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 2 unread",
    { timeout: 15_000 },
  );
  await expect(bell(charliePage)).toHaveAttribute(
    "aria-label",
    "Notifications",
  );
  expect(bobLoads).toBe(loadsBefore);

  await bell(bobPage).click();
  await expect(bobPage.getByText(/assigned you to/)).toBeVisible();
  await expect(bobPage.getByText(/mentioned you on/)).toBeVisible();

  // Opening the mention marks it read; the assignment stays unread until
  // "Mark all read" is used.
  await bobPage.getByRole("link", { name: /mentioned you on/ }).click();
  await bobPage.waitForURL(/[?&]card=/, { timeout: 30_000 });
  await expect(bobPage.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
  await bobPage.keyboard.press("Escape");
  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 1 unread",
    { timeout: 15_000 },
  );
  await bell(bobPage).click();
  await bobPage.getByRole("button", { name: "Mark all read" }).click();
  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications", {
    timeout: 15_000,
  });

  await charlieContext.close();
  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

test("watched-card comments notify watchers without duplicating mentions", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Watch Space"));
  await addWorkspaceMember(page, workspaceId, "bob");

  const boardName = uniqueName("Watch Board");
  const cardName = uniqueName("Watch Card");
  const boardUrl = await createBoardWithCard(
    page,
    workspaceId,
    boardName,
    cardName,
  );

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");
  await bobPage.goto(boardUrl);

  await bobPage.getByRole("button", { name: cardName, exact: true }).click();
  const bobCard = bobPage.getByRole("dialog");
  await bobCard.getByRole("button", { name: "Watch card" }).click();
  await expect(
    bobCard.getByRole("button", { name: "Stop watching card" }),
  ).toBeVisible();
  await bobPage.keyboard.press("Escape");

  await page.getByRole("button", { name: cardName, exact: true }).click();
  const card = page.getByRole("dialog");
  await card
    .getByPlaceholder(/Write a comment/)
    .fill("A normal comment for watchers");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText("A normal comment for watchers")).toBeVisible();

  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 1 unread",
    { timeout: 15_000 },
  );
  await bell(bobPage).click();
  await expect(bobPage.getByText(/commented on/)).toBeVisible();
  await bobPage.keyboard.press("Escape");

  // A mention is a mention, not a mention plus a watch comment.
  await card
    .getByPlaceholder(/Write a comment/)
    .fill("@Bob Chen a mention for the watcher");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText(/a mention for the watcher/)).toBeVisible();

  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 2 unread",
    { timeout: 15_000 },
  );
  await bell(bobPage).click();
  await expect(bobPage.getByText(/commented on/)).toBeVisible();
  await expect(bobPage.getByText(/mentioned you on/)).toBeVisible();

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

test("notification preferences persist and suppress disabled alerts", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Prefs Space"));
  await addWorkspaceMember(page, workspaceId, "bob");

  const boardName = uniqueName("Prefs Board");
  const cardName = uniqueName("Prefs Card");
  const boardUrl = await createBoardWithCard(
    page,
    workspaceId,
    boardName,
    cardName,
  );

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");

  await bobPage.goto("/settings/notifications");
  const mentions = bobPage.getByRole("switch", { name: "Mentions" });
  await expect(mentions).toBeChecked();
  await mentions.click();
  await expect(mentions).not.toBeChecked();
  await expect(mentions).not.toBeDisabled();
  await bobPage.reload();
  await expect(
    bobPage.getByRole("switch", { name: "Mentions" }),
  ).not.toBeChecked();

  await bobPage.goto(boardUrl);
  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications");

  await page.getByRole("button", { name: cardName, exact: true }).click();
  const card = page.getByRole("dialog");
  await card
    .getByPlaceholder(/Write a comment/)
    .fill("@Bob Chen this mention is turned off");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText(/this mention is turned off/)).toBeVisible();

  await page.waitForTimeout(3_000);
  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications");

  await bobPage.goto("/settings/notifications");
  await bobPage.getByRole("switch", { name: "Mentions" }).click();
  await expect(
    bobPage.getByRole("switch", { name: "Mentions" }),
  ).toBeChecked();
  await expect(
    bobPage.getByRole("switch", { name: "Mentions" }),
  ).not.toBeDisabled();
  await bobPage.reload();
  await expect(
    bobPage.getByRole("switch", { name: "Mentions" }),
  ).toBeChecked();
  await bobPage.goto(boardUrl);
  // Let the app realtime socket reconnect after the settings round-trip.
  await bobPage.waitForTimeout(1_500);

  await card
    .getByPlaceholder(/Write a comment/)
    .fill("@Bob Chen this mention is turned on");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText(/this mention is turned on/)).toBeVisible();

  const bob = await prisma.user.findUnique({
    where: { email: "bob@example.com" },
    select: { id: true },
  });
  await expect
    .poll(
      () =>
        prisma.notification.count({
          where: { userId: bob?.id, type: "MENTION" },
        }),
      { timeout: 15_000 },
    )
    .toBe(1);

  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 1 unread",
    { timeout: 15_000 },
  );

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

test("assignment and watch-comment preferences suppress their alerts", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Gate Space"));
  await addWorkspaceMember(page, workspaceId, "bob");

  const boardName = uniqueName("Gate Board");
  const cardName = uniqueName("Gate Card");
  const boardUrl = await createBoardWithCard(
    page,
    workspaceId,
    boardName,
    cardName,
  );

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");

  await bobPage.goto("/settings/notifications");
  const assignments = bobPage.getByRole("switch", { name: "Assignments" });
  const watchedComments = bobPage.getByRole("switch", {
    name: "Watched-card comments",
  });
  await assignments.click();
  await expect(assignments).not.toBeChecked();
  await expect(assignments).not.toBeDisabled();
  await watchedComments.click();
  await expect(watchedComments).not.toBeChecked();
  await expect(watchedComments).not.toBeDisabled();

  await bobPage.goto(boardUrl);
  await bobPage.getByRole("button", { name: cardName, exact: true }).click();
  const bobCard = bobPage.getByRole("dialog");
  await bobCard.getByRole("button", { name: "Watch card" }).click();
  await expect(
    bobCard.getByRole("button", { name: "Stop watching card" }),
  ).toBeVisible();
  await bobPage.keyboard.press("Escape");

  await page.getByRole("button", { name: cardName, exact: true }).click();
  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "Edit assignees" }).click();
  const assignees = page
    .getByRole("dialog")
    .filter({ hasText: "Assign members" });
  await assignees.getByRole("button", { name: /Bob Chen/ }).click();
  await page.keyboard.press("Escape");

  await card
    .getByPlaceholder(/Write a comment/)
    .fill("A muted comment for the watcher");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText("A muted comment for the watcher")).toBeVisible();

  await page.waitForTimeout(3_000);
  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications");

  await bobPage.goto("/settings/notifications");
  await bobPage.getByRole("switch", { name: "Assignments" }).click();
  await expect(
    bobPage.getByRole("switch", { name: "Assignments" }),
  ).toBeChecked();
  await expect(
    bobPage.getByRole("switch", { name: "Assignments" }),
  ).not.toBeDisabled();
  await bobPage.getByRole("switch", { name: "Watched-card comments" }).click();
  await expect(
    bobPage.getByRole("switch", { name: "Watched-card comments" }),
  ).toBeChecked();
  await expect(
    bobPage.getByRole("switch", { name: "Watched-card comments" }),
  ).not.toBeDisabled();
  await bobPage.reload();
  await expect(
    bobPage.getByRole("switch", { name: "Assignments" }),
  ).toBeChecked();

  await bobPage.goto(boardUrl);
  // Let the app realtime socket reconnect after the settings round-trip.
  await bobPage.waitForTimeout(1_500);

  // Unassign and reassign Bob so the assignment is a new event.
  await card.getByRole("button", { name: "Edit assignees" }).click();
  const assigneesAgain = page
    .getByRole("dialog")
    .filter({ hasText: "Assign members" });
  await assigneesAgain.getByRole("button", { name: /Bob Chen/ }).click();
  await assigneesAgain.getByRole("button", { name: /Bob Chen/ }).click();
  await page.keyboard.press("Escape");

  await card
    .getByPlaceholder(/Write a comment/)
    .fill("Now the watcher should hear this");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText("Now the watcher should hear this")).toBeVisible();

  await expect(bell(bobPage)).toHaveAttribute(
    "aria-label",
    "Notifications, 2 unread",
    { timeout: 15_000 },
  );
  await bell(bobPage).click();
  await expect(bobPage.getByText(/assigned you to/)).toBeVisible();
  await expect(bobPage.getByText(/commented on/)).toBeVisible();

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

test("email stays available when in-app alerts are disabled", async ({
  browser,
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Email Space"));
  await addWorkspaceMember(page, workspaceId, "bob");

  const boardName = uniqueName("Email Board");
  const cardName = uniqueName("Email Card");
  const boardUrl = await createBoardWithCard(
    page,
    workspaceId,
    boardName,
    cardName,
  );

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");

  await bobPage.goto("/settings/notifications");
  const inApp = bobPage.getByRole("switch", { name: "In-app notifications" });
  await expect(inApp).toBeChecked();
  await inApp.click();
  await expect(inApp).not.toBeChecked();

  await bobPage.goto(boardUrl);
  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications");

  await page.getByRole("button", { name: cardName, exact: true }).click();
  const card = page.getByRole("dialog");
  await card
    .getByPlaceholder(/Write a comment/)
    .fill("@Bob Chen email only please");
  await card.getByRole("button", { name: "Post comment" }).click();
  await expect(card.getByText(/email only please/)).toBeVisible();

  await expect
    .poll(
      () =>
        prisma.emailOutbox.count({
          where: { recipient: "bob@example.com" },
        }),
      { timeout: 15_000 },
    )
    .toBe(1);

  await page.waitForTimeout(2_000);
  await expect(bell(bobPage)).toHaveAttribute("aria-label", "Notifications");

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});

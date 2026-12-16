import "dotenv/config";

import { createHmac } from "node:crypto";

import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

const API_BASE = process.env.TELEGRAM_API_BASE ?? "";
const RUN_TELEGRAM = Boolean(process.env.TELEGRAM_BOT_TOKEN && API_BASE);
const WEBHOOK_SECRET =
  process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
  (process.env.AUTH_SECRET
    ? createHmac("sha256", process.env.AUTH_SECRET)
        .update("telegram-webhook")
        .digest("hex")
    : "");

test.skip(
  !RUN_TELEGRAM,
  "Set TELEGRAM_BOT_TOKEN and TELEGRAM_API_BASE to run Telegram mock tests.",
);

test("workspace Telegram settings connect destinations and manage alerts", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("TG Settings"));
  const boardName = uniqueName("TG Settings Board");

  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];
  const firstList = await prisma.list.findFirstOrThrow({
    where: { boardId, archivedAt: null },
    orderBy: { position: "asc" },
    select: { id: true },
  });
  const testCardTitle = uniqueName("Telegram test card");
  await prisma.card.create({
    data: {
      boardId,
      listId: firstList.id,
      title: testCardTitle,
      position: "a1",
    },
  });

  await page.goto(`/w/${workspaceId}/settings`);
  await page.getByRole("button", { name: "Connect destination" }).click();
  const connectDialog = page.getByRole("dialog").filter({
    hasText: "Connect Telegram",
  });
  await expect(connectDialog).toBeVisible();
  const groupHref = await connectDialog
    .getByRole("link", { name: /Add to group/ })
    .getAttribute("href");
  expect(groupHref).toContain("startgroup=connect_");
  expect(groupHref).toContain("admin=manage_topics");
  const groupStartParam = new URL(groupHref!).searchParams.get("startgroup");
  expect(groupStartParam).toBeTruthy();

  const webhook = async (body: unknown) => {
    const response = await page.request.post("/api/telegram/webhook", {
      headers: { "x-telegram-bot-api-secret-token": WEBHOOK_SECRET },
      data: body,
    });
    expect(response.ok()).toBe(true);
  };
  const updateBase = Date.now() * 10;
  const groupChatId = -1_007_000_000_000 - (Date.now() % 1_000_000);
  const groupChat = {
    id: groupChatId,
    type: "supergroup",
    title: "Settings Test Group",
    is_forum: true,
  };
  const alice = { id: 888, first_name: "Alice", username: "alice_settings" };
  await webhook({
    update_id: updateBase + 1,
    my_chat_member: {
      chat: groupChat,
      from: alice,
      date: Math.floor(Date.now() / 1000),
      old_chat_member: { status: "left" },
      new_chat_member: { status: "administrator" },
    },
  });
  await webhook({
    update_id: updateBase + 2,
    message: {
      message_id: 501,
      from: alice,
      chat: groupChat,
      text: `/start ${groupStartParam}`,
    },
  });

  // Connecting a forum group opens the topic picker with a suggested new topic name.
  const topicDialog = page.getByRole("dialog").filter({
    hasText: "Choose Telegram topic",
  });
  await expect(topicDialog).toBeVisible({ timeout: 15_000 });
  await expect(
    topicDialog.getByRole("combobox", { name: "Telegram topic" }),
  ).toContainText("Create a new topic");
  const newTopicInput = topicDialog.getByLabel("Topic name");
  await expect(newTopicInput).toHaveValue("Orbitask");
  await newTopicInput.fill("Announcements");
  await topicDialog.getByRole("button", { name: "Add topic" }).click();
  await expect(
    page.getByText("Group · Announcements · 5 alerts"),
  ).toBeVisible({ timeout: 15_000 });

  // A second /connect is helpful, not an error.
  await webhook({
    update_id: updateBase + 3,
    message: {
      message_id: 505,
      from: alice,
      chat: groupChat,
      text: "/connect",
    },
  });
  await expect
    .poll(
      async () => {
        const messages = (await (
          await fetch(`${API_BASE}/mock/messages`)
        ).json()) as Array<{
          text?: string;
          reply_markup?: {
            inline_keyboard?: Array<Array<{ text?: string }>>;
          };
        }>;
        return messages.some(
          (message) =>
            message.text?.includes("already connected") &&
            message.reply_markup?.inline_keyboard?.some((row) =>
              row.some((button) => button.text === "Manage alerts"),
            ),
        );
      },
      { timeout: 15_000 },
    )
    .toBe(true);

  // Channel add link auto-connects via my_chat_member.
  await page.getByRole("button", { name: "Connect destination" }).click();
  const channelDialog = page.getByRole("dialog").filter({
    hasText: "Connect Telegram",
  });
  await expect(
    channelDialog.getByRole("link", { name: /Add to channel/ }),
  ).toBeVisible();
  await webhook({
    update_id: updateBase + 4,
    my_chat_member: {
      chat: {
        id: -1_007_000_000_999 - (Date.now() % 1_000_000),
        type: "channel",
        title: "Settings Test Channel",
      },
      from: alice,
      date: Math.floor(Date.now() / 1000),
      old_chat_member: { status: "left" },
      new_chat_member: { status: "administrator" },
    },
  });
  await expect(
    page.getByText("Settings Test Channel", { exact: true }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole("dialog").filter({ hasText: "Connect Telegram" }),
  ).toHaveCount(0, { timeout: 15_000 });

  // Topics seen by the bot become selectable in the picker.
  await webhook({
    update_id: updateBase + 5,
    message: {
      message_id: 506,
      message_thread_id: 77,
      is_topic_message: true,
      forum_topic_created: { name: "Sales" },
      from: alice,
      chat: groupChat,
    },
  });

  // Change the workspace destination to an existing topic by pasting its link.
  await page
    .getByRole("button", { name: "More options for Settings Test Group" })
    .click();
  await page.getByRole("menuitem", { name: "Change topic" }).click();
  const destinationTopicDialog = page.getByRole("dialog").filter({
    hasText: "Choose Telegram topic",
  });
  await expect(
    destinationTopicDialog.getByRole("combobox", { name: "Telegram topic" }),
  ).toContainText("Announcements");
  await destinationTopicDialog
    .getByRole("combobox", { name: "Telegram topic" })
    .click();
  await page.getByRole("option", { name: /Use existing topic link/ }).click();
  await destinationTopicDialog
    .getByLabel("Topic link or ID")
    .fill(`https://t.me/c/${String(groupChatId).replace(/^-100/, "")}/88`);
  await destinationTopicDialog
    .getByRole("button", { name: "Save topic" })
    .click();
  await expect(page.getByText("Group · Topic 88 · 5 alerts")).toBeVisible({
    timeout: 15_000,
  });

  // Per-board controls and a topic picked from the workspace group.
  const boardSwitch = page.getByRole("switch", {
    name: `Telegram alerts for ${boardName}`,
  });
  await expect(boardSwitch).toBeChecked();
  await boardSwitch.click();
  await expect(page.getByText("Muted", { exact: true })).toBeVisible();
  await boardSwitch.click();
  await expect(page.getByText("Workspace destination").first()).toBeVisible();

  await page
    .getByRole("button", { name: `Telegram options for ${boardName}` })
    .click();
  await page.getByRole("menuitem", { name: "Choose topic" }).click();
  const boardTopicDialog = page.getByRole("dialog").filter({
    hasText: "Choose Telegram topic",
  });
  await expect(
    boardTopicDialog.getByRole("combobox", { name: "Telegram topic" }),
  ).toContainText("Create a new topic");
  await boardTopicDialog
    .getByRole("combobox", { name: "Telegram topic" })
    .click();
  await page.getByRole("option", { name: "Sales", exact: true }).click();
  await boardTopicDialog.getByRole("button", { name: "Save topic" }).click();
  await expect(
    page.getByText("Custom: Settings Test Group · Sales"),
  ).toBeVisible({ timeout: 15_000 });

  await page
    .getByRole("button", { name: `Telegram options for ${boardName}` })
    .click();
  await page
    .getByRole("menuitem", { name: "Use workspace destination" })
    .click();
  await expect(
    page.getByText("Custom: Settings Test Group · Sales"),
  ).toHaveCount(0, { timeout: 15_000 });
  await expect
    .poll(() => prisma.telegramConnection.count({ where: { boardId } }), {
      timeout: 15_000,
    })
    .toBe(0);
  await expect(page.getByText("Workspace destination").first()).toBeVisible();

  // Alert settings: normal/advanced tabs, draft save/cancel, and send test.
  await page
    .getByRole("button", { name: "More options for Settings Test Group" })
    .click();
  await page.getByRole("menuitem", { name: "Alert settings" }).click();
  const alertDialog = page.getByRole("dialog").filter({
    hasText: "Alert settings",
  });
  const comments = alertDialog.getByRole("checkbox", {
    name: "New comments",
  });
  await expect(comments).toBeChecked();
  await expect(
    alertDialog.getByRole("checkbox", { name: "Task assignments" }),
  ).toBeVisible();
  await expect(alertDialog.getByText("Card move alerts")).toBeVisible();
  const moveScope = alertDialog.getByRole("combobox", {
    name: "Card move alert scope",
  });
  await expect(moveScope).toContainText("All moves");
  await moveScope.click();
  await page
    .getByRole("option", { name: "Selected destinations", exact: true })
    .click();
  await expect(
    alertDialog.getByRole("checkbox", { name: /: Backlog$/ }).first(),
  ).toBeChecked();
  await alertDialog.getByRole("tab", { name: "Advanced" }).click();
  await expect(
    alertDialog.getByRole("heading", { name: "Quiet hours" }),
  ).toBeVisible();
  await alertDialog.getByRole("tab", { name: "Normal" }).click();
  await comments.click();
  await expect(comments).not.toBeChecked();
  await alertDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(alertDialog).toHaveCount(0, { timeout: 15_000 });

  await page.reload();
  await page
    .getByRole("button", { name: "More options for Settings Test Group" })
    .click();
  await page.getByRole("menuitem", { name: "Alert settings" }).click();
  const reloadedAlertDialog = page.getByRole("dialog").filter({
    hasText: "Alert settings",
  });
  await expect(
    reloadedAlertDialog.getByRole("checkbox", { name: "New comments" }),
  ).not.toBeChecked();
  await expect(
    reloadedAlertDialog.getByRole("combobox", {
      name: "Card move alert scope",
    }),
  ).toContainText("Selected destinations");
  await reloadedAlertDialog.getByRole("button", { name: "Send test" }).click();
  await expect
    .poll(
      async () => {
        const messages = (await (
          await fetch(`${API_BASE}/mock/messages`)
        ).json()) as Array<{ text?: string }>;
        return messages.some(
          (message) =>
            message.text?.includes(testCardTitle) &&
            message.text?.includes("Sent a test alert for this card by") &&
            !message.text?.includes("Sample card") &&
            !message.text?.includes("Due: Dec 18"),
        );
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  await reloadedAlertDialog.getByRole("button", { name: "Cancel" }).click();

  await page
    .getByRole("button", { name: "More options for Settings Test Group" })
    .click();
  await page.getByRole("menuitem", { name: "Send test" }).click();
  await expect
    .poll(
      async () => {
        const messages = (await (
          await fetch(`${API_BASE}/mock/messages`)
        ).json()) as Array<{ text?: string }>;
        return messages.some((message) =>
          message.text?.includes("Telegram alerts are connected"),
        );
      },
      { timeout: 15_000 },
    )
    .toBe(true);

  await deleteWorkspace(page, workspaceId);
});

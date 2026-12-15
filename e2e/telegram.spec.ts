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

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
const API_BASE = process.env.TELEGRAM_API_BASE ?? "";
const RUN_TELEGRAM = Boolean(BOT_TOKEN && API_BASE);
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

function signInitData(token: string, user: Record<string, unknown>) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
    user: JSON.stringify(user),
  });
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret)
    .update(dataCheckString)
    .digest("hex");
  params.set("hash", hash);
  return params.toString();
}

test("workspace Telegram settings connect a topic and manage templates", async ({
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

  const alice = await prisma.user.findUniqueOrThrow({
    where: { email: "alice@example.com" },
    select: { id: true },
  });
  await prisma.telegramUserLink.deleteMany({
    where: { OR: [{ userId: alice.id }, { telegramUserId: "888" }] },
  });
  await prisma.telegramUserLink.create({
    data: {
      telegramUserId: "888",
      userId: alice.id,
      username: "alice_settings",
      firstName: "Alice",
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
  expect(groupHref).toContain("startgroup&admin=");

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
  await webhook({
    update_id: updateBase + 1,
    my_chat_member: {
      chat: groupChat,
      from: { id: 888, first_name: "Alice", username: "alice_settings" },
      date: Math.floor(Date.now() / 1000),
      old_chat_member: { status: "left" },
      new_chat_member: { status: "administrator" },
    },
  });

  // Adding a forum group connects to the auto-created topic and opens the topic picker.
  const topicDialog = page.getByRole("dialog").filter({
    hasText: "Choose Telegram topic",
  });
  await expect(topicDialog).toBeVisible({ timeout: 15_000 });
  await expect(
    topicDialog.getByRole("combobox", { name: "Telegram topic" }),
  ).toContainText("Orbitask");
  await topicDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Group · Orbitask · 4 alerts")).toBeVisible({
    timeout: 15_000,
  });

  // A second /connect is helpful, not an error.
  await webhook({
    update_id: updateBase + 5,
    message: {
      message_id: 505,
      from: { id: 888, first_name: "Alice", username: "alice_settings" },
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
              row.some((button) => button.text === "Create card"),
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
    update_id: updateBase + 2,
    my_chat_member: {
      chat: {
        id: -1_007_000_000_999 - (Date.now() % 1_000_000),
        type: "channel",
        title: "Settings Test Channel",
      },
      from: { id: 888, first_name: "Alice", username: "alice_settings" },
      date: Math.floor(Date.now() / 1000),
      old_chat_member: { status: "left" },
      new_chat_member: { status: "administrator" },
    },
  });
  await expect(page.getByText("Settings Test Channel", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole("dialog").filter({ hasText: "Connect Telegram" }),
  ).toHaveCount(0, { timeout: 15_000 });

  // Topics seen by the bot become selectable in the picker.
  await webhook({
    update_id: updateBase + 6,
    message: {
      message_id: 506,
      message_thread_id: 77,
      is_topic_message: true,
      forum_topic_created: { name: "Sales" },
      from: { id: 888, first_name: "Alice", username: "alice_settings" },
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
  ).toContainText("Orbitask");
  await destinationTopicDialog
    .getByRole("combobox", { name: "Telegram topic" })
    .click();
  await page
    .getByRole("option", { name: /Paste a topic link/ })
    .click();
  await destinationTopicDialog
    .getByLabel("Topic link or ID")
    .fill(
      `https://t.me/c/${String(groupChatId).replace(/^-100/, "")}/88`,
    );
  await destinationTopicDialog
    .getByRole("button", { name: "Save topic" })
    .click();
  await expect(page.getByText("Group · Topic 88 · 4 alerts")).toBeVisible({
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
  ).toContainText("General topic");
  await boardTopicDialog.getByRole("combobox", { name: "Telegram topic" }).click();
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
    .poll(
      () => prisma.telegramConnection.count({ where: { boardId } }),
      { timeout: 15_000 },
    )
    .toBe(0);
  await expect(page.getByText("Workspace destination").first()).toBeVisible();

  // Alert types and send test live in the destination menu.
  await page
    .getByRole("button", { name: "More options for Settings Test Group" })
    .click();
  await page.getByRole("menuitem", { name: "Alert types" }).click();
  const alertDialog = page.getByRole("dialog").filter({
    hasText: "Alert types",
  });
  const comments = alertDialog.getByRole("checkbox", {
    name: "New comments",
  });
  await expect(comments).toBeChecked();
  await comments.click();
  await expect(comments).not.toBeChecked();
  await alertDialog.getByRole("button", { name: "Done" }).click();

  await page.reload();
  await page
    .getByRole("button", { name: "More options for Settings Test Group" })
    .click();
  await page.getByRole("menuitem", { name: "Alert types" }).click();
  const reloadedAlertDialog = page.getByRole("dialog").filter({
    hasText: "Alert types",
  });
  await expect(
    reloadedAlertDialog.getByRole("checkbox", { name: "New comments" }),
  ).not.toBeChecked();
  await reloadedAlertDialog.getByRole("button", { name: "Done" }).click();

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

  await page.getByRole("button", { name: "New template" }).click();
  const templateDialog = page.getByRole("dialog").filter({
    hasText: "New card template",
  });
  await templateDialog.getByLabel("Name").fill("Content request");
  await templateDialog
    .getByLabel("Description pattern (optional)")
    .fill("From Telegram\n{description}");
  await templateDialog.getByRole("button", { name: "Create template" }).click();
  await expect(page.getByText("Content request")).toBeVisible({
    timeout: 15_000,
  });

  await page.getByRole("button", { name: "Delete Content request" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete template" })
    .click();
  await expect(page.getByText("Content request")).toHaveCount(0, {
    timeout: 15_000,
  });

  await deleteWorkspace(page, workspaceId);
  await prisma.telegramUserLink.deleteMany({
    where: { telegramUserId: "888" },
  });
});

test("Telegram Mini App creates a card from a template and alerts the topic", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("TG Space"));
  const boardName = uniqueName("TG Board");

  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];

  const board = await prisma.board.findUniqueOrThrow({
    where: { id: boardId },
    select: {
      lists: {
        where: { archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true },
      },
    },
  });
  const list = board.lists[0];
  const alice = await prisma.user.findUniqueOrThrow({
    where: { email: "alice@example.com" },
    select: { id: true },
  });

  await prisma.telegramUserLink.deleteMany({
    where: {
      OR: [{ telegramUserId: "777" }, { userId: alice.id }],
    },
  });
  await prisma.telegramUserLink.create({
    data: {
      telegramUserId: "777",
      userId: alice.id,
      username: "alice_tg",
      firstName: "Alice",
    },
  });

  await prisma.telegramTemplate.deleteMany({ where: { workspaceId } });
  await prisma.telegramTemplate.create({
    data: {
      workspaceId,
      name: "Bug report",
      command: "bug",
      boardId,
      listId: list.id,
      titlePattern: "[Bug] {title}",
      descriptionPattern: "Reported via Telegram\n\n{description}",
      defaultPriority: "HIGH",
    },
  });

  const alertChatId = String(
    -1_009_000_000_000 - (Date.now() % 1_000_000),
  );
  const alertThreadId = 7;
  await prisma.telegramConnection.deleteMany({ where: { workspaceId } });
  await prisma.telegramConnection.create({
    data: {
      workspaceId,
      chatId: alertChatId,
      chatTitle: "Mini App Test Chat",
      messageThreadId: alertThreadId,
      createdById: alice.id,
    },
  });

  await fetch(`${API_BASE}/mock/reset`).catch(() => undefined);

  const initData = signInitData(BOT_TOKEN, {
    id: 777,
    first_name: "Alice",
    username: "alice_tg",
  });

  await page.route("https://telegram.org/js/telegram-web-app.js", (route) =>
    route.fulfill({ body: "", contentType: "application/javascript" }),
  );
  await page.addInitScript((value: string) => {
    (window as unknown as { Telegram?: unknown }).Telegram = {
      WebApp: {
        initData: value,
        colorScheme: "light",
        ready() {},
        expand() {},
      },
    };
  }, initData);

  await page.goto("/telegram/app");
  await expect(
    page.getByRole("heading", { name: "New card" }),
  ).toBeVisible({ timeout: 15_000 });

  await page.getByRole("combobox", { name: "Board" }).click();
  await page.getByRole("option", { name: boardName }).click();
  await page.getByRole("button", { name: "Bug report" }).click();

  const titleInput = page.getByLabel("Title");
  await expect(titleInput).toHaveValue("[Bug] ");
  await titleInput.fill("[Bug] Checkout button fails");
  await page
    .getByLabel("Description")
    .fill("Reported via Telegram\n\nSafari only");
  await expect(page.getByRole("combobox", { name: "Priority" })).toContainText(
    "High",
  );

  await page.getByRole("button", { name: "Create card" }).click();
  await expect(
    page.getByRole("heading", { name: "Card created" }),
  ).toBeVisible({ timeout: 15_000 });

  const card = await prisma.card.findFirst({
    where: { boardId, title: "[Bug] Checkout button fails" },
    select: {
      id: true,
      description: true,
      priority: true,
      listId: true,
    },
  });
  expect(card).toBeTruthy();
  expect(card?.listId).toBe(list.id);
  expect(card?.priority).toBe("HIGH");
  expect(card?.description).toContain("Reported via Telegram");

  await expect
    .poll(
      async () => {
        const messages = (await (
          await fetch(`${API_BASE}/mock/messages`)
        ).json()) as Array<{
          chat_id?: string;
          message_thread_id?: number;
          text?: string;
        }>;
        return messages.some(
          (message) =>
            message.chat_id === alertChatId &&
            message.message_thread_id === alertThreadId &&
            message.text?.includes("[Bug] Checkout button fails"),
        );
      },
      { timeout: 20_000 },
    )
    .toBe(true);

  await page.getByRole("button", { name: "Open card" }).waitFor();

  // Template commands use the same template in chat.
  const commandText = `Command line bug ${Date.now()}`;
  const commandCardTitle = `[Bug] ${commandText}`;
  const commandResponse = await page.request.post("/api/telegram/webhook", {
    headers: { "x-telegram-bot-api-secret-token": WEBHOOK_SECRET },
    data: {
      update_id: Date.now() * 10 + 1,
      message: {
        message_id: 900,
        message_thread_id: alertThreadId,
        is_topic_message: true,
        from: { id: 777, first_name: "Alice", username: "alice_tg" },
        chat: {
          id: Number(alertChatId),
          type: "supergroup",
          title: "Mini App Test Chat",
          is_forum: true,
        },
        text: `/bug ${commandText}`,
      },
    },
  });
  expect(commandResponse.ok()).toBe(true);
  await expect
    .poll(
      () =>
        prisma.card.count({
          where: { boardId, title: commandCardTitle },
        }),
      { timeout: 15_000 },
    )
    .toBe(1);
  await expect
    .poll(
      async () => {
        const messages = (await (
          await fetch(`${API_BASE}/mock/messages`)
        ).json()) as Array<{ text?: string }>;
        return messages.some((message) =>
          message.text?.includes("Card created"),
        );
      },
      { timeout: 15_000 },
    )
    .toBe(true);

  await deleteWorkspace(page, workspaceId);
  await prisma.telegramUserLink.deleteMany({
    where: { telegramUserId: "777" },
  });
});

import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import {
  createTelegramMiniAppCard,
} from "@/lib/telegram-mini-app";
import {
  escapeTelegramHtml,
  getTelegramBotUsername,
  hashTelegramToken,
  sendTelegramMessage,
  telegramWebhookSecret,
} from "@/lib/telegram";
import {
  applyTelegramDescriptionPattern,
  applyTelegramTitlePattern,
} from "@/lib/telegram-shared";

export const runtime = "nodejs";

type TelegramUser = {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
};

type TelegramChat = {
  id: number;
  type: string;
  title?: string;
  username?: string;
  is_forum?: boolean;
};

type TelegramMessage = {
  message_id: number;
  message_thread_id?: number;
  is_topic_message?: boolean;
  from?: TelegramUser;
  chat: TelegramChat;
  text?: string;
  reply_to_message?: {
    forum_topic_created?: { name?: string };
  };
};

type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  channel_post?: TelegramMessage;
};

type ReplyMarkup = Record<string, unknown>;

function chatTitle(chat: TelegramChat, from?: TelegramUser) {
  if (chat.title) return chat.title;
  const name = [from?.first_name, from?.last_name].filter(Boolean).join(" ");
  if (name) return name;
  if (from?.username) return `@${from.username}`;
  return chat.type === "private" ? "Private chat" : "Telegram chat";
}

async function reply(
  chatId: string,
  threadId: number | null | undefined,
  text: string,
  replyMarkup?: ReplyMarkup,
) {
  await sendTelegramMessage({ chatId, threadId, text, replyMarkup });
}

async function miniAppReplyMarkup(
  chat: TelegramChat,
  startParam = "create",
): Promise<ReplyMarkup> {
  const appUrl = (
    process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
  const username = await getTelegramBotUsername();

  if (chat.type === "private") {
    return {
      inline_keyboard: [
        [
          {
            text: "Create card",
            web_app: { url: `${appUrl}/telegram/app` },
          },
        ],
      ],
    };
  }

  // Inline web_app buttons are private-chat only. In groups and channels,
  // open the bot's private chat and let its welcome message show the
  // Mini App button. This works without a BotFather "main Mini App" name.
  const url = username
    ? `https://t.me/${username}?start=${encodeURIComponent(startParam)}`
    : `${appUrl}/telegram/app`;
  return {
    inline_keyboard: [[{ text: "Open Orbitask bot", url }]],
  };
}

async function findToken(rawToken: string, purpose: string) {
  return prisma.telegramToken.findUnique({
    where: { tokenHash: hashTelegramToken(rawToken) },
    select: {
      id: true,
      purpose: true,
      userId: true,
      workspaceId: true,
      boardId: true,
      telegramUserId: true,
      expiresAt: true,
      usedAt: true,
    },
  });
}

async function linkTelegramUser(
  token: NonNullable<Awaited<ReturnType<typeof findToken>>>,
  from: TelegramUser,
) {
  const telegramUserId = String(from.id);
  await prisma.$transaction(async (tx) => {
    await tx.telegramUserLink.deleteMany({
      where: {
        OR: [{ userId: token.userId }, { telegramUserId }],
      },
    });
    await tx.telegramUserLink.create({
      data: {
        telegramUserId,
        userId: token.userId,
        username: from.username ?? null,
        firstName: from.first_name ?? null,
      },
    });
    await tx.telegramToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    });
  });
}

async function handleStart(message: TelegramMessage) {
  const chatId = String(message.chat.id);
  const threadId = message.message_thread_id ?? null;
  const from = message.from;
  if (!from) return;

  const parts = (message.text ?? "").trim().split(/\s+/);
  const payload = parts[1] ?? "";

  if (payload.startsWith("link_")) {
    const token = await findToken(payload.slice("link_".length), "link");
    if (!token || token.usedAt || token.expiresAt < new Date()) {
      await reply(
        chatId,
        threadId,
        "This Telegram link expired. Create a new one in Orbitask under Settings → Telegram.",
      );
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: token.userId },
      select: { name: true },
    });
    if (!user) {
      await reply(chatId, threadId, "That Orbitask account no longer exists.");
      return;
    }

    await linkTelegramUser(token, from);
    await reply(
      chatId,
      threadId,
      `Linked to Orbitask account <b>${escapeTelegramHtml(user.name ?? "your account")}</b>.\n\nUse /new to create a card, or open the menu button below.`,
      await miniAppReplyMarkup(message.chat),
    );
    return;
  }

  if (payload.startsWith("connect_")) {
    const token = await findToken(payload.slice("connect_".length), "connect");
    if (!token || token.usedAt || token.expiresAt < new Date()) {
      await reply(
        chatId,
        threadId,
        "This connection link expired. Create a new one in Orbitask under Settings → Telegram.",
      );
      return;
    }

    const telegramUserId = String(from.id);
    if (token.telegramUserId && token.telegramUserId !== telegramUserId) {
      await reply(
        chatId,
        threadId,
        "This connection link belongs to another Telegram account.",
      );
      return;
    }

    await prisma.telegramToken.update({
      where: { id: token.id },
      data: { telegramUserId },
    });

    await reply(
      chatId,
      threadId,
      [
        "Ready to connect.",
        "",
        "1. Add me to the target group or forum as an admin.",
        "2. Send /connect inside the topic you want alerts in.",
        "3. For a channel, post /connect with the code below in the channel.",
        "",
        "Use /new any time to create a card.",
      ].join("\n"),
      await miniAppReplyMarkup(message.chat),
    );
    return;
  }

  await reply(
    chatId,
    threadId,
    "Welcome to Orbitask. Use /new to create a card. To connect this chat for alerts, create a link in Orbitask Settings → Telegram.",
    await miniAppReplyMarkup(message.chat),
  );
}

async function handleConnect(message: TelegramMessage, args: string[]) {
  const chatId = String(message.chat.id);
  const threadId = message.message_thread_id ?? null;
  const from = message.from;

  if (message.chat.type === "private" && !args[0]) {
    await reply(
      chatId,
      threadId,
      "Open Orbitask Settings → Telegram to create a connection link, then send /connect inside your target group topic or post /connect with the code in a channel.",
    );
    return;
  }

  const token = args[0]
    ? await findToken(args[0], "connect")
    : from
      ? await prisma.telegramToken.findFirst({
          where: {
            purpose: "connect",
            telegramUserId: String(from.id),
            usedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            purpose: true,
            userId: true,
            workspaceId: true,
            boardId: true,
            telegramUserId: true,
            expiresAt: true,
            usedAt: true,
          },
        })
      : null;

  if (!token || token.usedAt || token.expiresAt < new Date()) {
    await reply(
      chatId,
      threadId,
      "No active connection link found. Open Orbitask Settings → Telegram, create a link, then try again.",
    );
    return;
  }

  if (
    from &&
    token.telegramUserId &&
    token.telegramUserId !== String(from.id)
  ) {
    await reply(
      chatId,
      threadId,
      "This connection link belongs to another Telegram account.",
    );
    return;
  }

  if (!token.workspaceId) {
    await reply(chatId, threadId, "This connection link is incomplete.");
    return;
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: token.workspaceId },
    select: { id: true, name: true },
  });
  if (!workspace) {
    await reply(chatId, threadId, "The workspace no longer exists.");
    return;
  }

  let boardName: string | null = null;
  if (token.boardId) {
    const board = await prisma.board.findFirst({
      where: { id: token.boardId, workspaceId: workspace.id },
      select: { id: true, name: true },
    });
    if (!board) {
      await reply(chatId, threadId, "The board no longer exists.");
      return;
    }
    boardName = board.name;
  }

  const title = chatTitle(message.chat, from);
  const topicName =
    message.reply_to_message?.forum_topic_created?.name ??
    (threadId ? `Topic ${threadId}` : null);

  const existing = await prisma.telegramConnection.findFirst({
    where: {
      workspaceId: token.workspaceId,
      boardId: token.boardId,
      chatId,
      messageThreadId: threadId,
    },
    select: { id: true },
  });

  if (existing) {
    await prisma.telegramConnection.update({
      where: { id: existing.id },
      data: { chatTitle: title, topicName, isActive: true },
    });
  } else {
    await prisma.telegramConnection.create({
      data: {
        workspaceId: token.workspaceId,
        boardId: token.boardId,
        chatId,
        chatTitle: title,
        chatType: message.chat.type,
        messageThreadId: threadId,
        topicName,
        createdById: token.userId,
      },
    });
  }

  await prisma.telegramToken.update({
    where: { id: token.id },
    data: { usedAt: new Date(), telegramUserId: from ? String(from.id) : token.telegramUserId },
  });

  await reply(
    chatId,
    threadId,
    `Connected to <b>${escapeTelegramHtml(boardName ?? workspace.name)}</b>${boardName ? ` in ${escapeTelegramHtml(workspace.name)}` : ""}.\nBoard alerts will appear here. Use /new to create a card.`,
    await miniAppReplyMarkup(message.chat),
  );
}

async function handleNew(message: TelegramMessage) {
  const chatId = String(message.chat.id);
  await reply(
    chatId,
    message.message_thread_id ?? null,
    "Create a card in Orbitask:",
    await miniAppReplyMarkup(message.chat),
  );
}


async function handleTemplateCommand(
  message: TelegramMessage,
  command: string,
  args: string[],
) {
  if (!message.from) return false;
  const chatId = String(message.chat.id);
  const threadId = message.message_thread_id ?? null;

  const connections = await prisma.telegramConnection.findMany({
    where: {
      chatId,
      isActive: true,
      ...(threadId ? { messageThreadId: threadId } : { messageThreadId: null }),
    },
    select: { workspaceId: true, boardId: true },
  });
  if (connections.length === 0) return false;
  if (connections.length > 1) {
    await reply(
      chatId,
      threadId,
      "This chat has more than one Orbitask destination. Use /new to create the card from the Mini App instead.",
    );
    return true;
  }

  const connection = connections[0];
  const template = await prisma.telegramTemplate.findFirst({
    where: {
      workspaceId: connection.workspaceId,
      command,
      ...(connection.boardId ? { boardId: connection.boardId } : {}),
    },
    select: {
      titlePattern: true,
      descriptionPattern: true,
      listId: true,
      defaultPriority: true,
    },
  });
  if (!template) return false;

  const link = await prisma.telegramUserLink.findUnique({
    where: { telegramUserId: String(message.from.id) },
    select: { userId: true },
  });
  if (!link) {
    await reply(
      chatId,
      threadId,
      "Link your Telegram account to Orbitask first. Open Orbitask Settings → Telegram and click Link Telegram account.",
    );
    return true;
  }

  const raw = args.join(" ").trim();
  if (!raw) {
    await reply(
      chatId,
      threadId,
      `Send /${command} with a title, for example: /${command} Checkout button fails`,
    );
    return true;
  }

  const [firstLine, ...rest] = raw.split(/\r?\n/);
  const title = applyTelegramTitlePattern(template.titlePattern, firstLine.trim());
  const description = applyTelegramDescriptionPattern(
    template.descriptionPattern,
    rest.join("\n").trim(),
  );

  try {
    const card = await createTelegramMiniAppCard(
      { id: link.userId },
      {
        listId: template.listId,
        title,
        description,
        priority: template.defaultPriority,
      },
    );
    await reply(
      chatId,
      threadId,
      `Card created: <b>${escapeTelegramHtml(title)}</b>`,
      {
        inline_keyboard: [[{ text: "Open card", url: card.url }]],
      },
    );
  } catch (error) {
    await reply(
      chatId,
      threadId,
      error instanceof Error
        ? escapeTelegramHtml(error.message)
        : "Could not create the card.",
    );
  }
  return true;
}

async function handleCommand(message: TelegramMessage) {
  const text = message.text?.trim();
  if (!text?.startsWith("/")) return;

  const parts = text.split(/\s+/);
  const command = parts[0].split("@")[0].toLowerCase();
  const args = parts.slice(1);

  if (command === "/start") return handleStart(message);
  if (command === "/connect") return handleConnect(message, args);
  if (command === "/new") return handleNew(message);

  if (await handleTemplateCommand(message, command.slice(1), args)) {
    return;
  }

  await reply(
    String(message.chat.id),
    message.message_thread_id ?? null,
    "Use /new to create a card, or /connect to connect this chat for board alerts.",
  );
}

export async function POST(request: Request) {
  const secret = telegramWebhookSecret();
  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (!update || update.update_id === undefined) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    await prisma.telegramUpdate.create({
      data: { updateId: String(update.update_id) },
    });
  } catch {
    // Duplicate update delivery; acknowledge without processing again.
    return NextResponse.json({ ok: true });
  }

  try {
    const message = update.message ?? update.channel_post;
    if (!message) return NextResponse.json({ ok: true });

    if (update.channel_post) {
      // Channel posts cannot use the private-chat pending-token flow, so they
      // must include the connect token directly.
      const parts = (message.text ?? "").trim().split(/\s+/);
      const command = parts[0]?.split("@")[0].toLowerCase();
      if (command === "/connect") {
        await handleConnect(message, parts.slice(1));
      } else if (command === "/new") {
        await handleNew(message);
      } else if (command === "/start") {
        await handleStart(message);
      }
      return NextResponse.json({ ok: true });
    }

    await handleCommand(message);
  } catch (error) {
    console.error("Telegram webhook failed", error);
  }

  return NextResponse.json({ ok: true });
}

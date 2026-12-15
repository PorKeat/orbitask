import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { notifyWorkspace } from "@/lib/realtime";
import {
  createTelegramMiniAppCard,
} from "@/lib/telegram-mini-app";
import {
  createTelegramForumTopic,
  escapeTelegramHtml,
  getTelegramBotUsername,
  hashTelegramToken,
  sendTelegramMessage,
  telegramAppUrl,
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
  forum_topic_created?: { name?: string };
  forum_topic_edited?: { name?: string };
  reply_to_message?: {
    forum_topic_created?: { name?: string };
  };
};

type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  channel_post?: TelegramMessage;
  my_chat_member?: {
    chat: TelegramChat;
    from: TelegramUser;
    date: number;
    old_chat_member: { status: string };
    new_chat_member: { status: string };
  };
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


type ConnectToken = NonNullable<Awaited<ReturnType<typeof findToken>>>;

function normalizedThreadId(threadId: number | null | undefined) {
  return threadId && threadId > 1 ? threadId : null;
}

function topicNameFromMessage(message: TelegramMessage) {
  return (
    message.forum_topic_edited?.name ??
    message.forum_topic_created?.name ??
    message.reply_to_message?.forum_topic_created?.name ??
    null
  );
}

async function rememberTelegramChatTopic(
  chatId: string,
  threadId: number | null,
  name?: string | null,
) {
  if (!threadId) return;
  const trimmed = name?.trim() || null;
  try {
    await prisma.telegramChatTopic.upsert({
      where: { chatId_threadId: { chatId, threadId } },
      create: { chatId, threadId, name: trimmed },
      update: trimmed ? { name: trimmed } : {},
    });
  } catch (error) {
    console.error("Could not remember Telegram topic", error);
  }
}

async function rememberTopicFromMessage(message: TelegramMessage) {
  if (message.chat.type !== "supergroup") return;
  const threadId = normalizedThreadId(
    message.message_thread_id ??
      (message.forum_topic_created ? message.message_id : null),
  );
  if (!threadId) return;
  await rememberTelegramChatTopic(
    String(message.chat.id),
    threadId,
    topicNameFromMessage(message),
  );
}

async function createConnectionFromToken(
  token: ConnectToken,
  chat: TelegramChat,
  rawThreadId: number | null,
  rawTopicName: string | null,
) {
  const threadId = normalizedThreadId(rawThreadId);
  const topicName = threadId ? rawTopicName : null;
  if (!token.workspaceId) {
    throw new Error("This connection link is incomplete.");
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: token.workspaceId },
    select: { id: true, name: true },
  });
  if (!workspace) throw new Error("The workspace no longer exists.");

  let boardName: string | null = null;
  if (token.boardId) {
    const board = await prisma.board.findFirst({
      where: { id: token.boardId, workspaceId: workspace.id },
      select: { id: true, name: true },
    });
    if (!board) throw new Error("The board no longer exists.");
    boardName = board.name;
  }

  const chatId = String(chat.id);
  const title = chatTitle(chat);
  const conflict = await prisma.telegramConnection.findFirst({
    where: { chatId, messageThreadId: threadId, isActive: true },
    select: { workspaceId: true, boardId: true },
  });
  if (
    conflict &&
    (conflict.workspaceId !== token.workspaceId ||
      conflict.boardId !== token.boardId)
  ) {
    throw new Error(
      "This chat or topic is already connected to another Orbitask destination.",
    );
  }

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
      data: {
        chatTitle: title,
        chatType: chat.type,
        isForum: chat.is_forum ?? null,
        messageThreadId: threadId,
        topicName,
        isActive: true,
      },
    });
  } else {
    await prisma.telegramConnection.create({
      data: {
        workspaceId: token.workspaceId,
        boardId: token.boardId,
        chatId,
        chatTitle: title,
        chatType: chat.type,
        isForum: chat.is_forum ?? null,
        messageThreadId: threadId,
        topicName,
        createdById: token.userId,
      },
    });
  }

  if (threadId) {
    await rememberTelegramChatTopic(chatId, threadId, topicName);
  }

  await prisma.telegramToken.update({
    where: { id: token.id },
    data: {
      usedAt: new Date(),
      ...(token.telegramUserId
        ? { telegramUserId: token.telegramUserId }
        : {}),
    },
  });

  await notifyWorkspace(token.workspaceId, token.userId);

  return {
    workspaceId: workspace.id,
    boardId: token.boardId,
    workspaceName: workspace.name,
    boardName,
  };
}

function connectionLabel(result: {
  workspaceName: string;
  boardName: string | null;
}) {
  return result.boardName
    ? `“${result.boardName}” in ${result.workspaceName}`
    : result.workspaceName;
}

async function connectionActionMarkup(result: {
  workspaceId: string;
  boardId: string | null;
}) {
  const appUrl = telegramAppUrl();
  const username = await getTelegramBotUsername();
  const createUrl = username
    ? `https://t.me/${username}?start=new`
    : `${appUrl}/telegram/app`;

  const rows: Array<Array<{ text: string; url: string }>> = [
    [
      { text: "Create card", url: createUrl },
      { text: "Open Orbitask", url: `${appUrl}/w/${result.workspaceId}` },
    ],
  ];
  if (result.boardId) {
    rows.push([
      { text: "Open board", url: `${appUrl}/b/${result.boardId}` },
      {
        text: "Manage alerts",
        url: `${appUrl}/w/${result.workspaceId}/settings#telegram`,
      },
    ]);
  } else {
    rows.push([
      {
        text: "Manage alerts",
        url: `${appUrl}/w/${result.workspaceId}/settings#telegram`,
      },
    ]);
  }
  return { inline_keyboard: rows };
}

async function replyConnected(
  chat: TelegramChat,
  threadId: number | null,
  result: {
    workspaceId: string;
    boardId: string | null;
    workspaceName: string;
    boardName: string | null;
  },
) {
  await reply(
    String(chat.id),
    threadId,
    `Connected to <b>${escapeTelegramHtml(connectionLabel(result))}</b>.\nBoard alerts will appear here. Send /new to create a card.`,
    await connectionActionMarkup(result),
  );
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
    if (!token) {
      await reply(
        chatId,
        threadId,
        "This connection link expired. Create a new one in Orbitask under Settings → Telegram.",
      );
      return;
    }

    if (token.usedAt || token.expiresAt < new Date()) {
      const existing = await prisma.telegramConnection.findFirst({
        where: {
          chatId,
          messageThreadId: threadId,
          ...(token.workspaceId ? { workspaceId: token.workspaceId } : {}),
          ...(token.boardId ? { boardId: token.boardId } : { boardId: null }),
          isActive: true,
        },
        select: { id: true },
      });
      if (existing) return;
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

    token.telegramUserId = telegramUserId;
    await prisma.telegramToken.update({
      where: { id: token.id },
      data: { telegramUserId },
    });

    if (message.chat.type !== "private") {
      try {
        const result = await createConnectionFromToken(
          token,
          message.chat,
          threadId,
          message.reply_to_message?.forum_topic_created?.name ??
            (threadId ? `Topic ${threadId}` : null),
        );
        await replyConnected(message.chat, threadId, result);
      } catch (error) {
        await reply(
          chatId,
          threadId,
          error instanceof Error
            ? escapeTelegramHtml(error.message)
            : "Could not connect this chat.",
        );
      }
      return;
    }

    if (token.boardId) {
      await reply(
        chatId,
        threadId,
        "Secure topic link ready.\n\nOpen your workspace group, go to the topic you want this board to use, and send /connect there. This link expires in 15 minutes.",
      );
      return;
    }

    const username = await getTelegramBotUsername();
    const rawToken = payload.slice("connect_".length);
    const keyboard = username
      ? {
          inline_keyboard: [
            [
              {
                text: "Add to group",
                url: `https://t.me/${username}?startgroup=connect_${rawToken}`,
              },
            ],
            [
              {
                text: "Add to channel",
                url: `https://t.me/${username}?startchannel&admin=post_messages+edit_messages+delete_messages`,
              },
            ],
          ],
        }
      : undefined;

    await reply(
      chatId,
      threadId,
      "Now add me to the group or channel where you want Orbitask alerts.",
      keyboard,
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


type ChatConnection = {
  id: string;
  workspaceId: string;
  boardId: string | null;
  messageThreadId: number | null;
  workspace: { name: string };
  board: { name: string } | null;
};

async function findChatConnection(
  chatId: string,
  threadId: number | null,
): Promise<ChatConnection | null> {
  const select = {
    id: true,
    workspaceId: true,
    boardId: true,
    messageThreadId: true,
    workspace: { select: { name: true } },
    board: { select: { name: true } },
  } as const;
  return (
    (await prisma.telegramConnection.findFirst({
      where: { chatId, messageThreadId: threadId, isActive: true },
      select,
    })) ??
    (await prisma.telegramConnection.findFirst({
      where: { chatId, isActive: true },
      orderBy: { updatedAt: "desc" },
      select,
    }))
  );
}

async function replyAlreadyConnected(
  chat: TelegramChat,
  threadId: number | null,
  connection: ChatConnection,
) {
  const destination = connection.board
    ? `“${connection.board.name}” in ${connection.workspace.name}`
    : connection.workspace.name;
  await reply(
    String(chat.id),
    threadId,
    `This chat is already connected to <b>${escapeTelegramHtml(destination)}</b>.\nSend /new to create a card, or use the buttons below.`,
    await connectionActionMarkup({
      workspaceId: connection.workspaceId,
      boardId: connection.boardId,
    }),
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

  const existingConnection = await findChatConnection(chatId, threadId);

  if (!token || token.usedAt || token.expiresAt < new Date()) {
    if (existingConnection) {
      await replyAlreadyConnected(message.chat, threadId, existingConnection);
      return;
    }
    await reply(
      chatId,
      threadId,
      "No active secure link found.\n\nOpen Orbitask → Settings → Telegram, click Add to group, then try again.",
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

  try {
    const result = await createConnectionFromToken(
      token,
      message.chat,
      threadId,
      message.reply_to_message?.forum_topic_created?.name ??
        (threadId ? `Topic ${threadId}` : null),
    );
    await replyConnected(message.chat, threadId, result);
  } catch (error) {
    await reply(
      chatId,
      threadId,
      error instanceof Error
        ? escapeTelegramHtml(error.message)
        : "Could not connect this chat.",
    );
  }
}

async function handleNew(message: TelegramMessage) {
  const chatId = String(message.chat.id);
  const threadId = message.message_thread_id ?? null;
  const connection = await findChatConnection(chatId, threadId);

  if (connection && message.chat.type !== "private") {
    await reply(
      chatId,
      threadId,
      `Create a card for <b>${escapeTelegramHtml(connection.workspace.name)}</b>:`,
      await connectionActionMarkup({
        workspaceId: connection.workspaceId,
        boardId: connection.boardId,
      }),
    );
    return;
  }

  await reply(
    chatId,
    threadId,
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
  if (command === "/help") {
    const connection = await findChatConnection(
      String(message.chat.id),
      message.message_thread_id ?? null,
    );
    await reply(
      String(message.chat.id),
      message.message_thread_id ?? null,
      connection
        ? `Orbitask commands:\n\n/new — create a card\n/connect — reconnect this chat\n/help — show this message\n\nConnected to <b>${escapeTelegramHtml(connection.workspace.name)}</b>.`
        : "Orbitask commands:\n\n/new — create a card\n/connect — connect this chat\n/help — show this message\n\nConnect this chat from Orbitask → Settings → Telegram.",
      connection
        ? await connectionActionMarkup({
            workspaceId: connection.workspaceId,
            boardId: connection.boardId,
          })
        : undefined,
    );
    return;
  }

  if (await handleTemplateCommand(message, command.slice(1), args)) {
    return;
  }

  await reply(
    String(message.chat.id),
    message.message_thread_id ?? null,
    "Use /new to create a card, /connect to connect this chat, or /help for commands.",
  );
}


async function handleMyChatMember(update: NonNullable<TelegramUpdate["my_chat_member"]>) {
  const { chat, from, old_chat_member, new_chat_member } = update;
  const chatId = String(chat.id);
  const status = new_chat_member.status;
  const previous = old_chat_member.status;

  if (
    (status === "member" || status === "administrator") &&
    previous !== "member" &&
    previous !== "administrator"
  ) {
    const existing = await prisma.telegramConnection.findFirst({
      where: { chatId, messageThreadId: null, isActive: true },
      select: { id: true },
    });
    if (existing) return;

    const token = await prisma.telegramToken.findFirst({
      where: {
        purpose: "connect",
        telegramUserId: String(from.id),
        usedAt: null,
        expiresAt: { gt: new Date() },
        workspaceId: { not: null },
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
    });

    if (!token) {
      await reply(
        chatId,
        null,
        "To connect this chat to Orbitask, open Orbitask → Settings → Telegram and click Add to group or Add to channel.",
      );
      return;
    }

    try {
      let threadId: number | null = null;
      let topicName: string | null = null;

      if (chat.type === "supergroup" && chat.is_forum) {
        const topic = await createTelegramForumTopic(chatId, "Orbitask");
        if (topic.ok && topic.result?.message_thread_id) {
          threadId = topic.result.message_thread_id;
          topicName = topic.result.name ?? "Orbitask";
        } else {
          console.error(
            "Could not create the Orbitask forum topic",
            topic.description,
          );
        }
      }

      const result = await createConnectionFromToken(
        token,
        chat,
        threadId,
        topicName,
      );
      await replyConnected(chat, threadId, result);
    } catch (error) {
      await reply(
        chatId,
        null,
        error instanceof Error
          ? escapeTelegramHtml(error.message)
          : "Could not connect this chat.",
      );
    }
    return;
  }

  if (status === "left" || status === "kicked") {
    const connections = await prisma.telegramConnection.findMany({
      where: { chatId, isActive: true },
      select: { id: true, workspaceId: true },
    });
    if (connections.length === 0) return;

    await prisma.telegramConnection.updateMany({
      where: { id: { in: connections.map((connection) => connection.id) } },
      data: { isActive: false },
    });
    for (const workspaceId of new Set(
      connections.map((connection) => connection.workspaceId),
    )) {
      await notifyWorkspace(workspaceId, "");
    }
  }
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
    if (update.my_chat_member) {
      await handleMyChatMember(update.my_chat_member);
      return NextResponse.json({ ok: true });
    }

    const message = update.message ?? update.channel_post;
    if (!message) return NextResponse.json({ ok: true });

    await rememberTopicFromMessage(message);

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

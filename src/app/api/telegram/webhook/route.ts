import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { notifyWorkspace } from "@/lib/realtime";
import {
  createTelegramForumTopic,
  escapeTelegramHtml,
  getTelegramBotUsername,
  hashTelegramToken,
  sendTelegramMessage,
  telegramAppUrl,
  telegramWebhookSecret,
} from "@/lib/telegram";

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

async function findToken(rawToken: string, purpose: string) {
  return prisma.telegramToken.findUnique({
    where: { tokenHash: hashTelegramToken(rawToken) },
    select: {
      id: true,
      purpose: true,
      userId: true,
      workspaceId: true,
      boardId: true,
      expiresAt: true,
      usedAt: true,
    },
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
    data: { usedAt: new Date() },
  });

  await notifyWorkspace(token.workspaceId, token.userId);

  return {
    workspaceId: workspace.id,
    boardId: token.boardId,
    workspaceName: workspace.name,
    boardName,
    messageThreadId: threadId,
  };
}

async function connectChatFromToken(
  token: ConnectToken,
  chat: TelegramChat,
  rawThreadId: number | null,
  rawTopicName: string | null,
) {
  let threadId = normalizedThreadId(rawThreadId);
  let topicName = threadId ? rawTopicName : null;

  if (chat.type === "supergroup" && chat.is_forum && !threadId) {
    const topic = await createTelegramForumTopic(String(chat.id), "Orbitask");
    if (topic.ok && topic.result?.message_thread_id) {
      threadId = normalizedThreadId(topic.result.message_thread_id);
      topicName = topic.result.name ?? "Orbitask";
    } else {
      console.error(
        "Could not create the Orbitask forum topic",
        topic.description,
      );
    }
  }

  return createConnectionFromToken(token, chat, threadId, topicName);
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
  const rows: Array<Array<{ text: string; url: string }>> = [];
  if (result.boardId) {
    rows.push([
      { text: "Open board", url: `${appUrl}/b/${result.boardId}` },
      { text: "Open Orbitask", url: `${appUrl}/w/${result.workspaceId}` },
    ]);
  } else {
    rows.push([
      { text: "Open Orbitask", url: `${appUrl}/w/${result.workspaceId}` },
    ]);
  }
  rows.push([
    {
      text: "Manage alerts",
      url: `${appUrl}/w/${result.workspaceId}/settings#telegram`,
    },
  ]);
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
    messageThreadId?: number | null;
  },
) {
  await reply(
    String(chat.id),
    result.messageThreadId ?? threadId,
    `Connected to <b>${escapeTelegramHtml(connectionLabel(result))}</b>.\nBoard alerts will appear here.`,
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

  if (payload.startsWith("connect_")) {
    const rawToken = payload.slice("connect_".length);
    const token = await findToken(rawToken, "connect");
    if (!token) {
      await reply(
        chatId,
        threadId,
        "This connection link expired. Open Orbitask → Settings → Telegram to try again.",
      );
      return;
    }

    if (token.usedAt || token.expiresAt < new Date()) {
      const existing = await prisma.telegramConnection.findFirst({
        where: {
          chatId,
          messageThreadId: normalizedThreadId(threadId),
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
        "This connection link expired. Open Orbitask → Settings → Telegram to try again.",
      );
      return;
    }

    if (message.chat.type !== "private") {
      try {
        const result = await connectChatFromToken(
          token,
          message.chat,
          threadId,
          topicNameFromMessage(message) ??
            (normalizedThreadId(threadId) ? `Topic ${threadId}` : null),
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

    const username = await getTelegramBotUsername();
    const keyboard = username
      ? {
          inline_keyboard: [
            [
              {
                text: "Add to group",
                url: `https://t.me/${username}?startgroup=connect_${rawToken}&admin=manage_topics`,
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
      "Add me to the group or channel where you want Orbitask alerts.",
      keyboard,
    );
    return;
  }

  await reply(
    chatId,
    threadId,
    "Orbitask sends board activity alerts to Telegram.\n\nOpen Orbitask → Settings → Telegram to connect a group, or send /connect inside a topic with a connection code.",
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
      where: {
        chatId,
        messageThreadId: normalizedThreadId(threadId),
        isActive: true,
      },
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
    `This chat is already connected to <b>${escapeTelegramHtml(destination)}</b>.\nBoard alerts will appear here.`,
    await connectionActionMarkup({
      workspaceId: connection.workspaceId,
      boardId: connection.boardId,
    }),
  );
}

async function handleConnect(message: TelegramMessage, args: string[]) {
  const chatId = String(message.chat.id);
  const threadId = message.message_thread_id ?? null;
  const existingConnection = await findChatConnection(chatId, threadId);

  if (message.chat.type === "private" && !args[0]) {
    await reply(
      chatId,
      threadId,
      "Open Orbitask → Settings → Telegram → Connect destination to connect a group or channel.",
    );
    return;
  }

  const token = args[0] ? await findToken(args[0], "connect") : null;
  if (!token || token.usedAt || token.expiresAt < new Date()) {
    if (existingConnection) {
      await replyAlreadyConnected(message.chat, threadId, existingConnection);
      return;
    }
    await reply(
      chatId,
      threadId,
      "No active connection link found.\n\nOpen Orbitask → Settings → Telegram and click Connect destination.",
    );
    return;
  }

  try {
    const result = await connectChatFromToken(
      token,
      message.chat,
      threadId,
      topicNameFromMessage(message) ??
        (normalizedThreadId(threadId) ? `Topic ${threadId}` : null),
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

async function handleHelp(message: TelegramMessage) {
  const chatId = String(message.chat.id);
  const threadId = message.message_thread_id ?? null;
  const connection = await findChatConnection(chatId, threadId);
  await reply(
    chatId,
    threadId,
    connection
      ? `Orbitask help:\n\n/connect — check this connection\n/help — show this message\n\nConnected to <b>${escapeTelegramHtml(connection.workspace.name)}</b>. Board alerts are managed in Orbitask Settings → Telegram.`
      : "Orbitask sends board activity to Telegram.\n\nOpen Orbitask → Settings → Telegram → Connect destination to connect a group, or send /connect inside a topic with a connection code.",
    connection
      ? await connectionActionMarkup({
          workspaceId: connection.workspaceId,
          boardId: connection.boardId,
        })
      : undefined,
  );
}

async function handleCommand(message: TelegramMessage) {
  const text = message.text?.trim();
  if (!text?.startsWith("/")) return;

  const parts = text.split(/\s+/);
  const command = parts[0].split("@")[0].toLowerCase();
  const args = parts.slice(1);

  if (command === "/start") return handleStart(message);
  if (command === "/connect") return handleConnect(message, args);
  if (command === "/help") return handleHelp(message);
  if (command === "/new") {
    await reply(
      String(message.chat.id),
      message.message_thread_id ?? null,
      "Creating cards from Telegram is no longer available. Use Orbitask directly.",
    );
    return;
  }

  await reply(
    String(message.chat.id),
    message.message_thread_id ?? null,
    "Use /connect to connect this chat or /help for help.",
  );
}

async function handleMyChatMember(
  update: NonNullable<TelegramUpdate["my_chat_member"]>,
) {
  const { chat, old_chat_member, new_chat_member } = update;
  const chatId = String(chat.id);
  const status = new_chat_member.status;
  const previous = old_chat_member.status;

  if (
    (status === "member" || status === "administrator") &&
    previous !== "member" &&
    previous !== "administrator"
  ) {
    // Groups connect through the /start connect_<token> message delivered by
    // Telegram's startgroup deep link, which carries the one-time token.
    // Channels don't support start parameters, so match the latest pending
    // workspace connection token.
    if (chat.type !== "channel") return;

    const existing = await prisma.telegramConnection.findFirst({
      where: { chatId, isActive: true },
      select: { id: true },
    });
    if (existing) return;

    const token = await prisma.telegramToken.findFirst({
      where: {
        purpose: "connect",
        workspaceId: { not: null },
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
        expiresAt: true,
        usedAt: true,
      },
    });

    if (!token) {
      await reply(
        chatId,
        null,
        "To connect this channel to Orbitask, open Orbitask → Settings → Telegram and click Connect destination.",
      );
      return;
    }

    try {
      const result = await createConnectionFromToken(token, chat, null, null);
      await replyConnected(chat, null, result);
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
    await handleCommand(message);
  } catch (error) {
    console.error("Telegram webhook failed", error);
  }

  return NextResponse.json({ ok: true });
}

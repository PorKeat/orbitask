"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import {
  requireBoardAccess,
  requireUser,
  requireWorkspaceAccess,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyWorkspace } from "@/lib/realtime";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createTelegramForumTopic,
  createTelegramTokenValue,
  ensureTelegramWebhook,
  escapeTelegramHtml,
  getTelegramBotId,
  getTelegramBotUsername,
  hashTelegramToken,
  sendTelegramMessage,
  telegramApi,
  telegramAppUrl,
  telegramConfigured,
} from "@/lib/telegram";
import {
  normalizeTelegramEvents,
  parseTelegramTopicLink,
  telegramChatIdWithoutPrefix,
  validateTelegramPattern,
} from "@/lib/telegram-shared";

const prioritySchema = z.enum(["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"]);
const commandSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{1,32}$/, "Use lowercase letters, numbers, and underscores.");

async function assertBoardAppearanceAccess(boardId: string, workspaceId?: string) {
  const { user, board, accessLevel } = await requireBoardAccess(boardId, "EDIT");
  if (workspaceId && board.workspaceId !== workspaceId) {
    throw new Error("Board does not belong to this workspace.");
  }
  if (board.createdById !== user.id && accessLevel !== "MANAGE") {
    throw new Error("You cannot manage Telegram alerts for this board.");
  }
  return { user, board };
}

async function assertConnectionAccess(connection: {
  workspaceId: string;
  boardId: string | null;
}) {
  if (connection.boardId) {
    return (await assertBoardAppearanceAccess(connection.boardId, connection.workspaceId)).user;
  }
  const { user } = await requireWorkspaceAccess(connection.workspaceId, "ADMIN");
  return user;
}

function revalidateTelegramPaths(workspaceId: string, boardId?: string | null) {
  revalidatePath(`/w/${workspaceId}/settings`);
  if (boardId) revalidatePath(`/b/${boardId}`);
}

const topicSelectionSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("general") }),
  z.object({
    mode: z.literal("existing"),
    threadId: z.number().int().positive(),
  }),
  z.object({
    mode: z.literal("new"),
    name: z.string().trim().min(1).max(128),
  }),
  z.object({ mode: z.literal("link"), link: z.string().trim().min(1).max(500) }),
]);

export type TelegramTopicSelection = z.infer<typeof topicSelectionSchema>;

export type TelegramTopicPickerData = {
  chatId: string;
  chatTitle: string | null;
  chatType: string;
  isForum: boolean;
  canManageTopics: boolean;
  botUsername: string | null;
  topics: Array<{ threadId: number; name: string | null }>;
  current: {
    connectionId: string | null;
    messageThreadId: number | null;
    topicName: string | null;
  } | null;
};

async function inspectTelegramChat(chatId: string) {
  const response = await telegramApi<{ is_forum?: boolean; username?: string }>(
    "getChat",
    { chat_id: chatId },
  );
  if (!response.ok) {
    throw new Error(
      response.description ?? "Could not inspect this Telegram chat.",
    );
  }
  const result =
    response.result && typeof response.result === "object"
      ? response.result
      : null;
  return {
    isForum: Boolean(result?.is_forum),
    username: result?.username ?? null,
  };
}

async function rememberTelegramTopic(
  chatId: string,
  threadId: number,
  name: string | null,
) {
  await prisma.telegramChatTopic.upsert({
    where: { chatId_threadId: { chatId, threadId } },
    create: { chatId, threadId, name },
    update: name ? { name } : {},
  });
}

async function assertTopicAvailable(input: {
  workspaceId: string;
  boardId: string | null;
  chatId: string;
  messageThreadId: number | null;
  excludeConnectionId?: string;
}) {
  const conflict = await prisma.telegramConnection.findFirst({
    where: {
      chatId: input.chatId,
      messageThreadId: input.messageThreadId,
      isActive: true,
      ...(input.excludeConnectionId
        ? { NOT: { id: input.excludeConnectionId } }
        : {}),
    },
    select: { workspaceId: true, boardId: true },
  });
  if (
    conflict &&
    (conflict.workspaceId !== input.workspaceId ||
      conflict.boardId !== input.boardId)
  ) {
    throw new Error(
      "This topic is already connected to another Orbitask destination.",
    );
  }
}

async function resolveTelegramTopicSelection(input: {
  chatId: string;
  chatType: string;
  isForum: boolean;
  username: string | null;
  selection: TelegramTopicSelection;
}) {
  const { chatId, chatType, isForum, username, selection } = input;
  if (chatType === "channel" || chatType === "private") {
    throw new Error("Channels and private chats do not have topics.");
  }
  if (selection.mode === "general") {
    return { messageThreadId: null as number | null, topicName: null as string | null };
  }
  if (!isForum) {
    throw new Error(
      "This group does not have Topics enabled. Turn on Topics in the group settings, then try again.",
    );
  }
  if (selection.mode === "existing") {
    const topic = await prisma.telegramChatTopic.findUnique({
      where: {
        chatId_threadId: { chatId, threadId: selection.threadId },
      },
      select: { threadId: true, name: true },
    });
    if (!topic) {
      throw new Error(
        "Choose a topic from the list or paste its Telegram link.",
      );
    }
    return { messageThreadId: topic.threadId, topicName: topic.name };
  }
  if (selection.mode === "new") {
    const topic = await createTelegramForumTopic(chatId, selection.name);
    if (!topic.ok || !topic.result?.message_thread_id) {
      throw new Error(
        "Could not create a topic. Make the bot an admin with Manage topics, then try again.",
      );
    }
    const threadId = topic.result.message_thread_id;
    const name = topic.result.name?.trim() || selection.name;
    await rememberTelegramTopic(chatId, threadId, name);
    return { messageThreadId: threadId, topicName: name };
  }

  const parsed = parseTelegramTopicLink(selection.link);
  if (!parsed.ok) throw new Error(parsed.error);
  if (
    parsed.chatInternalId &&
    parsed.chatInternalId !== telegramChatIdWithoutPrefix(chatId)
  ) {
    throw new Error("That link is for a different Telegram group.");
  }
  if (
    parsed.chatUsername &&
    (!username ||
      parsed.chatUsername.toLowerCase() !== username.toLowerCase())
  ) {
    throw new Error("That link is for a different Telegram group.");
  }
  if (parsed.threadId === 1) {
    return { messageThreadId: null as number | null, topicName: null as string | null };
  }
  const check = await telegramApi("sendChatAction", {
    chat_id: chatId,
    action: "typing",
    message_thread_id: parsed.threadId,
  });
  if (!check.ok) {
    throw new Error(
      check.description ?? "Could not find that topic in this group.",
    );
  }
  const existing = await prisma.telegramChatTopic.findUnique({
    where: { chatId_threadId: { chatId, threadId: parsed.threadId } },
    select: { name: true },
  });
  if (!existing) {
    await rememberTelegramTopic(chatId, parsed.threadId, null);
  }
  return {
    messageThreadId: parsed.threadId,
    topicName: existing?.name ?? null,
  };
}

export async function createTelegramConnectToken(input: {
  workspaceId: string;
  boardId?: string | null;
}): Promise<ActionResult<{ token: string; deepLink: string; botUsername: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1).nullable().optional(),
      })
      .parse(input);

    if (!telegramConfigured()) {
      throw new Error(
        "Telegram is not configured. Add TELEGRAM_BOT_TOKEN on the server first.",
      );
    }

    let workspaceId = data.workspaceId;
    if (data.boardId) {
      const { board } = await assertBoardAppearanceAccess(
        data.boardId,
        data.workspaceId,
      );
      workspaceId = board.workspaceId;
    } else {
      await requireWorkspaceAccess(data.workspaceId, "ADMIN");
    }

    await ensureTelegramWebhook();
    const botUsername = await getTelegramBotUsername();
    if (!botUsername) {
      throw new Error("Could not resolve the Telegram bot username.");
    }

    const user = await requireUser();
    if (!checkRateLimit(`telegram-token:${user.id}`, 10, 10 * 60 * 1000)) {
      throw new Error("Too many Telegram connection attempts. Try again in a few minutes.");
    }
    const token = createTelegramTokenValue();
    await prisma.telegramToken.create({
      data: {
        tokenHash: hashTelegramToken(token),
        purpose: "connect",
        userId: user.id,
        workspaceId,
        boardId: data.boardId ?? null,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      token,
      botUsername,
      deepLink: `https://t.me/${botUsername}?start=connect_${token}`,
    };
  });
}


export async function createTelegramAddLinks(input: {
  workspaceId: string;
  boardId?: string | null;
}): Promise<
  ActionResult<{
    groupUrl: string;
    channelUrl: string;
    botUsername: string;
  }>
> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1).nullable().optional(),
      })
      .parse(input);

    if (!telegramConfigured()) {
      throw new Error(
        "Telegram is not configured. Add TELEGRAM_BOT_TOKEN on the server first.",
      );
    }

    let workspaceId = data.workspaceId;
    if (data.boardId) {
      const { board } = await assertBoardAppearanceAccess(
        data.boardId,
        data.workspaceId,
      );
      workspaceId = board.workspaceId;
    } else {
      await requireWorkspaceAccess(data.workspaceId, "ADMIN");
    }

    const user = await requireUser();
    const link = await prisma.telegramUserLink.findUnique({
      where: { userId: user.id },
      select: { telegramUserId: true },
    });
    if (!link) {
      throw new Error(
        "Link your Telegram account first, then add the bot to a group or channel.",
      );
    }
    if (!checkRateLimit(`telegram-token:${user.id}`, 10, 10 * 60 * 1000)) {
      throw new Error(
        "Too many Telegram connection attempts. Try again in a few minutes.",
      );
    }

    await ensureTelegramWebhook();
    const botUsername = await getTelegramBotUsername();
    if (!botUsername) {
      throw new Error("Could not resolve the Telegram bot username.");
    }

    const token = createTelegramTokenValue();
    await prisma.telegramToken.create({
      data: {
        tokenHash: hashTelegramToken(token),
        purpose: "connect",
        userId: user.id,
        workspaceId,
        boardId: data.boardId ?? null,
        telegramUserId: link.telegramUserId,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      botUsername,
      groupUrl: `https://t.me/${botUsername}?startgroup&admin=manage_topics`,
      channelUrl: `https://t.me/${botUsername}?startchannel&admin=post_messages+edit_messages+delete_messages`,
    };
  });
}


export async function setTelegramBoardEnabled(input: {
  workspaceId: string;
  boardId: string;
  enabled: boolean;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1),
        enabled: z.boolean(),
      })
      .parse(input);
    await requireWorkspaceAccess(data.workspaceId, "ADMIN");
    const board = await prisma.board.findFirst({
      where: { id: data.boardId, workspaceId: data.workspaceId },
      select: { id: true },
    });
    if (!board) throw new Error("Board not found in this workspace.");

    await prisma.telegramBoardRoute.upsert({
      where: { boardId: board.id },
      create: {
        workspaceId: data.workspaceId,
        boardId: board.id,
        enabled: data.enabled,
      },
      update: { enabled: data.enabled },
    });
    revalidatePath(`/w/${data.workspaceId}/settings`);
    revalidatePath(`/b/${board.id}`);
    return undefined;
  });
}

export async function createTelegramLinkToken(): Promise<
  ActionResult<{ token: string; deepLink: string; botUsername: string }>
> {
  return safeAction(async () => {
    const user = await requireUser();
    if (!telegramConfigured()) {
      throw new Error(
        "Telegram is not configured. Add TELEGRAM_BOT_TOKEN on the server first.",
      );
    }
    await ensureTelegramWebhook();
    const botUsername = await getTelegramBotUsername();
    if (!botUsername) {
      throw new Error("Could not resolve the Telegram bot username.");
    }
    if (!checkRateLimit(`telegram-token:${user.id}`, 10, 10 * 60 * 1000)) {
      throw new Error("Too many Telegram link attempts. Try again in a few minutes.");
    }
    const token = createTelegramTokenValue();
    await prisma.telegramToken.create({
      data: {
        tokenHash: hashTelegramToken(token),
        purpose: "link",
        userId: user.id,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    return {
      token,
      botUsername,
      deepLink: `https://t.me/${botUsername}?start=link_${token}`,
    };
  });
}

export async function unlinkTelegramAccount(): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const user = await requireUser();
    await prisma.telegramUserLink.deleteMany({ where: { userId: user.id } });
    return undefined;
  });
}

export async function updateTelegramConnection(input: {
  connectionId: string;
  events?: string[];
  isActive?: boolean;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        connectionId: z.string().min(1),
        events: z.array(z.string()).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(input);
    const connection = await prisma.telegramConnection.findUnique({
      where: { id: data.connectionId },
      select: { id: true, workspaceId: true, boardId: true },
    });
    if (!connection) throw new Error("Telegram destination not found.");
    await assertConnectionAccess(connection);

    await prisma.telegramConnection.update({
      where: { id: connection.id },
      data: {
        ...(data.events ? { events: normalizeTelegramEvents(data.events) } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });
    revalidateTelegramPaths(connection.workspaceId, connection.boardId);
    return undefined;
  });
}


export async function getTelegramTopicPicker(input: {
  workspaceId: string;
  boardId?: string | null;
  connectionId?: string | null;
  chatId?: string | null;
}): Promise<ActionResult<TelegramTopicPickerData>> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1).nullable().optional(),
        connectionId: z.string().min(1).nullable().optional(),
        chatId: z.string().min(1).nullable().optional(),
      })
      .parse(input);

    if (!data.connectionId && !data.chatId) {
      throw new Error("Choose a Telegram chat first.");
    }

    let chatId: string;
    let chatTitle: string | null;
    let chatType: string;
    let storedIsForum: boolean | null = null;
    let current: TelegramTopicPickerData["current"] = null;

    if (data.connectionId) {
      const connection = await prisma.telegramConnection.findUnique({
        where: { id: data.connectionId },
        select: {
          id: true,
          workspaceId: true,
          boardId: true,
          chatId: true,
          chatTitle: true,
          chatType: true,
          isForum: true,
          messageThreadId: true,
          topicName: true,
        },
      });
      if (!connection || connection.workspaceId !== data.workspaceId) {
        throw new Error("Telegram destination not found.");
      }
      if (data.boardId && connection.boardId !== data.boardId) {
        throw new Error("Telegram destination not found for this board.");
      }
      await assertConnectionAccess(connection);
      chatId = connection.chatId;
      chatTitle = connection.chatTitle;
      chatType = connection.chatType;
      storedIsForum = connection.isForum;
      current = {
        connectionId: connection.id,
        messageThreadId: connection.messageThreadId,
        topicName: connection.topicName,
      };
    } else {
      if (data.boardId) {
        const { board } = await assertBoardAppearanceAccess(
          data.boardId,
          data.workspaceId,
        );
        if (board.workspaceId !== data.workspaceId) {
          throw new Error("Board does not belong to this workspace.");
        }
      } else {
        await requireWorkspaceAccess(data.workspaceId, "ADMIN");
      }
      const source = await prisma.telegramConnection.findFirst({
        where: { workspaceId: data.workspaceId, chatId: data.chatId! },
        orderBy: { updatedAt: "desc" },
        select: {
          chatId: true,
          chatTitle: true,
          chatType: true,
          isForum: true,
        },
      });
      if (!source) {
        throw new Error("This Telegram chat is not connected to the workspace.");
      }
      chatId = source.chatId;
      chatTitle = source.chatTitle;
      chatType = source.chatType;
      storedIsForum = source.isForum;
    }

    let isForum = storedIsForum ?? false;
    let canManageTopics = false;
    if (chatType === "supergroup") {
      const info = await inspectTelegramChat(chatId);
      isForum = info.isForum;
      if (isForum) {
        const botId = await getTelegramBotId();
        if (botId) {
          const member = await telegramApi<{
            status?: string;
            can_manage_topics?: boolean;
          }>("getChatMember", { chat_id: chatId, user_id: botId });
          const memberResult =
            member.ok && member.result && typeof member.result === "object"
              ? member.result
              : null;
          canManageTopics =
            memberResult?.status === "creator" ||
            (memberResult?.status === "administrator" &&
              memberResult.can_manage_topics === true);
        }
      }
    }
    const botUsername = await getTelegramBotUsername();

    const storedTopics = await prisma.telegramChatTopic.findMany({
      where: { chatId },
      orderBy: { threadId: "asc" },
      select: { threadId: true, name: true },
    });
    const topicMap = new Map<number, string | null>();
    for (const topic of storedTopics) {
      if (topic.threadId > 1) topicMap.set(topic.threadId, topic.name);
    }
    if (
      current?.messageThreadId &&
      current.messageThreadId > 1 &&
      !topicMap.has(current.messageThreadId)
    ) {
      topicMap.set(current.messageThreadId, current.topicName);
    }

    return {
      chatId,
      chatTitle,
      chatType,
      isForum,
      canManageTopics,
      botUsername,
      topics: Array.from(topicMap, ([threadId, name]) => ({
        threadId,
        name,
      })).sort((a, b) =>
        (a.name ?? `Topic ${a.threadId}`).localeCompare(
          b.name ?? `Topic ${b.threadId}`,
        ),
      ),
      current,
    };
  });
}

export async function setTelegramDestinationTopic(input: {
  connectionId: string;
  selection: TelegramTopicSelection;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        connectionId: z.string().min(1),
        selection: topicSelectionSchema,
      })
      .parse(input);
    const connection = await prisma.telegramConnection.findUnique({
      where: { id: data.connectionId },
      select: {
        id: true,
        workspaceId: true,
        boardId: true,
        chatId: true,
        chatType: true,
        isForum: true,
      },
    });
    if (!connection) throw new Error("Telegram destination not found.");
    const user = await assertConnectionAccess(connection);
    if (connection.chatType === "channel" || connection.chatType === "private") {
      throw new Error("Channels and private chats do not have topics.");
    }

    const needsTopics = data.selection.mode !== "general";
    const info = needsTopics
      ? await inspectTelegramChat(connection.chatId)
      : { isForum: connection.isForum ?? false, username: null };
    const selection = await resolveTelegramTopicSelection({
      chatId: connection.chatId,
      chatType: connection.chatType,
      isForum: info.isForum,
      username: info.username,
      selection: data.selection,
    });
    await assertTopicAvailable({
      workspaceId: connection.workspaceId,
      boardId: connection.boardId,
      chatId: connection.chatId,
      messageThreadId: selection.messageThreadId,
      excludeConnectionId: connection.id,
    });
    await prisma.telegramConnection.update({
      where: { id: connection.id },
      data: {
        messageThreadId: selection.messageThreadId,
        topicName: selection.topicName,
        ...(needsTopics ? { isForum: info.isForum } : {}),
      },
    });
    await notifyWorkspace(connection.workspaceId, user.id);
    revalidateTelegramPaths(connection.workspaceId, connection.boardId);
    return undefined;
  });
}

export async function saveTelegramBoardTopic(input: {
  workspaceId: string;
  boardId: string;
  connectionId?: string | null;
  chatId?: string | null;
  selection: TelegramTopicSelection;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1),
        connectionId: z.string().min(1).nullable().optional(),
        chatId: z.string().min(1).nullable().optional(),
        selection: topicSelectionSchema,
      })
      .parse(input);
    const { user, board } = await assertBoardAppearanceAccess(
      data.boardId,
      data.workspaceId,
    );

    if (data.connectionId) {
      const connection = await prisma.telegramConnection.findUnique({
        where: { id: data.connectionId },
        select: {
          id: true,
          workspaceId: true,
          boardId: true,
          chatId: true,
          chatType: true,
          isForum: true,
        },
      });
      if (
        !connection ||
        connection.workspaceId !== board.workspaceId ||
        connection.boardId !== board.id
      ) {
        throw new Error("Board Telegram destination not found.");
      }
      if (
        connection.chatType === "channel" ||
        connection.chatType === "private"
      ) {
        throw new Error("Channels and private chats do not have topics.");
      }
      const needsTopics = data.selection.mode !== "general";
      const info = needsTopics
        ? await inspectTelegramChat(connection.chatId)
        : { isForum: connection.isForum ?? false, username: null };
      const selection = await resolveTelegramTopicSelection({
        chatId: connection.chatId,
        chatType: connection.chatType,
        isForum: info.isForum,
        username: info.username,
        selection: data.selection,
      });
      await assertTopicAvailable({
        workspaceId: board.workspaceId,
        boardId: board.id,
        chatId: connection.chatId,
        messageThreadId: selection.messageThreadId,
        excludeConnectionId: connection.id,
      });
      await prisma.telegramConnection.update({
        where: { id: connection.id },
        data: {
          messageThreadId: selection.messageThreadId,
          topicName: selection.topicName,
          ...(needsTopics ? { isForum: info.isForum } : {}),
        },
      });
      await notifyWorkspace(board.workspaceId, user.id);
      revalidateTelegramPaths(board.workspaceId, board.id);
      return undefined;
    }

    if (!data.chatId) throw new Error("Choose a Telegram chat first.");
    const source = await prisma.telegramConnection.findFirst({
      where: { workspaceId: board.workspaceId, chatId: data.chatId },
      orderBy: { updatedAt: "desc" },
      select: { chatTitle: true, chatType: true, isForum: true },
    });
    if (!source) {
      throw new Error("This Telegram chat is not connected to the workspace.");
    }
    if (source.chatType === "channel" || source.chatType === "private") {
      throw new Error("Channels and private chats do not have topics.");
    }
    const info = await inspectTelegramChat(data.chatId);
    const selection = await resolveTelegramTopicSelection({
      chatId: data.chatId,
      chatType: source.chatType,
      isForum: info.isForum,
      username: info.username,
      selection: data.selection,
    });
    await assertTopicAvailable({
      workspaceId: board.workspaceId,
      boardId: board.id,
      chatId: data.chatId,
      messageThreadId: selection.messageThreadId,
    });
    await prisma.telegramConnection.create({
      data: {
        workspaceId: board.workspaceId,
        boardId: board.id,
        chatId: data.chatId,
        chatTitle: source.chatTitle,
        chatType: source.chatType,
        isForum: info.isForum,
        messageThreadId: selection.messageThreadId,
        topicName: selection.topicName,
        createdById: user.id,
      },
    });
    await notifyWorkspace(board.workspaceId, user.id);
    revalidateTelegramPaths(board.workspaceId, board.id);
    return undefined;
  });
}

export async function clearTelegramBoardDestination(input: {
  workspaceId: string;
  boardId: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1),
      })
      .parse(input);
    const { user, board } = await assertBoardAppearanceAccess(
      data.boardId,
      data.workspaceId,
    );
    await prisma.telegramConnection.deleteMany({
      where: { workspaceId: board.workspaceId, boardId: board.id },
    });
    await notifyWorkspace(board.workspaceId, user.id);
    revalidateTelegramPaths(board.workspaceId, board.id);
    return undefined;
  });
}

export async function deleteTelegramConnection(
  connectionId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(connectionId);
    const connection = await prisma.telegramConnection.findUnique({
      where: { id },
      select: { id: true, workspaceId: true, boardId: true },
    });
    if (!connection) return undefined;
    await assertConnectionAccess(connection);
    await prisma.telegramConnection.delete({ where: { id } });
    revalidateTelegramPaths(connection.workspaceId, connection.boardId);
    return undefined;
  });
}

export async function testTelegramConnection(
  connectionId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(connectionId);
    const connection = await prisma.telegramConnection.findUnique({
      where: { id },
      select: {
        id: true,
        workspaceId: true,
        boardId: true,
        chatId: true,
        messageThreadId: true,
        workspace: { select: { name: true } },
        board: { select: { name: true } },
      },
    });
    if (!connection) throw new Error("Telegram destination not found.");
    await assertConnectionAccess(connection);

    const label = connection.board?.name
      ? `${connection.board.name} in ${connection.workspace.name}`
      : connection.workspace.name;
    const result = await sendTelegramMessage({
      chatId: connection.chatId,
      threadId: connection.messageThreadId,
      text: `✅ Telegram alerts are connected to <b>${escapeTelegramHtml(label)}</b>.\n\nBoard activity will appear here.`,
      replyMarkup: {
        inline_keyboard: [
          [
            {
              text: "Open Orbitask",
              url: telegramAppUrl(),
            },
          ],
        ],
      },
    });
    if (!result.ok) {
      throw new Error(result.description ?? "Could not send the test message.");
    }
    return undefined;
  });
}

const templateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  command: z.string().trim().optional(),
  boardId: z.string().min(1),
  listId: z.string().min(1),
  titlePattern: z.string().trim().min(1).max(250),
  descriptionPattern: z.string().trim().max(4000).optional().nullable(),
  defaultPriority: prioritySchema,
});

async function validateTemplateInput(
  workspaceId: string,
  input: z.infer<typeof templateSchema>,
  excludeId?: string,
) {
  const titleError = validateTelegramPattern(input.titlePattern, ["title"]);
  if (titleError) throw new Error(titleError);
  if (!input.titlePattern.includes("{title}")) {
    throw new Error("Title pattern must include {title}.");
  }
  const descriptionError = validateTelegramPattern(
    input.descriptionPattern,
    ["description"],
  );
  if (descriptionError) throw new Error(descriptionError);

  let command: string | null = null;
  if (input.command) {
    command = commandSchema.parse(input.command);
    const conflict = await prisma.telegramTemplate.findFirst({
      where: {
        workspaceId,
        command,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (conflict) {
      throw new Error(`The /${command} command is already used by another template.`);
    }
  }

  const board = await prisma.board.findFirst({
    where: { id: input.boardId, workspaceId, archivedAt: null },
    select: { id: true },
  });
  if (!board) throw new Error("Board not found in this workspace.");

  const list = await prisma.list.findFirst({
    where: {
      id: input.listId,
      boardId: input.boardId,
      archivedAt: null,
    },
    select: { id: true },
  });
  if (!list) throw new Error("List not found on that board.");

  return command;
}

export async function createTelegramTemplate(input: {
  workspaceId: string;
  name: string;
  command?: string;
  boardId: string;
  listId: string;
  titlePattern: string;
  descriptionPattern?: string | null;
  defaultPriority: z.infer<typeof prioritySchema>;
}): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const workspaceId = z.string().min(1).parse(input.workspaceId);
    await requireWorkspaceAccess(workspaceId, "ADMIN");
    const data = templateSchema.parse(input);
    const command = await validateTemplateInput(workspaceId, data);
    const template = await prisma.telegramTemplate.create({
      data: {
        workspaceId,
        name: data.name,
        command,
        boardId: data.boardId,
        listId: data.listId,
        titlePattern: data.titlePattern,
        descriptionPattern: data.descriptionPattern?.trim() || null,
        defaultPriority: data.defaultPriority,
      },
      select: { id: true },
    });
    revalidatePath(`/w/${workspaceId}/settings`);
    return { id: template.id };
  });
}

export async function updateTelegramTemplate(input: {
  templateId: string;
  name: string;
  command?: string;
  boardId: string;
  listId: string;
  titlePattern: string;
  descriptionPattern?: string | null;
  defaultPriority: z.infer<typeof prioritySchema>;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const templateId = z.string().min(1).parse(input.templateId);
    const existing = await prisma.telegramTemplate.findUnique({
      where: { id: templateId },
      select: { id: true, workspaceId: true },
    });
    if (!existing) throw new Error("Template not found.");
    await requireWorkspaceAccess(existing.workspaceId, "ADMIN");
    const data = templateSchema.parse(input);
    const command = await validateTemplateInput(
      existing.workspaceId,
      data,
      existing.id,
    );
    await prisma.telegramTemplate.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        command,
        boardId: data.boardId,
        listId: data.listId,
        titlePattern: data.titlePattern,
        descriptionPattern: data.descriptionPattern?.trim() || null,
        defaultPriority: data.defaultPriority,
      },
    });
    revalidatePath(`/w/${existing.workspaceId}/settings`);
    return undefined;
  });
}

export async function deleteTelegramTemplate(
  templateId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(templateId);
    const existing = await prisma.telegramTemplate.findUnique({
      where: { id },
      select: { id: true, workspaceId: true },
    });
    if (!existing) return undefined;
    await requireWorkspaceAccess(existing.workspaceId, "ADMIN");
    await prisma.telegramTemplate.delete({ where: { id: existing.id } });
    revalidatePath(`/w/${existing.workspaceId}/settings`);
    return undefined;
  });
}

export type BoardTelegramConnection = {
  id: string;
  boardId?: string | null;
  chatId: string;
  chatTitle: string | null;
  topicName: string | null;
  chatType: string;
  isForum: boolean | null;
  messageThreadId: number | null;
  events: string[];
  isActive: boolean;
};

export type BoardTelegramSettingsData = {
  workspaceId: string;
  boardId: string;
  canManage: boolean;
  telegramConfigured: boolean;
  connections: BoardTelegramConnection[];
  workspaceConnections: BoardTelegramConnection[];
  workspaceDefaultConnections: number;
  telegramLinked: boolean;
  boardConnections: BoardTelegramConnection[];
  boardRoutes: Array<{ boardId: string; enabled: boolean }>;
};

export async function getBoardTelegramSettings(
  boardId: string,
): Promise<ActionResult<BoardTelegramSettingsData>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(boardId);
    const { user, board, accessLevel } = await requireBoardAccess(id, "EDIT");
    const [
      connections,
      workspaceConnections,
      boardConnections,
      boardRoutes,
      workspaceDefaultConnections,
      telegramLink,
    ] = await Promise.all([
      prisma.telegramConnection.findMany({
        where: { boardId: board.id },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          boardId: true,
          chatId: true,
          chatTitle: true,
          topicName: true,
          chatType: true,
          isForum: true,
          messageThreadId: true,
          events: true,
          isActive: true,
        },
      }),
      prisma.telegramConnection.findMany({
        where: {
          workspaceId: board.workspaceId,
          boardId: null,
          isActive: true,
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          boardId: true,
          chatId: true,
          chatTitle: true,
          topicName: true,
          chatType: true,
          isForum: true,
          messageThreadId: true,
          events: true,
          isActive: true,
        },
      }),
      prisma.telegramConnection.findMany({
        where: {
          workspaceId: board.workspaceId,
          boardId: { not: null },
          isActive: true,
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          boardId: true,
          chatId: true,
          chatTitle: true,
          topicName: true,
          chatType: true,
          isForum: true,
          messageThreadId: true,
          events: true,
          isActive: true,
        },
      }),
      prisma.telegramBoardRoute.findMany({
        where: { workspaceId: board.workspaceId },
        select: { boardId: true, enabled: true },
      }),
      prisma.telegramConnection.count({
        where: {
          workspaceId: board.workspaceId,
          boardId: null,
          isActive: true,
        },
      }),
      prisma.telegramUserLink.findUnique({
        where: { userId: user.id },
        select: { telegramUserId: true },
      }),
    ]);
    return {
      workspaceId: board.workspaceId,
      boardId: board.id,
      canManage: board.createdById === user.id || accessLevel === "MANAGE",
      telegramConfigured: telegramConfigured(),
      connections,
      workspaceConnections,
      boardConnections,
      boardRoutes,
      workspaceDefaultConnections,
      telegramLinked: Boolean(telegramLink),
    };
  });
}

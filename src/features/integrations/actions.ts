"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import {
  requireBoardAccess,
  requireUser,
  requireWorkspaceAccess,
} from "@/lib/auth";
import { accessibleBoardWhere } from "@/lib/board-visibility";
import { prisma } from "@/lib/db";
import { telegramAlertBoards } from "@/lib/telegram-alert-targets";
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
import { buildTelegramAlertText } from "@/lib/telegram-format";
import {
  isValidTelegramTimeZone,
  normalizeTelegramAlertConfig,
  normalizeTelegramEvents,
  parseTelegramTopicLink,
  telegramChatIdWithoutPrefix,
  telegramPriorityLabel,
  type TelegramAlertConfig,
} from "@/lib/telegram-shared";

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
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      botUsername,
      groupUrl: `https://t.me/${botUsername}?startgroup=connect_${token}&admin=manage_topics`,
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

const alertConfigSchema = z.object({
  excludedBoardIds: z.array(z.string().min(1)).max(200).default([]),
  minPriority: z
    .enum(["ANY", "LOW", "MEDIUM", "HIGH", "URGENT"])
    .default("ANY"),
  moveAlertMode: z.enum(["ALL", "SELECTED"]).default("ALL"),
  moveAlertTargets: z.array(z.string().min(1)).max(500).default([]),
  includeActor: z.boolean().default(true),
  includeMeta: z.boolean().default(true),
  includeComment: z.boolean().default(true),
  includeLinks: z.boolean().default(true),
  format: z.enum(["COMPACT", "DETAILED"]).default("DETAILED"),
  quietHours: z
    .object({
      enabled: z.boolean().default(false),
      start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      timezone: z
        .string()
        .min(1)
        .max(64)
        .refine(isValidTelegramTimeZone, "Pick a valid time zone."),
    })
    .default({
      enabled: false,
      start: "22:00",
      end: "07:00",
      timezone: "UTC",
    }),
});

export async function updateTelegramConnection(input: {
  connectionId: string;
  events?: string[];
  alertConfig?: TelegramAlertConfig;
  isActive?: boolean;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        connectionId: z.string().min(1),
        events: z.array(z.string()).optional(),
        alertConfig: alertConfigSchema.optional(),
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
        ...(data.alertConfig
          ? {
              alertConfig: normalizeTelegramAlertConfig(
                data.alertConfig,
              ) as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });
    revalidateTelegramPaths(connection.workspaceId, connection.boardId);
    return undefined;
  });
}

export async function testTelegramAlertSettings(input: {
  connectionId: string;
  events: string[];
  alertConfig: TelegramAlertConfig;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        connectionId: z.string().min(1),
        events: z.array(z.string()),
        alertConfig: alertConfigSchema,
      })
      .parse(input);
    const connection = await prisma.telegramConnection.findUnique({
      where: { id: data.connectionId },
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
    const user = await assertConnectionAccess(connection);

    const config = normalizeTelegramAlertConfig(data.alertConfig);
    const events = normalizeTelegramEvents(data.events);
    const workspaceName = connection.workspace.name;
    const actorName = user.name ?? user.email ?? "A teammate";
    const realCard = await prisma.card.findFirst({
      where: {
        archivedAt: null,
        board: {
          archivedAt: null,
          ...(connection.boardId
            ? { id: connection.boardId }
            : {
                workspaceId: connection.workspaceId,
                ...accessibleBoardWhere(user.id),
              }),
        },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        priority: true,
        dueAt: true,
        board: { select: { name: true } },
        list: { select: { title: true } },
      },
    });
    const latestComment =
      realCard && config.includeComment
        ? await prisma.comment.findFirst({
            where: { cardId: realCard.id },
            orderBy: { createdAt: "desc" },
            select: { body: true },
          })
        : null;
    const meta: string[] = [];
    if (realCard) {
      if (realCard.priority !== "NONE") {
        meta.push(`Priority: ${telegramPriorityLabel(realCard.priority)}`);
      }
      if (realCard.dueAt) {
        meta.push(
          `Due: ${new Intl.DateTimeFormat("en-US", {
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          }).format(realCard.dueAt)}`,
        );
      }
    }
    const previewNote = `<i>Preview · ${events.length} alert type${events.length === 1 ? "" : "s"} enabled${config.quietHours.enabled ? ` · quiet hours ${config.quietHours.start}–${config.quietHours.end}` : ""}</i>`;
    const text = `${buildTelegramAlertText({
      format: config.format,
      title: realCard
        ? realCard.title
        : connection.board
          ? `No cards in ${connection.board.name} yet`
          : "No cards in this workspace yet",
      boardName: realCard
        ? realCard.board.name
        : (connection.board?.name ?? workspaceName),
      listTitle: realCard
        ? realCard.list.title
        : (connection.board ? workspaceName : ""),
      actorName,
      actionWithActor: realCard
        ? "sent a test alert for this card"
        : "sent a test alert",
      actionWithoutActor: "Test alert",
      includeActor: config.includeActor,
      meta,
      includeMeta: config.includeMeta,
      comment: latestComment?.body.trim().slice(0, 240) ?? null,
      includeComment: config.includeComment,
    })}\n\n${previewNote}`;
    const appUrl = telegramAppUrl();
    const result = await sendTelegramMessage({
      chatId: connection.chatId,
      threadId: connection.messageThreadId,
      text,
      replyMarkup: config.includeLinks
        ? {
            inline_keyboard: [
              [
                {
                  text: "Open board",
                  style: "primary",
                  url: connection.boardId
                    ? `${appUrl}/b/${connection.boardId}`
                    : `${appUrl}/w/${connection.workspaceId}`,
                },
                {
                  text: "Manage alerts",
                  url: `${appUrl}/w/${connection.workspaceId}/settings#telegram`,
                },
              ],
            ],
          }
        : undefined,
    });
    if (!result.ok) {
      throw new Error(result.description ?? "Could not send the test alert.");
    }
    revalidatePath(`/w/${connection.workspaceId}/settings`);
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
  alertConfig: unknown;
  isActive: boolean;
};

export type BoardTelegramSettingsData = {
  workspaceId: string;
  boardId: string;
  canManage: boolean;
  telegramConfigured: boolean;
  connections: BoardTelegramConnection[];
  workspaceConnections: BoardTelegramConnection[];
  boardConnections: BoardTelegramConnection[];
  boardRoutes: Array<{ boardId: string; enabled: boolean }>;
  boards: Array<{
    id: string;
    name: string;
    targets: Array<{
      id: string;
      label: string;
      kind: "list" | "status";
      color: string;
      role: "normal" | "done" | "issue" | "error";
    }>;
  }>;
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
      lists,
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
          alertConfig: true,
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
          alertConfig: true,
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
          alertConfig: true,
          isActive: true,
        },
      }),
      prisma.telegramBoardRoute.findMany({
        where: { workspaceId: board.workspaceId },
        select: { boardId: true, enabled: true },
      }),
      prisma.list.findMany({
        where: { boardId: board.id, archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true, color: true },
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
      boards: telegramAlertBoards([
        {
          id: board.id,
          name: board.name,
          workflow: board.workflow,
          lists,
        },
      ]),
    };
  });
}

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
  getTelegramBotUsername,
  hashTelegramToken,
  sendTelegramMessage,
  telegramApi,
  telegramAppUrl,
  telegramConfigured,
} from "@/lib/telegram";
import {
  normalizeTelegramEvents,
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
      groupUrl: `https://t.me/${botUsername}?startgroup&admin=post_messages+edit_messages+delete_messages+manage_topics`,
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

export async function createTelegramBoardTopicLink(input: {
  workspaceId: string;
  boardId: string;
}): Promise<ActionResult<{ deepLink: string; boardName: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        workspaceId: z.string().min(1),
        boardId: z.string().min(1),
      })
      .parse(input);
    const { user, board, accessLevel } = await requireBoardAccess(
      data.boardId,
      "EDIT",
    );
    if (board.workspaceId !== data.workspaceId) {
      throw new Error("Board does not belong to this workspace.");
    }
    if (board.createdById !== user.id && accessLevel !== "MANAGE") {
      throw new Error("You cannot manage Telegram alerts for this board.");
    }
    if (!telegramConfigured()) {
      throw new Error("Telegram is not configured on this server.");
    }
    const link = await prisma.telegramUserLink.findUnique({
      where: { userId: user.id },
      select: { telegramUserId: true },
    });
    if (!link) {
      throw new Error("Link your Telegram account first.");
    }
    if (!checkRateLimit(`telegram-token:${user.id}`, 10, 10 * 60 * 1000)) {
      throw new Error("Too many Telegram connection attempts. Try again later.");
    }
    await ensureTelegramWebhook();
    const botUsername = await getTelegramBotUsername();
    if (!botUsername) throw new Error("Could not resolve the Telegram bot.");

    const token = createTelegramTokenValue();
    await prisma.telegramToken.create({
      data: {
        tokenHash: hashTelegramToken(token),
        purpose: "connect",
        userId: user.id,
        workspaceId: board.workspaceId,
        boardId: board.id,
        telegramUserId: link.telegramUserId,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    return {
      deepLink: `https://t.me/${botUsername}?start=connect_${token}`,
      boardName: board.name,
    };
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


export async function createTelegramConnectionTopic(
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
        chatType: true,
        chatTitle: true,
        messageThreadId: true,
      },
    });
    if (!connection) throw new Error("Telegram destination not found.");
    if (connection.messageThreadId) {
      throw new Error("This destination already uses a topic.");
    }
    if (connection.chatType === "channel" || connection.chatType === "private") {
      throw new Error("Channels and private chats do not support topics.");
    }

    const user = await assertConnectionAccess(connection);

    const chatInfo = await telegramApi<{ is_forum?: boolean }>("getChat", {
      chat_id: connection.chatId,
    });
    if (!chatInfo.ok) {
      throw new Error(
        chatInfo.description ?? "Could not inspect this Telegram chat.",
      );
    }
    if (!chatInfo.result?.is_forum) {
      throw new Error(
        "This group does not have Topics enabled. Turn on Topics in the group settings, then try again.",
      );
    }

    const topic = await createTelegramForumTopic(connection.chatId, "Orbitask");
    if (!topic.ok || !topic.result?.message_thread_id) {
      throw new Error(
        "Could not create a topic. Make @orbitask_app_bot an admin with Manage topics, then try again.",
      );
    }

    await prisma.telegramConnection.update({
      where: { id: connection.id },
      data: {
        messageThreadId: topic.result.message_thread_id,
        topicName: topic.result.name ?? "Orbitask",
      },
    });
    await notifyWorkspace(connection.workspaceId, user.id);
    revalidateTelegramPaths(connection.workspaceId, connection.boardId);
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

export type BoardTelegramSettingsData = {
  workspaceId: string;
  boardId: string;
  canManage: boolean;
  telegramConfigured: boolean;
  connections: Array<{
    id: string;
    chatTitle: string | null;
    topicName: string | null;
    chatType: string;
    messageThreadId: number | null;
    events: string[];
    isActive: boolean;
  }>;
  workspaceDefaultConnections: number;
  telegramLinked: boolean;
  boardConnections: Array<{
    id: string;
    boardId: string | null;
    chatTitle: string | null;
    topicName: string | null;
    chatType: string;
    messageThreadId: number | null;
    events: string[];
    isActive: boolean;
  }>;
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
          chatTitle: true,
          topicName: true,
          chatType: true,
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
            chatTitle: true,
            topicName: true,
            chatType: true,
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
      boardConnections,
      boardRoutes,
      workspaceDefaultConnections,
      telegramLinked: Boolean(telegramLink),
    };
  });
}

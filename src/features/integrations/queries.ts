import "server-only";

import { prisma } from "@/lib/db";

export async function getWorkspaceTelegramSettings(
  workspaceId: string,
  userId: string,
) {
  const [connections, boardConnections, boardRoutes, templates, boards, link] =
    await Promise.all([
    prisma.telegramConnection.findMany({
      where: { workspaceId, boardId: null },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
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
        workspaceId,
        boardId: { not: null },
        isActive: true,
      },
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
      where: { workspaceId },
      select: { boardId: true, enabled: true },
    }),
    prisma.telegramTemplate.findMany({
      where: { workspaceId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        command: true,
        boardId: true,
        listId: true,
        titlePattern: true,
        descriptionPattern: true,
        defaultPriority: true,
        board: { select: { name: true } },
        list: { select: { title: true } },
      },
    }),
    prisma.board.findMany({
      where: { workspaceId, archivedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        lists: {
          where: { archivedAt: null },
          orderBy: { position: "asc" },
          select: { id: true, title: true },
        },
      },
    }),
    prisma.telegramUserLink.findUnique({
      where: { userId },
      select: {
        telegramUserId: true,
        username: true,
        firstName: true,
      },
    }),
  ]);

  return {
    connections,
    boardConnections,
    boardRoutes,
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      command: template.command,
      boardId: template.boardId,
      listId: template.listId,
      titlePattern: template.titlePattern,
      descriptionPattern: template.descriptionPattern,
      defaultPriority: template.defaultPriority,
      boardName: template.board.name,
      listName: template.list.title,
    })),
    boards,
    link,
  };
}

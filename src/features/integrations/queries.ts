import "server-only";

import { prisma } from "@/lib/db";
import { telegramAlertBoards } from "@/lib/telegram-alert-targets";

export async function getWorkspaceTelegramSettings(workspaceId: string) {
  const [connections, boardConnections, boardRoutes, boards] =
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
          alertConfig: true,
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
          alertConfig: true,
          isActive: true,
        },
      }),
      prisma.telegramBoardRoute.findMany({
        where: { workspaceId },
        select: { boardId: true, enabled: true },
      }),
      prisma.board.findMany({
        where: { workspaceId, archivedAt: null },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          workflow: true,
          lists: {
            where: { archivedAt: null },
            orderBy: { position: "asc" },
            select: { id: true, title: true, color: true },
          },
        },
      }),
    ]);

  return {
    connections,
    boardConnections,
    boardRoutes,
    boards: telegramAlertBoards(boards),
  };
}

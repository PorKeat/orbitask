import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

export const boardInclude = (userId: string) =>
  ({
    workspace: {
      include: {
        members: {
          include: { user: true },
          orderBy: { joinedAt: "asc" as const },
        },
      },
    },
    labels: { orderBy: { name: "asc" as const } },
    stars: { where: { userId } },
    lists: {
      orderBy: { position: "asc" as const },
      include: {
        cards: {
          orderBy: { position: "asc" as const },
          include: {
            labels: { include: { label: true } },
            members: { include: { user: true } },
            watchers: { where: { userId } },
            checklists: {
              orderBy: { position: "asc" as const },
              include: {
                items: { orderBy: { position: "asc" as const } },
              },
            },
            attachments: { orderBy: { createdAt: "desc" as const } },
          },
        },
      },
    },
  }) satisfies Prisma.BoardInclude;

export type BoardData = Prisma.BoardGetPayload<{
  include: ReturnType<typeof boardInclude>;
}>;

export async function recordBoardView(boardId: string, userId: string) {
  await prisma.boardView.upsert({
    where: { userId_boardId: { userId, boardId } },
    create: { userId, boardId },
    update: { viewedAt: new Date() },
  });
}

export async function getBoardData(boardId: string, userId: string) {
  return prisma.board.findUnique({
    where: { id: boardId },
    include: boardInclude(userId),
  });
}

export async function getSidebarWorkspaces(userId: string) {
  return prisma.workspace.findMany({
    where: { members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      color: true,
      boards: {
        orderBy: { updatedAt: "desc" },
        select: { id: true, name: true, coverPreset: true, coverType: true },
      },
    },
  });
}

const myCardsWhere = (userId: string) => ({
  completed: false,
  members: { some: { userId } },
  board: { workspace: { members: { some: { userId } } } },
});

export async function getHomeData(userId: string) {
  const weekFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const [workspaces, recentlyViewed, focusCards, openCards, dueSoon] =
    await Promise.all([
      prisma.workspace.findMany({
        where: { members: { some: { userId } } },
        orderBy: { createdAt: "asc" },
        include: {
          boards: {
            orderBy: { updatedAt: "desc" },
            include: {
              stars: { where: { userId }, select: { boardId: true } },
            },
          },
          members: {
            include: { user: true },
            orderBy: { joinedAt: "asc" },
          },
        },
      }),
      prisma.boardView.findMany({
        where: { userId },
        orderBy: { viewedAt: "desc" },
        take: 4,
        include: {
          board: {
            include: {
              workspace: { select: { id: true, name: true, color: true } },
            },
          },
        },
      }),
      prisma.card.findMany({
        where: myCardsWhere(userId),
        orderBy: [{ dueAt: "asc" }, { updatedAt: "desc" }],
        take: 4,
        include: {
          board: {
            select: {
              id: true,
              name: true,
              workspace: { select: { id: true, name: true, color: true } },
            },
          },
          list: { select: { id: true, title: true } },
        },
      }),
      prisma.card.count({
        where: { completed: false, board: { workspace: { members: { some: { userId } } } } },
      }),
      prisma.card.count({
        where: {
          completed: false,
          board: { workspace: { members: { some: { userId } } } },
          dueAt: { gte: new Date(), lte: weekFromNow },
        },
      }),
    ]);

  return {
    workspaces,
    recentlyViewed,
    focusCards,
    stats: {
      boards: workspaces.reduce((total, workspace) => total + workspace.boards.length, 0),
      openCards,
      dueSoon,
    },
  };
}

export async function getMyWorkCards(userId: string) {
  return prisma.card.findMany({
    where: myCardsWhere(userId),
    orderBy: [{ dueAt: "asc" }, { updatedAt: "desc" }],
    take: 100,
    include: {
      board: {
        select: {
          id: true,
          name: true,
          workspace: { select: { id: true, name: true, color: true } },
        },
      },
      list: { select: { id: true, title: true } },
      labels: { include: { label: true } },
    },
  });
}

export async function getMyWorkCount(userId: string) {
  return prisma.card.count({ where: myCardsWhere(userId) });
}

export async function getWorkspaceDetail(workspaceId: string) {
  return prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      members: {
        include: { user: true },
        orderBy: { joinedAt: "asc" },
      },
      invites: {
        where: { usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        include: { createdBy: { select: { name: true, email: true } } },
      },
      boards: {
        orderBy: { updatedAt: "desc" },
      },
    },
  });
}

export async function getWorkspaceBoards(workspaceId: string, userId: string) {
  return prisma.board.findMany({
    where: { workspaceId },
    orderBy: { updatedAt: "desc" },
    include: {
      stars: { where: { userId }, select: { boardId: true } },
      _count: { select: { lists: true } },
    },
  });
}

export async function getBoardsForUser(userId: string) {
  return prisma.workspace.findMany({
    where: { members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    include: {
      boards: {
        orderBy: { updatedAt: "desc" },
        include: { stars: { where: { userId }, select: { boardId: true } } },
      },
    },
  });
}

export async function getInviteByTokenHash(tokenHash: string) {
  return prisma.workspaceInvite.findUnique({
    where: { tokenHash },
    include: {
      workspace: { select: { id: true, name: true, color: true } },
      createdBy: { select: { name: true } },
    },
  });
}

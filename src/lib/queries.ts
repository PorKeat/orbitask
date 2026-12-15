import "server-only";

import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { addDays, endOfDay, format, startOfDay } from "date-fns";

import {
  accessibleBoardWhere,
  boardVisibilityWhere,
} from "@/lib/board-visibility";
import { prisma } from "@/lib/db";

export const boardInclude = (userId: string) =>
  ({
    sprints: {
      select: {
        id: true,
        name: true,
        goal: true,
        startDate: true,
        endDate: true,
        status: true,
        capacity: true,
        retrospective: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" as const },
    },
    milestones: {
      select: { id: true, name: true, date: true, status: true },
      orderBy: { date: "asc" as const },
    },
    workspace: {
      select: {
        id: true,
        name: true,
        color: true,
        membersCanInvite: true,
        membersCanCreateBoards: true,
        members: {
          select: {
            id: true,
            userId: true,
            role: true,
            user: { select: { id: true, name: true, image: true } },
          },
          orderBy: { joinedAt: "asc" as const },
        },
      },
    },
    labels: {
      select: { id: true, name: true, color: true },
      orderBy: { name: "asc" as const },
    },
    stepTypes: {
      select: {
        id: true,
        name: true,
        description: true,
        icon: true,
        color: true,
        behaviors: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "asc" as const },
    },
    customFields: {
      select: { id: true, name: true, type: true, options: true },
      orderBy: { position: "asc" as const },
    },
    stars: { where: { userId }, select: { boardId: true } },
    lists: {
      where: { archivedAt: null },
      select: {
        id: true,
        title: true,
        color: true,
        position: true,
        wipLimit: true,
        sortMode: true,
        cards: {
          where: { archivedAt: null },
          orderBy: { position: "asc" as const },
          select: {
            id: true,
            listId: true,
            title: true,
            description: true,
            acceptanceCriteria: true,
            position: true,
            dueAt: true,
            completed: true,
            priority: true,
            recurrence: true,
            storyPoints: true,
            sprintId: true,
            milestoneId: true,
            startDate: true,
            completedAt: true,
            workflowNodeId: true,
            parentId: true,
            locationName: true,
            latitude: true,
            longitude: true,
            createdAt: true,
            updatedAt: true,
            labels: {
              select: {
                labelId: true,
                label: { select: { id: true, name: true, color: true } },
              },
            },
            members: {
              select: {
                userId: true,
                user: { select: { id: true, name: true, image: true } },
              },
            },
            watchers: { where: { userId }, select: { userId: true } },
            sprint: { select: { id: true, name: true, status: true } },
            parent: { select: { id: true, title: true } },
            checklists: {
              select: {
                id: true,
                title: true,
                items: {
                  select: { id: true, content: true, done: true },
                  orderBy: { position: "asc" as const },
                },
              },
              orderBy: { position: "asc" as const },
            },
            attachments: {
              select: {
                id: true,
                fileName: true,
                mimeType: true,
                size: true,
                width: true,
                height: true,
                isCover: true,
              },
              orderBy: { createdAt: "desc" as const },
            },
            customFields: { select: { fieldId: true, value: true } },
            _count: { select: { comments: true } },
          },
        },
      },
      orderBy: { position: "asc" as const },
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

export async function getCardDetailData(cardId: string) {
  const [comments, activity, dependencies] = await Promise.all([
    prisma.comment.findMany({
      where: { cardId },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: {
        author: { select: { id: true, name: true, image: true } },
        mentions: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.auditEvent.findMany({
      where: { cardId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        actor: { select: { id: true, name: true, image: true } },
      },
    }),
    prisma.card.findUnique({
      where: { id: cardId },
      select: {
        blockers: {
          select: {
            id: true,
            blocker: { select: { id: true, title: true } },
          },
        },
        blocking: {
          select: {
            id: true,
            blocked: { select: { id: true, title: true } },
          },
        },
      },
    }),
  ]);

  return { comments, activity, dependencies };
}

export async function getBoardData(boardId: string, userId: string) {
  return prisma.board.findUnique({
    where: { id: boardId },
    include: boardInclude(userId),
  });
}

export async function getPublicBoardData(boardId: string) {
  return prisma.board.findFirst({
    where: { id: boardId, visibility: "PUBLIC", archivedAt: null },
    select: {
      id: true,
      name: true,
      coverType: true,
      coverPreset: true,
      coverImagePath: true,
      updatedAt: true,
      workspace: { select: { name: true } },
      lists: {
        where: { archivedAt: null },
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          cards: {
            where: { archivedAt: null },
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              dueAt: true,
              priority: true,
              labels: {
                select: {
                  label: { select: { name: true, color: true } },
                },
              },
              members: {
                select: {
                  user: { select: { name: true, image: true } },
                },
              },
            },
          },
        },
      },
    },
  });
}

export async function getUserWorkspaces(userId: string) {
  return prisma.workspace.findMany({
    where: { members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, color: true, logoImagePath: true },
  });
}

export async function getArchivedLists(boardId: string) {
  return prisma.list.findMany({
    where: { boardId, archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    select: {
      id: true,
      title: true,
      color: true,
      archivedAt: true,
      _count: { select: { cards: true } },
    },
  });
}

export async function getArchivedCards(boardId: string) {
  return prisma.card.findMany({
    where: { boardId, archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    select: {
      id: true,
      title: true,
      archivedAt: true,
      list: { select: { title: true, archivedAt: true } },
    },
  });
}

export async function getBoardExportData(boardId: string) {
  return prisma.board.findUnique({
    where: { id: boardId },
    select: {
      id: true,
      name: true,
      methodology: true,
      workflow: true,
      visibility: true,
      coverType: true,
      coverPreset: true,
      useCoverBackground: true,
      definitionOfDone: true,
      defaultView: true,
      showCompletedByDefault: true,
      archivedAt: true,
      createdAt: true,
      updatedAt: true,
      workspace: { select: { id: true, name: true } },
      createdBy: { select: { name: true, email: true } },
      labels: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, color: true },
      },
      stepTypes: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          icon: true,
          color: true,
          behaviors: true,
        },
      },
      customFields: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          name: true,
          type: true,
          options: true,
          position: true,
        },
      },
      sprints: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          goal: true,
          startDate: true,
          endDate: true,
          status: true,
          capacity: true,
          retrospective: true,
        },
      },
      milestones: {
        orderBy: { date: "asc" },
        select: { id: true, name: true, date: true, status: true },
      },
      lists: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          position: true,
          wipLimit: true,
          color: true,
          sortMode: true,
          archivedAt: true,
        },
      },
      cards: {
        orderBy: [{ listId: "asc" }, { position: "asc" }],
        select: {
          id: true,
          listId: true,
          title: true,
          description: true,
          acceptanceCriteria: true,
          position: true,
          dueAt: true,
          startDate: true,
          completed: true,
          completedAt: true,
          workflowNodeId: true,
          archivedAt: true,
          priority: true,
          recurrence: true,
          storyPoints: true,
          sprintId: true,
          milestoneId: true,
          parentId: true,
          locationName: true,
          latitude: true,
          longitude: true,
          createdAt: true,
          updatedAt: true,
          labels: {
            select: { label: { select: { id: true, name: true, color: true } } },
          },
          members: {
            select: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          checklists: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              position: true,
              items: {
                orderBy: { position: "asc" },
                select: {
                  id: true,
                  content: true,
                  done: true,
                  position: true,
                },
              },
            },
          },
          attachments: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              fileName: true,
              mimeType: true,
              size: true,
              width: true,
              height: true,
              isCover: true,
              createdAt: true,
            },
          },
          customFields: {
            select: { fieldId: true, value: true },
          },
          comments: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              body: true,
              createdAt: true,
              author: { select: { name: true, email: true } },
              mentions: {
                select: { user: { select: { name: true, email: true } } },
              },
            },
          },
          blockers: {
            select: { blocker: { select: { id: true, title: true } } },
          },
          blocking: {
            select: { blocked: { select: { id: true, title: true } } },
          },
        },
      },
    },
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
      logoImagePath: true,
      boards: {
        where: { archivedAt: null, ...boardVisibilityWhere(userId) },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          coverPreset: true,
          coverType: true,
          visibility: true,
        },
      },
    },
  });
}

const myCardsWhere = (userId: string) => ({
  completed: false,
  archivedAt: null,
  members: { some: { userId } },
  list: { archivedAt: null },
  board: {
    archivedAt: null,
    workspace: { members: { some: { userId } } },
    ...boardVisibilityWhere(userId),
  },
});

export async function getRecentBoards(userId: string, limit = 3) {
  return prisma.boardView.findMany({
    where: {
      userId,
      board: {
        archivedAt: null,
        ...accessibleBoardWhere(userId),
      },
    },
    orderBy: { viewedAt: "desc" },
    take: limit,
    select: {
      board: {
        select: {
          id: true,
          name: true,
          workspace: { select: { name: true } },
        },
      },
    },
  });
}

export async function getHomeData(userId: string) {
  const now = new Date();
  const startToday = startOfDay(now);
  const endWeek = endOfDay(addDays(startToday, 6));

  const [
    workspaces,
    recentlyViewed,
    focusCards,
    assignedCount,
    overdue,
    dueWeekCards,
    openCards,
  ] = await Promise.all([
    prisma.workspace.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: "asc" },
      include: {
        boards: {
          where: { archivedAt: null, ...boardVisibilityWhere(userId) },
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
      where: {
        userId,
        board: { archivedAt: null, ...accessibleBoardWhere(userId) },
      },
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
      take: 5,
      include: {
        board: {
          select: {
            id: true,
            name: true,
            workflow: true,
            stepTypes: {
              select: {
                id: true,
                name: true,
                description: true,
                icon: true,
                color: true,
                behaviors: true,
              },
            },
            lists: {
              where: { archivedAt: null },
              select: { id: true, title: true, color: true },
            },
            workspace: { select: { id: true, name: true, color: true } },
          },
        },
        list: { select: { id: true, title: true } },
        labels: { include: { label: true } },
      },
    }),
    prisma.card.count({ where: myCardsWhere(userId) }),
    prisma.card.count({
      where: {
        ...myCardsWhere(userId),
        dueAt: { lt: startToday },
      },
    }),
    prisma.card.findMany({
      where: {
        ...myCardsWhere(userId),
        dueAt: { gte: startToday, lte: endWeek },
      },
      select: { dueAt: true },
    }),
    prisma.card.count({
      where: {
        completed: false,
        archivedAt: null,
        board: {
          archivedAt: null,
          workspace: { members: { some: { userId } } },
          ...boardVisibilityWhere(userId),
        },
      },
    }),
  ]);

  const week = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(startToday, index);
    const next = addDays(startToday, index + 1);
    return {
      date: day.toISOString(),
      label: index === 0 ? "Today" : format(day, "EEE"),
      count: dueWeekCards.filter(
        (card) => card.dueAt && card.dueAt >= day && card.dueAt < next,
      ).length,
    };
  });

  return {
    workspaces,
    recentlyViewed,
    focusCards,
    week,
    stats: {
      assigned: assignedCount,
      dueThisWeek: dueWeekCards.length,
      overdue,
      openCards,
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
          workflow: true,
          stepTypes: {
            select: {
              id: true,
              name: true,
              description: true,
              icon: true,
              color: true,
              behaviors: true,
            },
          },
          lists: {
            where: { archivedAt: null },
            select: { id: true, title: true, color: true },
          },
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

export const getWorkspaceDetail = cache(async (
  workspaceId: string,
  userId: string,
) => {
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
        where: { archivedAt: null, ...boardVisibilityWhere(userId) },
        orderBy: { updatedAt: "desc" },
      },
    },
  });
});

export async function getWorkspaceBoards(workspaceId: string, userId: string) {
  return prisma.board.findMany({
    where: {
      workspaceId,
      archivedAt: null,
      ...boardVisibilityWhere(userId),
    },
    orderBy: { updatedAt: "desc" },
    include: {
      stars: { where: { userId }, select: { boardId: true } },
      _count: { select: { lists: true } },
    },
  });
}

export async function getArchivedBoards(workspaceId: string, userId: string) {
  return prisma.board.findMany({
    where: {
      workspaceId,
      archivedAt: { not: null },
      ...boardVisibilityWhere(userId),
    },
    orderBy: { archivedAt: "desc" },
    include: {
      stars: { where: { userId }, select: { boardId: true } },
      _count: { select: { lists: true, cards: true } },
    },
  });
}

export async function getBoardsForUser(userId: string) {
  return prisma.workspace.findMany({
    where: { members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    include: {
      members: {
        where: { userId },
        select: { role: true },
      },
      boards: {
        where: { archivedAt: null, ...boardVisibilityWhere(userId) },
        orderBy: { updatedAt: "desc" },
        include: { stars: { where: { userId }, select: { boardId: true } } },
      },
    },
  });
}

export async function getFavoriteBoards(userId: string) {
  return prisma.board.findMany({
    where: {
      archivedAt: null,
      stars: { some: { userId } },
      ...accessibleBoardWhere(userId),
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      coverType: true,
      coverPreset: true,
      coverImagePath: true,
      visibility: true,
      workspace: { select: { id: true, name: true, color: true } },
    },
  });
}

export async function getInviteByTokenHash(tokenHash: string) {
  return prisma.workspaceInvite.findUnique({
    where: { tokenHash },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          color: true,
          logoImagePath: true,
        },
      },
      createdBy: { select: { name: true } },
    },
  });
}

export async function getWorkspaceAuditEvents(
  workspaceId: string,
  userId: string,
) {
  return prisma.auditEvent.findMany({
    where: {
      workspaceId,
      OR: [
        { boardId: null },
        { board: { ...boardVisibilityWhere(userId) } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      actor: { select: { id: true, name: true, image: true } },
      board: { select: { id: true, name: true } },
    },
  });
}

export async function getNotifications(userId: string, take = 20) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
        OR: [
          { boardId: null },
          {
            board: {
              archivedAt: null,
              workspace: { members: { some: { userId } } },
              ...boardVisibilityWhere(userId),
            },
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        url: true,
        readAt: true,
        createdAt: true,
        actor: { select: { name: true, image: true } },
      },
    }),
    prisma.notification.count({
      where: {
        userId,
        readAt: null,
        OR: [
          { boardId: null },
          {
            board: {
              archivedAt: null,
              workspace: { members: { some: { userId } } },
              ...boardVisibilityWhere(userId),
            },
          },
        ],
      },
    }),
  ]);
  return { items, unreadCount };
}

export async function getRecentMentions(userId: string) {
  return prisma.commentMention.findMany({
    where: {
      userId,
      comment: {
        card: {
          board: {
            archivedAt: null,
            workspace: { members: { some: { userId } } },
            ...boardVisibilityWhere(userId),
          },
          archivedAt: null,
          list: { archivedAt: null },
        },
      },
    },
    orderBy: { comment: { createdAt: "desc" } },
    take: 5,
    include: {
      comment: {
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: { name: true, image: true } },
          card: {
            select: {
              id: true,
              title: true,
              board: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });
}

export async function getBoardActivity(boardId: string, limit = 12) {
  return prisma.auditEvent.findMany({
    where: { boardId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      actor: { select: { id: true, name: true, image: true } },
    },
  });
}

import "server-only";

import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { recordAudit } from "@/lib/audit";
import { getBoardAccess } from "@/lib/auth";
import { hasBoardAccess } from "@/lib/board-roles";
import { prisma } from "@/lib/db";
import { methodologyProfile } from "@/lib/methodology";
import { notifyBoard } from "@/lib/realtime";
import { telegramAppUrl, verifyTelegramInitData } from "@/lib/telegram";

export const telegramMiniAppCardSchema = z.object({
  listId: z.string().min(1),
  title: z.string().trim().min(1, "Title is required").max(250),
  description: z.string().trim().max(5_000).optional().default(""),
  priority: z.enum(["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  dueAt: z.string().datetime().nullable().optional(),
  assigneeId: z.string().min(1).nullable().optional(),
});

export type TelegramMiniAppCardInput = z.infer<
  typeof telegramMiniAppCardSchema
>;

export async function resolveMiniAppUser(initData: string) {
  const verified = verifyTelegramInitData(initData);
  if (!verified.ok) {
    return { ok: false as const, status: 401, error: verified.error };
  }

  const link = await prisma.telegramUserLink.findUnique({
    where: { telegramUserId: verified.user.id },
    select: {
      telegramUserId: true,
      username: true,
      userId: true,
      user: { select: { id: true, name: true } },
    },
  });

  if (!link) {
    return {
      ok: false as const,
      status: 409,
      error: "Link your Telegram account to Orbitask first.",
      telegramUser: verified.user,
    };
  }

  return { ok: true as const, user: link.user, link, telegramUser: verified.user };
}

export async function getMiniAppBootstrap(userId: string) {
  const candidates = await prisma.board.findMany({
    where: {
      archivedAt: null,
      OR: [
        { workspace: { members: { some: { userId } } } },
        { members: { some: { userId, role: "EDITOR" } } },
      ],
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      workspaceId: true,
      lists: {
        where: { archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true },
      },
      workspace: {
        select: {
          name: true,
          members: {
            select: {
              userId: true,
              user: { select: { id: true, name: true } },
            },
            orderBy: { joinedAt: "asc" },
          },
        },
      },
    },
  });

  const accessChecks = await Promise.all(
    candidates.map(async (board) => ({
      board,
      access: await getBoardAccess(userId, board.id),
    })),
  );

  const boards = accessChecks
    .filter(
      ({ board, access }) =>
        board.lists.length > 0 &&
        access &&
        hasBoardAccess(access.accessLevel, "EDIT"),
    )
    .map(({ board }) => ({
      id: board.id,
      name: board.name,
      workspaceId: board.workspaceId,
      workspaceName: board.workspace.name,
      lists: board.lists,
      members: board.workspace.members
        .map((member) => ({
          id: member.user.id,
          name: member.user.name ?? "Teammate",
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));

  const boardIds = boards.map((board) => board.id);
  const templates =
    boardIds.length > 0
      ? await prisma.telegramTemplate.findMany({
          where: { boardId: { in: boardIds } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            boardId: true,
            listId: true,
            titlePattern: true,
            descriptionPattern: true,
            defaultPriority: true,
          },
        })
      : [];

  return {
    user: { id: userId },
    boards,
    templates,
  };
}

export async function createTelegramMiniAppCard(
  user: { id: string },
  input: TelegramMiniAppCardInput,
) {
  const data = telegramMiniAppCardSchema.parse(input);

  const list = await prisma.list.findFirst({
    where: { id: data.listId, archivedAt: null },
    select: {
      id: true,
      title: true,
      boardId: true,
      wipLimit: true,
      board: {
        select: {
          name: true,
          workspaceId: true,
          methodology: true,
        },
      },
    },
  });
  if (!list) throw new Error("List not found.");

  const access = await getBoardAccess(user.id, list.boardId);
  if (!access || !hasBoardAccess(access.accessLevel, "EDIT")) {
    throw new Error("You do not have edit access to this board.");
  }

  if (list.wipLimit && list.wipLimit > 0) {
    const count = await prisma.card.count({
      where: { listId: list.id, archivedAt: null },
    });
    if (count >= list.wipLimit) {
      throw new Error(
        `${list.title} is at its WIP limit (${list.wipLimit}). Move a card out before adding another.`,
      );
    }
  }

  const lists = await prisma.list.findMany({
    where: { boardId: list.boardId, archivedAt: null },
    orderBy: { position: "asc" },
    select: { id: true },
  });
  const profile = methodologyProfile(list.board.methodology);
  const listIndex = lists.findIndex((entry) => entry.id === list.id);
  if (listIndex >= profile.activeListIndex) {
    if (profile.features.acceptanceCriteria) {
      throw new Error(
        "Add the story to Backlog or Ready, then add acceptance criteria before moving it into active work.",
      );
    }
    if (profile.features.milestoneLink) {
      throw new Error(
        "Add the task to Backlog or Ready, then link a milestone before moving it into active work.",
      );
    }
  }

  const assigneeId: string | null = data.assigneeId ?? null;
  if (assigneeId) {
    const membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: list.board.workspaceId,
          userId: assigneeId,
        },
      },
      select: { userId: true },
    });
    if (!membership) {
      throw new Error("Assignee must be a workspace member.");
    }
  }

  const dueAt = data.dueAt ? new Date(data.dueAt) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) {
    throw new Error("That due date is invalid.");
  }

  const last = await prisma.card.findFirst({
    where: { listId: list.id },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  const position = generateKeyBetween(last?.position ?? null, null);
  const card = await prisma.card.create({
    data: {
      boardId: list.boardId,
      listId: list.id,
      title: data.title,
      description: data.description ?? "",
      priority: data.priority ?? "NONE",
      dueAt,
      position,
      createdById: user.id,
      ...(assigneeId
        ? { members: { create: { userId: assigneeId } } }
        : {}),
    },
    select: { id: true, boardId: true },
  });

  await recordAudit({
    workspaceId: list.board.workspaceId,
    boardId: list.boardId,
    cardId: card.id,
    actorId: user.id,
    action: "card.created",
    entityType: "card",
    entityId: card.id,
    summary: `Created card “${data.title}” via Telegram`,
  });
  await notifyBoard(list.boardId, user.id);

  return {
    cardId: card.id,
    boardId: card.boardId,
    url: `${telegramAppUrl()}/b/${card.boardId}?card=${card.id}`,
    title: data.title,
    listName: list.title,
    priority: data.priority ?? "NONE",
  };
}

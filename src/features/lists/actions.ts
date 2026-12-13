"use server";

import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import { recordAudit } from "@/lib/audit";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard } from "@/lib/realtime";

const titleSchema = z
  .string()
  .trim()
  .min(1, "List title is required")
  .max(80, "List title is too long");

const createListSchema = z.object({
  boardId: z.string().min(1),
  title: titleSchema,
});

const listSchema = z.object({
  listId: z.string().min(1),
});

const renameListSchema = z.object({
  listId: z.string().min(1),
  title: titleSchema,
});

const moveListSchema = z.object({
  listId: z.string().min(1),
  position: z.string().min(1).max(200),
});

export async function createList(input: {
  boardId: string;
  title: string;
}): Promise<ActionResult<{ listId: string }>> {
  return safeAction(async () => {
    const data = createListSchema.parse(input);
    const { user } = await requireBoardAccess(data.boardId);
    const last = await prisma.list.findFirst({
      where: { boardId: data.boardId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const position = generateKeyBetween(last?.position ?? null, null);
    const list = await prisma.list.create({
      data: {
        boardId: data.boardId,
        title: data.title,
        position,
      },
    });
    await notifyBoard(data.boardId, user.id);
    return { listId: list.id };
  });
}

export async function renameList(input: {
  listId: string;
  title: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = renameListSchema.parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.update({
      where: { id: data.listId },
      data: { title: data.title },
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function deleteList(listId: string): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = listSchema.parse({ listId });
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.delete({ where: { id: data.listId } });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function moveList(input: {
  listId: string;
  position: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = moveListSchema.parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.update({
      where: { id: data.listId },
      data: { position: data.position },
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function updateListWipLimit(input: {
  listId: string;
  wipLimit: number | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        listId: z.string().min(1),
        wipLimit: z.number().int().min(0).max(999).nullable(),
      })
      .parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId, "ADMIN");
    await prisma.list.update({
      where: { id: data.listId },
      data: { wipLimit: data.wipLimit },
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}


const listColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid color")
  .nullable();

const listSortSchema = z.enum(["MANUAL", "DUE", "PRIORITY", "CREATED"]);

export async function updateListColor(input: {
  listId: string;
  color: string | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        listId: z.string().min(1),
        color: listColorSchema,
      })
      .parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.update({
      where: { id: data.listId },
      data: { color: data.color },
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function updateListSortMode(input: {
  listId: string;
  sortMode: "MANUAL" | "DUE" | "PRIORITY" | "CREATED";
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        listId: z.string().min(1),
        sortMode: listSortSchema,
      })
      .parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.update({
      where: { id: data.listId },
      data: { sortMode: data.sortMode },
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function archiveList(
  listId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(listId);
    const list = await prisma.list.findUnique({
      where: { id: data },
      select: { boardId: true, title: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.update({
      where: { id: data },
      data: { archivedAt: new Date() },
    });
    await recordAudit({
      workspaceId: (await prisma.board.findUnique({
        where: { id: list.boardId },
        select: { workspaceId: true },
      }))!.workspaceId,
      boardId: list.boardId,
      actorId: user.id,
      action: "list.archived",
      entityType: "list",
      entityId: data,
      summary: `Archived list “${list.title}”`,
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function restoreList(
  listId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(listId);
    const list = await prisma.list.findUnique({
      where: { id: data },
      select: { boardId: true, title: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    await prisma.list.update({
      where: { id: data },
      data: { archivedAt: null },
    });
    await recordAudit({
      workspaceId: (await prisma.board.findUnique({
        where: { id: list.boardId },
        select: { workspaceId: true },
      }))!.workspaceId,
      boardId: list.boardId,
      actorId: user.id,
      action: "list.restored",
      entityType: "list",
      entityId: data,
      summary: `Restored list “${list.title}”`,
    });
    await notifyBoard(list.boardId, user.id);
    return undefined;
  });
}

export async function duplicateList(
  listId: string,
): Promise<ActionResult<{ listId: string }>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(listId);
    const list = await prisma.list.findUnique({
      where: { id: data },
      include: {
        cards: {
          orderBy: { position: "asc" },
          include: {
            labels: true,
            members: true,
            checklists: { include: { items: true } },
          },
        },
      },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);

    const next = await prisma.list.findFirst({
      where: { boardId: list.boardId, position: { gt: list.position } },
      orderBy: { position: "asc" },
      select: { position: true },
    });
    const position = generateKeyBetween(list.position, next?.position ?? null);

    const copy = await prisma.$transaction(async (tx) => {
      const created = await tx.list.create({
        data: {
          boardId: list.boardId,
          title: `${list.title} (copy)`,
          color: list.color,
          position,
          wipLimit: list.wipLimit,
          sortMode: list.sortMode,
        },
      });

      let previousCardPosition: string | null = null;
      for (const card of list.cards) {
        previousCardPosition = generateKeyBetween(
          previousCardPosition,
          null,
        );
        await tx.card.create({
          data: {
            boardId: list.boardId,
            listId: created.id,
            title: card.title,
            description: card.description,
            acceptanceCriteria: card.acceptanceCriteria,
            position: previousCardPosition,
            dueAt: card.dueAt,
            startDate: card.startDate,
            completed: card.completed,
            completedAt: card.completedAt,
            priority: card.priority,
            recurrence: card.recurrence,
            storyPoints: card.storyPoints,
            sprintId: card.sprintId,
            milestoneId: card.milestoneId,
            locationName: card.locationName,
            latitude: card.latitude,
            longitude: card.longitude,
            createdById: user.id,
            labels: {
              create: card.labels.map((label) => ({
                labelId: label.labelId,
              })),
            },
            members: {
              create: card.members.map((member) => ({
                userId: member.userId,
              })),
            },
            checklists: {
              create: card.checklists.map((checklist) => ({
                title: checklist.title,
                position: checklist.position,
                items: {
                  create: checklist.items.map((item) => ({
                    content: item.content,
                    done: item.done,
                    position: item.position,
                  })),
                },
              })),
            },
          },
        });
      }

      return created;
    });

    await recordAudit({
      workspaceId: (await prisma.board.findUnique({
        where: { id: list.boardId },
        select: { workspaceId: true },
      }))!.workspaceId,
      boardId: list.boardId,
      actorId: user.id,
      action: "list.duplicated",
      entityType: "list",
      entityId: copy.id,
      summary: `Duplicated list “${list.title}”`,
    });
    await notifyBoard(list.boardId, user.id);
    return { listId: copy.id };
  });
}

export async function clearCompletedCards(
  listId: string,
): Promise<ActionResult<{ count: number }>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(listId);
    const list = await prisma.list.findUnique({
      where: { id: data },
      select: { boardId: true, title: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);
    const result = await prisma.card.deleteMany({
      where: { listId: data, completed: true },
    });
    if (result.count > 0) {
      await recordAudit({
        workspaceId: (await prisma.board.findUnique({
          where: { id: list.boardId },
          select: { workspaceId: true },
        }))!.workspaceId,
        boardId: list.boardId,
        actorId: user.id,
        action: "list.completed_cleared",
        entityType: "list",
        entityId: data,
        summary: `Cleared ${result.count} completed ${result.count === 1 ? "card" : "cards"} from “${list.title}”`,
      });
    }
    await notifyBoard(list.boardId, user.id);
    return { count: result.count };
  });
}

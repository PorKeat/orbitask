"use server";

import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard } from "@/lib/realtime";

const cardTitle = z
  .string()
  .trim()
  .min(1, "Card title is required")
  .max(250, "Card title is too long");

async function loadCard(cardId: string) {
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: {
      id: true,
      boardId: true,
      listId: true,
      position: true,
      title: true,
      description: true,
      dueAt: true,
      completed: true,
    },
  });
  if (!card) throw new Error("Card not found.");
  return card;
}

const createCardSchema = z.object({
  listId: z.string().min(1),
  title: cardTitle,
});

const updateCardSchema = z.object({
  cardId: z.string().min(1),
  title: cardTitle.optional(),
  description: z.string().max(10_000, "Description is too long").optional(),
  dueAt: z.string().nullable().optional(),
  completed: z.boolean().optional(),
});

const moveCardSchema = z.object({
  cardId: z.string().min(1),
  listId: z.string().min(1),
  position: z.string().min(1).max(200),
});

export async function createCard(input: {
  listId: string;
  title: string;
}): Promise<ActionResult<{ cardId: string }>> {
  return safeAction(async () => {
    const data = createCardSchema.parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { id: true, boardId: true },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);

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
        position,
        createdById: user.id,
      },
    });
    await notifyBoard(list.boardId, user.id);
    return { cardId: card.id };
  });
}

export async function updateCard(input: {
  cardId: string;
  title?: string;
  description?: string;
  dueAt?: string | null;
  completed?: boolean;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = updateCardSchema.parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);

    const dueAt =
      data.dueAt === undefined
        ? undefined
        : data.dueAt === null
          ? null
          : new Date(data.dueAt);

    if (dueAt instanceof Date && Number.isNaN(dueAt.getTime())) {
      throw new Error("Invalid due date.");
    }

    await prisma.card.update({
      where: { id: card.id },
      data: {
        ...(data.title ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(dueAt !== undefined ? { dueAt } : {}),
        ...(data.completed !== undefined ? { completed: data.completed } : {}),
      },
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function moveCard(input: {
  cardId: string;
  listId: string;
  position: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = moveCardSchema.parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);

    const targetList = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { id: true, boardId: true },
    });
    if (!targetList || targetList.boardId !== card.boardId) {
      throw new Error("Cannot move a card to another board.");
    }

    await prisma.card.update({
      where: { id: card.id },
      data: { listId: targetList.id, position: data.position },
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function deleteCard(cardId: string): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const card = await loadCard(cardId);
    const { user } = await requireBoardAccess(card.boardId);
    await prisma.card.delete({ where: { id: cardId } });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function duplicateCard(
  cardId: string,
): Promise<ActionResult<{ cardId: string }>> {
  return safeAction(async () => {
    const card = await loadCard(cardId);
    const { user } = await requireBoardAccess(card.boardId);

    const [labels, members, checklists, next] = await Promise.all([
      prisma.cardLabel.findMany({ where: { cardId: card.id } }),
      prisma.cardMember.findMany({ where: { cardId: card.id } }),
      prisma.checklist.findMany({
        where: { cardId: card.id },
        include: { items: true },
      }),
      prisma.card.findFirst({
        where: { listId: card.listId, position: { gt: card.position } },
        orderBy: { position: "asc" },
        select: { position: true },
      }),
    ]);

    const position = generateKeyBetween(card.position, next?.position ?? null);
    const copy = await prisma.card.create({
      data: {
        boardId: card.boardId,
        listId: card.listId,
        title: `${card.title} (copy)`,
        description: card.description,
        position,
        createdById: user.id,
        labels: {
          create: labels.map((label) => ({ labelId: label.labelId })),
        },
        members: {
          create: members.map((member) => ({ userId: member.userId })),
        },
        checklists: {
          create: checklists.map((checklist) => ({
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

    await notifyBoard(card.boardId, user.id);
    return { cardId: copy.id };
  });
}

export async function toggleCardLabel(input: {
  cardId: string;
  labelId: string;
}): Promise<ActionResult<{ attached: boolean }>> {
  return safeAction(async () => {
    const data = z
      .object({ cardId: z.string().min(1), labelId: z.string().min(1) })
      .parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);

    const label = await prisma.label.findUnique({
      where: { id: data.labelId },
      select: { boardId: true },
    });
    if (!label || label.boardId !== card.boardId) {
      throw new Error("Label does not belong to this board.");
    }

    const existing = await prisma.cardLabel.findUnique({
      where: { cardId_labelId: { cardId: card.id, labelId: data.labelId } },
    });
    if (existing) {
      await prisma.cardLabel.delete({
        where: { cardId_labelId: { cardId: card.id, labelId: data.labelId } },
      });
      await notifyBoard(card.boardId, user.id);
      return { attached: false };
    }

    await prisma.cardLabel.create({
      data: { cardId: card.id, labelId: data.labelId },
    });
    await notifyBoard(card.boardId, user.id);
    return { attached: true };
  });
}

export async function toggleCardMember(input: {
  cardId: string;
  userId: string;
}): Promise<ActionResult<{ attached: boolean }>> {
  return safeAction(async () => {
    const data = z
      .object({ cardId: z.string().min(1), userId: z.string().min(1) })
      .parse(input);
    const card = await loadCard(data.cardId);
    const { user, board } = await requireBoardAccess(card.boardId);

    const targetMembership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: board.workspaceId, userId: data.userId },
      },
    });
    if (!targetMembership) {
      throw new Error("Only workspace members can be assigned to cards.");
    }

    const existing = await prisma.cardMember.findUnique({
      where: { cardId_userId: { cardId: card.id, userId: data.userId } },
    });
    if (existing) {
      await prisma.cardMember.delete({
        where: { cardId_userId: { cardId: card.id, userId: data.userId } },
      });
      await notifyBoard(card.boardId, user.id);
      return { attached: false };
    }

    await prisma.cardMember.create({
      data: { cardId: card.id, userId: data.userId },
    });
    await notifyBoard(card.boardId, user.id);
    return { attached: true };
  });
}

export async function toggleCardWatch(
  cardId: string,
): Promise<ActionResult<{ watching: boolean }>> {
  return safeAction(async () => {
    const card = await loadCard(cardId);
    const { user } = await requireBoardAccess(card.boardId);
    const existing = await prisma.cardWatcher.findUnique({
      where: { cardId_userId: { cardId: card.id, userId: user.id } },
    });
    if (existing) {
      await prisma.cardWatcher.delete({
        where: { cardId_userId: { cardId: card.id, userId: user.id } },
      });
      return { watching: false };
    }
    await prisma.cardWatcher.create({
      data: { cardId: card.id, userId: user.id },
    });
    return { watching: true };
  });
}

export async function setCardCover(input: {
  cardId: string;
  attachmentId: string | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        cardId: z.string().min(1),
        attachmentId: z.string().min(1).nullable(),
      })
      .parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);

    if (data.attachmentId) {
      const attachment = await prisma.attachment.findUnique({
        where: { id: data.attachmentId },
        select: { cardId: true },
      });
      if (!attachment || attachment.cardId !== card.id) {
        throw new Error("Attachment not found on this card.");
      }
    }

    await prisma.$transaction([
      prisma.attachment.updateMany({
        where: { cardId: card.id, isCover: true },
        data: { isCover: false },
      }),
      ...(data.attachmentId
        ? [
            prisma.attachment.update({
              where: { id: data.attachmentId },
              data: { isCover: true },
            }),
          ]
        : []),
    ]);
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

// ─────────────────────────── Checklists ───────────────────────────

async function loadChecklist(checklistId: string) {
  const checklist = await prisma.checklist.findUnique({
    where: { id: checklistId },
    include: { card: { select: { id: true, boardId: true } } },
  });
  if (!checklist) throw new Error("Checklist not found.");
  return checklist;
}

export async function createChecklist(input: {
  cardId: string;
  title: string;
}): Promise<ActionResult<{ checklistId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        cardId: z.string().min(1),
        title: z.string().trim().min(1, "Checklist title is required").max(120),
      })
      .parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);
    const last = await prisma.checklist.findFirst({
      where: { cardId: card.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const checklist = await prisma.checklist.create({
      data: {
        cardId: card.id,
        title: data.title,
        position: generateKeyBetween(last?.position ?? null, null),
      },
    });
    await notifyBoard(card.boardId, user.id);
    return { checklistId: checklist.id };
  });
}

export async function deleteChecklist(
  checklistId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const checklist = await loadChecklist(checklistId);
    const { user } = await requireBoardAccess(checklist.card.boardId);
    await prisma.checklist.delete({ where: { id: checklistId } });
    await notifyBoard(checklist.card.boardId, user.id);
    return undefined;
  });
}

export async function addChecklistItem(input: {
  checklistId: string;
  content: string;
}): Promise<ActionResult<{ itemId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        checklistId: z.string().min(1),
        content: z.string().trim().min(1, "Item text is required").max(300),
      })
      .parse(input);
    const checklist = await loadChecklist(data.checklistId);
    const { user } = await requireBoardAccess(checklist.card.boardId);
    const last = await prisma.checklistItem.findFirst({
      where: { checklistId: checklist.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const item = await prisma.checklistItem.create({
      data: {
        checklistId: checklist.id,
        content: data.content,
        position: generateKeyBetween(last?.position ?? null, null),
      },
    });
    await notifyBoard(checklist.card.boardId, user.id);
    return { itemId: item.id };
  });
}

export async function toggleChecklistItem(input: {
  itemId: string;
  done: boolean;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({ itemId: z.string().min(1), done: z.boolean() })
      .parse(input);
    const item = await prisma.checklistItem.findUnique({
      where: { id: data.itemId },
      include: { checklist: { include: { card: { select: { boardId: true } } } } },
    });
    if (!item) throw new Error("Checklist item not found.");
    const { user } = await requireBoardAccess(item.checklist.card.boardId);
    await prisma.checklistItem.update({
      where: { id: item.id },
      data: { done: data.done },
    });
    await notifyBoard(item.checklist.card.boardId, user.id);
    return undefined;
  });
}

export async function deleteChecklistItem(
  itemId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const item = await prisma.checklistItem.findUnique({
      where: { id: itemId },
      include: { checklist: { include: { card: { select: { boardId: true } } } } },
    });
    if (!item) throw new Error("Checklist item not found.");
    const { user } = await requireBoardAccess(item.checklist.card.boardId);
    await prisma.checklistItem.delete({ where: { id: item.id } });
    await notifyBoard(item.checklist.card.boardId, user.id);
    return undefined;
  });
}

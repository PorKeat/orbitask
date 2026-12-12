"use server";

import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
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

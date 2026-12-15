"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard } from "@/lib/realtime";
import { ensureDefaultLabelsForBoard } from "@/lib/workflow-labels";

const colorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid label color");
const nameSchema = z
  .string()
  .trim()
  .min(1, "Label name is required")
  .max(40, "Label name is too long");

export async function createLabel(input: {
  boardId: string;
  name: string;
  color: string;
}): Promise<ActionResult<{ labelId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({ boardId: z.string().min(1), name: nameSchema, color: colorSchema })
      .parse(input);
    const { user } = await requireBoardAccess(data.boardId);
    const label = await prisma.label.create({ data });
    await notifyBoard(data.boardId, user.id);
    return { labelId: label.id };
  });
}

export async function ensureDefaultBoardLabels(boardId: string): Promise<
  ActionResult<{
    labels: Array<{ id: string; name: string; color: string }>;
  }>
> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(boardId);
    const { user, board } = await requireBoardAccess(id);
    const labels = await prisma.$transaction(async (tx) => {
      await ensureDefaultLabelsForBoard(tx, board.id);
      return tx.label.findMany({
        where: { boardId: board.id },
        orderBy: { name: "asc" },
        select: { id: true, name: true, color: true },
      });
    });
    await notifyBoard(board.id, user.id);
    return { labels };
  });
}

export async function updateLabel(input: {
  labelId: string;
  name: string;
  color: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({ labelId: z.string().min(1), name: nameSchema, color: colorSchema })
      .parse(input);
    const label = await prisma.label.findUnique({
      where: { id: data.labelId },
      select: { boardId: true },
    });
    if (!label) throw new Error("Label not found.");
    const { user } = await requireBoardAccess(label.boardId);
    await prisma.label.update({
      where: { id: data.labelId },
      data: { name: data.name, color: data.color },
    });
    await notifyBoard(label.boardId, user.id);
    return undefined;
  });
}

export async function deleteLabel(
  labelId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const label = await prisma.label.findUnique({
      where: { id: labelId },
      select: { boardId: true },
    });
    if (!label) throw new Error("Label not found.");
    const { user } = await requireBoardAccess(label.boardId);
    await prisma.label.delete({ where: { id: labelId } });
    await notifyBoard(label.boardId, user.id);
    return undefined;
  });
}

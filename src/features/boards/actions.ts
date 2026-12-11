"use server";

import { revalidatePath } from "next/cache";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess, requireWorkspaceAccess } from "@/lib/auth";
import { isCoverPreset } from "@/lib/covers";
import { prisma } from "@/lib/db";
import { getTemplate } from "@/lib/templates";

const boardName = z
  .string()
  .trim()
  .min(1, "Board name is required")
  .max(80, "Board name is too long");

const createBoardSchema = z.object({
  workspaceId: z.string().min(1),
  name: boardName,
  coverPreset: z.string().optional(),
  templateId: z.string().optional(),
});

const updateBoardSchema = z.object({
  boardId: z.string().min(1),
  name: boardName.optional(),
  coverPreset: z.string().optional(),
});

export async function createBoard(input: {
  workspaceId: string;
  name: string;
  coverPreset?: string;
  templateId?: string;
}): Promise<ActionResult<{ boardId: string; workspaceId: string }>> {
  return safeAction(async () => {
    const data = createBoardSchema.parse(input);
    const { user } = await requireWorkspaceAccess(data.workspaceId, "MEMBER");

    const template = data.templateId ? getTemplate(data.templateId) : undefined;
    if (data.templateId && !template) throw new Error("Template not found.");

    const coverPreset = isCoverPreset(data.coverPreset ?? "")
      ? (data.coverPreset as string)
      : "ocean";

    const board = await prisma.$transaction(async (tx) => {
      const created = await tx.board.create({
        data: {
          workspaceId: data.workspaceId,
          name: data.name,
          coverPreset,
        },
      });

      const listTitles = template?.lists ?? ["To Do", "In Progress", "Done"];
      let previousPosition: string | null = null;
      for (const title of listTitles) {
        const position = generateKeyBetween(previousPosition, null);
        await tx.list.create({
          data: { boardId: created.id, title, position },
        });
        previousPosition = position;
      }

      if (template) {
        for (const label of template.labels) {
          await tx.label.create({
            data: {
              boardId: created.id,
              name: label.name,
              color: label.color,
            },
          });
        }
      }

      return created;
    });

    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${data.workspaceId}`);
    return { boardId: board.id, workspaceId: board.workspaceId };
  });
}

export async function updateBoard(input: {
  boardId: string;
  name?: string;
  coverPreset?: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = updateBoardSchema.parse(input);
    const { board } = await requireBoardAccess(data.boardId, "ADMIN");
    if (data.coverPreset && !isCoverPreset(data.coverPreset)) {
      throw new Error("Invalid cover preset.");
    }
    await prisma.board.update({
      where: { id: board.id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.coverPreset
          ? {
              coverPreset: data.coverPreset,
              coverType: "GRADIENT",
              coverImagePath: null,
            }
          : {}),
      },
    });
    revalidatePath("/");
    revalidatePath(`/b/${board.id}`);
    return undefined;
  });
}

export async function deleteBoard(boardId: string): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { board } = await requireBoardAccess(boardId, "ADMIN");
    await prisma.board.delete({ where: { id: board.id } });
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function toggleBoardStar(
  boardId: string,
): Promise<ActionResult<{ starred: boolean }>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId);
    const existing = await prisma.boardStar.findUnique({
      where: { userId_boardId: { userId: user.id, boardId: board.id } },
    });
    if (existing) {
      await prisma.boardStar.delete({
        where: { userId_boardId: { userId: user.id, boardId: board.id } },
      });
      revalidatePath("/");
      revalidatePath(`/b/${board.id}`);
      return { starred: false };
    }
    await prisma.boardStar.create({
      data: { userId: user.id, boardId: board.id },
    });
    revalidatePath("/");
    revalidatePath(`/b/${board.id}`);
    return { starred: true };
  });
}

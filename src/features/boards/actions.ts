"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import { recordAudit } from "@/lib/audit";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess, requireWorkspaceAccess } from "@/lib/auth";
import { isCoverPreset } from "@/lib/covers";
import { prisma } from "@/lib/db";
import { methodologyProfile } from "@/lib/methodology";
import { recordBoardView } from "@/lib/queries";
import { notifyBoard, notifyWorkspace } from "@/lib/realtime";
import { deleteObject, deletePrefix } from "@/lib/storage";
import { normalizeWorkflow, type BoardWorkflow } from "@/lib/workflow";

const boardName = z
  .string()
  .trim()
  .min(1, "Board name is required")
  .max(80, "Board name is too long");

const methodologySchema = z.enum([
  "KANBAN",
  "SCRUM",
  "SCRUMBAN",
  "AGILE",
  "WATERFALL",
  "HYBRID",
]);

const visibilitySchema = z.enum(["PRIVATE", "WORKSPACE", "PUBLIC"]);
const boardViewSchema = z.enum([
  "board",
  "backlog",
  "table",
  "calendar",
  "timeline",
  "dashboard",
  "map",
]);

const createBoardSchema = z.object({
  workspaceId: z.string().min(1),
  name: boardName,
  coverPreset: z.string().optional(),
  methodology: methodologySchema.optional(),
  visibility: visibilitySchema.optional(),
});

const updateBoardSchema = z.object({
  boardId: z.string().min(1),
  name: boardName.optional(),
  coverPreset: z.string().optional(),
  methodology: methodologySchema.optional(),
  visibility: visibilitySchema.optional(),
  defaultView: boardViewSchema.nullable().optional(),
  showCompletedByDefault: z.boolean().optional(),
  useCoverBackground: z.boolean().optional(),
  definitionOfDone: z.string().max(10_000).nullable().optional(),
});

const workflowNodeSchema = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(80),
  kind: z.enum(["list", "status"]),
  listId: z.string().min(1).nullable().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  role: z.enum(["normal", "done", "issue", "error"]).optional(),
  isDone: z.boolean().optional(),
  position: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
  }),
});

const workflowEdgeSchema = z.object({
  id: z.string().trim().min(1).max(160),
  source: z.string().trim().min(1).max(120),
  target: z.string().trim().min(1).max(120),
  label: z.string().trim().max(80).optional(),
});

const boardWorkflowSchema = z.object({
  version: z.literal(1),
  nodes: z.array(workflowNodeSchema).min(1).max(80),
  edges: z.array(workflowEdgeSchema).max(240),
});

export async function createBoard(input: {
  workspaceId: string;
  name: string;
  coverPreset?: string;
  methodology?: z.infer<typeof methodologySchema>;
  visibility?: z.infer<typeof visibilitySchema>;
}): Promise<ActionResult<{ boardId: string; workspaceId: string }>> {
  return safeAction(async () => {
    const data = createBoardSchema.parse(input);
    const { user, workspace, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "MEMBER",
    );
    if (!workspace.membersCanCreateBoards && membership.role === "MEMBER") {
      throw new Error("Only workspace admins can create boards.");
    }

    const coverPreset = isCoverPreset(data.coverPreset ?? "")
      ? (data.coverPreset as string)
      : "orbit";
    const methodology = data.methodology ?? workspace.defaultMethodology;
    const visibility = data.visibility ?? workspace.defaultBoardVisibility;
    const profile = methodologyProfile(methodology);

    const board = await prisma.$transaction(async (tx) => {
      const created = await tx.board.create({
        data: {
          workspaceId: data.workspaceId,
          name: data.name,
          coverPreset,
          methodology,
          definitionOfDone: profile.defaultDefinitionOfDone,
          visibility,
          createdById: user.id,
        },
      });

      let previousPosition: string | null = null;
      for (const template of profile.lists) {
        const position = generateKeyBetween(previousPosition, null);
        await tx.list.create({
          data: {
            boardId: created.id,
            title: template.title,
            position,
            wipLimit: template.wipLimit ?? null,
          },
        });
        previousPosition = position;
      }

      return created;
    });

    await recordAudit({
      workspaceId: data.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.created",
      entityType: "board",
      entityId: board.id,
      summary: `Created board “${board.name}”`,
    });
    await notifyWorkspace(data.workspaceId, user.id);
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
  methodology?: z.infer<typeof methodologySchema>;
  visibility?: z.infer<typeof visibilitySchema>;
  defaultView?: z.infer<typeof boardViewSchema> | null;
  showCompletedByDefault?: boolean;
  useCoverBackground?: boolean;
  definitionOfDone?: string | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = updateBoardSchema.parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    if (data.coverPreset && !isCoverPreset(data.coverPreset)) {
      throw new Error("Invalid cover preset.");
    }
    const previousCover = data.coverPreset ? board.coverImagePath : null;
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
        ...(data.methodology ? { methodology: data.methodology } : {}),
        ...(data.visibility ? { visibility: data.visibility } : {}),
        ...(data.defaultView !== undefined
          ? { defaultView: data.defaultView }
          : {}),
        ...(data.showCompletedByDefault !== undefined
          ? { showCompletedByDefault: data.showCompletedByDefault }
          : {}),
        ...(data.useCoverBackground !== undefined
          ? { useCoverBackground: data.useCoverBackground }
          : {}),
        ...(data.definitionOfDone !== undefined
          ? { definitionOfDone: data.definitionOfDone }
          : {}),
      },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.updated",
      entityType: "board",
      entityId: board.id,
      summary: data.visibility
        ? `Changed “${board.name}” visibility to ${data.visibility.toLowerCase()}`
        : `Updated board “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    if (previousCover) {
      await deleteObject(previousCover).catch(() => undefined);
    }
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/share/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function saveBoardWorkflow(input: {
  boardId: string;
  workflow: BoardWorkflow;
}): Promise<ActionResult<{ workflow: BoardWorkflow }>> {
  return safeAction(async () => {
    const data = z
      .object({
        boardId: z.string().min(1),
        workflow: boardWorkflowSchema,
      })
      .parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");

    const lists = await prisma.list.findMany({
      where: { boardId: board.id, archivedAt: null },
      orderBy: { position: "asc" },
      select: { id: true, title: true, color: true },
    });
    const workflow = normalizeWorkflow(data.workflow, lists);

    await prisma.board.update({
      where: { id: board.id },
      data: { workflow: workflow as unknown as Prisma.InputJsonValue },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.workflow_updated",
      entityType: "board",
      entityId: board.id,
      summary: `Updated the workflow for “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return { workflow };
  });
}

export async function archiveBoard(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "ADMIN");
    await prisma.board.update({
      where: { id: board.id },
      data: { archivedAt: new Date() },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.archived",
      entityType: "board",
      entityId: board.id,
      summary: `Archived board “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    revalidatePath(`/w/${board.workspaceId}/settings`);
    return undefined;
  });
}

export async function restoreBoard(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "ADMIN");
    await prisma.board.update({
      where: { id: board.id },
      data: { archivedAt: null },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.restored",
      entityType: "board",
      entityId: board.id,
      summary: `Restored board “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    revalidatePath(`/w/${board.workspaceId}/settings`);
    return undefined;
  });
}

export async function deleteBoard(boardId: string): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "ADMIN");
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    await prisma.board.delete({ where: { id: board.id } });
    await deletePrefix(`boards/${board.id}/`).catch(() => undefined);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function recordBoardViewAction(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId);
    await recordBoardView(board.id, user.id);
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


export async function createMilestone(input: {
  boardId: string;
  name: string;
  date: string;
}): Promise<ActionResult<{ milestoneId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        boardId: z.string().min(1),
        name: z.string().trim().min(1, "Milestone name is required").max(120),
        date: z.string().min(1),
      })
      .parse(input);
    const date = new Date(data.date);
    if (Number.isNaN(date.getTime())) throw new Error("Invalid milestone date.");
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    const milestone = await prisma.milestone.create({
      data: { boardId: board.id, name: data.name, date },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "milestone.created",
      entityType: "milestone",
      entityId: milestone.id,
      summary: `Added milestone “${milestone.name}”`,
    });
    await notifyBoard(board.id, user.id);
    await notifyWorkspace(board.workspaceId, user.id);
    return { milestoneId: milestone.id };
  });
}

export async function deleteMilestone(
  milestoneId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(milestoneId);
    const milestone = await prisma.milestone.findUnique({
      where: { id: data },
      select: { id: true, boardId: true, board: { select: { workspaceId: true } } },
    });
    if (!milestone) throw new Error("Milestone not found.");
    const { user } = await requireBoardAccess(milestone.boardId, "ADMIN");
    await prisma.milestone.delete({ where: { id: milestone.id } });
    await notifyBoard(milestone.boardId, user.id);
    await notifyWorkspace(milestone.board.workspaceId, user.id);
    return undefined;
  });
}

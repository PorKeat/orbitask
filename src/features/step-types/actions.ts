"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard, notifyWorkspace } from "@/lib/realtime";
import {
  STEP_TYPE_ICON_OPTIONS,
  normalizeStepTypeBehaviors,
  normalizeStepTypeColor,
  normalizeStepTypeIcon,
} from "@/lib/step-types";
import { workflowReferencesStepType } from "@/lib/workflow";

const ICON_IDS = STEP_TYPE_ICON_OPTIONS.map((option) => option.id);

const stepTypeFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Step type name is required")
    .max(40, "Step type name is too long"),
  description: z
    .string()
    .trim()
    .max(200, "Description is too long")
    .optional()
    .default(""),
  icon: z
    .string()
    .refine((value) => ICON_IDS.includes(value as (typeof ICON_IDS)[number]), {
      message: "Choose a valid icon",
    }),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid step type color"),
  behaviors: z
    .object({
      completesCard: z.boolean().optional(),
      showBadge: z.boolean().optional(),
      lockCards: z.boolean().optional(),
    })
    .optional()
    .default({}),
});

const createStepTypeSchema = stepTypeFieldsSchema.extend({
  boardId: z.string().min(1),
});

const updateStepTypeSchema = stepTypeFieldsSchema.extend({
  stepTypeId: z.string().min(1),
});

const MAX_CUSTOM_STEP_TYPES = 30;

export async function createStepType(input: {
  boardId: string;
  name: string;
  description?: string;
  icon: string;
  color: string;
  behaviors?: {
    completesCard?: boolean;
    showBadge?: boolean;
    lockCards?: boolean;
  };
}): Promise<ActionResult<{ stepTypeId: string }>> {
  return safeAction(async () => {
    const data = createStepTypeSchema.parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    const count = await prisma.boardStepType.count({
      where: { boardId: board.id },
    });
    if (count >= MAX_CUSTOM_STEP_TYPES) {
      throw new Error(
        `This board already has ${MAX_CUSTOM_STEP_TYPES} custom step types.`,
      );
    }
    const behaviors = normalizeStepTypeBehaviors(data.behaviors);
    const created = await prisma.boardStepType.create({
      data: {
        boardId: board.id,
        name: data.name,
        description: data.description,
        icon: normalizeStepTypeIcon(data.icon),
        color: normalizeStepTypeColor(data.color),
        behaviors: behaviors as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.step_type_created",
      entityType: "step_type",
      entityId: created.id,
      summary: `Created step type “${data.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return { stepTypeId: created.id };
  });
}

export async function updateStepType(input: {
  stepTypeId: string;
  name: string;
  description?: string;
  icon: string;
  color: string;
  behaviors?: {
    completesCard?: boolean;
    showBadge?: boolean;
    lockCards?: boolean;
  };
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = updateStepTypeSchema.parse(input);
    const existing = await prisma.boardStepType.findUnique({
      where: { id: data.stepTypeId },
      select: { id: true, boardId: true, name: true },
    });
    if (!existing) throw new Error("Step type not found.");
    const { user, board } = await requireBoardAccess(
      existing.boardId,
      "ADMIN",
    );
    const behaviors = normalizeStepTypeBehaviors(data.behaviors);
    await prisma.boardStepType.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        description: data.description,
        icon: normalizeStepTypeIcon(data.icon),
        color: normalizeStepTypeColor(data.color),
        behaviors: behaviors as unknown as Prisma.InputJsonValue,
      },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.step_type_updated",
      entityType: "step_type",
      entityId: existing.id,
      summary: `Updated step type “${data.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function deleteStepType(
  stepTypeId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(stepTypeId);
    const existing = await prisma.boardStepType.findUnique({
      where: { id },
      select: { id: true, boardId: true, name: true },
    });
    if (!existing) throw new Error("Step type not found.");
    const { user, board } = await requireBoardAccess(
      existing.boardId,
      "ADMIN",
    );
    if (workflowReferencesStepType(board.workflow, existing.id)) {
      throw new Error(
        "This step type is used in the board flow. Switch those steps to another type first.",
      );
    }
    await prisma.boardStepType.delete({ where: { id: existing.id } });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.step_type_deleted",
      entityType: "step_type",
      entityId: existing.id,
      summary: `Deleted step type “${existing.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

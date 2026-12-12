"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard, notifyWorkspace } from "@/lib/realtime";

const sprintName = z.string().trim().min(1, "Sprint name is required").max(80);

const createSprintSchema = z.object({
  boardId: z.string().min(1),
  name: sprintName,
  goal: z.string().max(2_000).nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  capacity: z.number().int().min(0).max(10_000).nullable().optional(),
});

function parseDate(value: string | null | undefined) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid sprint date.");
  return date;
}

async function loadSprint(sprintId: string) {
  const sprint = await prisma.sprint.findUnique({
    where: { id: sprintId },
    include: { board: { select: { workspaceId: true } } },
  });
  if (!sprint) throw new Error("Sprint not found.");
  return sprint;
}

export async function createSprint(input: {
  boardId: string;
  name: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  capacity?: number | null;
}): Promise<ActionResult<{ sprintId: string }>> {
  return safeAction(async () => {
    const data = createSprintSchema.parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    const startDate = parseDate(data.startDate);
    const endDate = parseDate(data.endDate);
    if (startDate && endDate && endDate < startDate) {
      throw new Error("Sprint end date must be after the start date.");
    }

    const sprint = await prisma.sprint.create({
      data: {
        boardId: board.id,
        name: data.name,
        goal: data.goal ?? null,
        startDate: startDate ?? null,
        endDate: endDate ?? null,
        capacity: data.capacity ?? null,
      },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "sprint.created",
      entityType: "sprint",
      entityId: sprint.id,
      summary: `Created sprint “${sprint.name}”`,
    });
    await notifyBoard(board.id, user.id);
    await notifyWorkspace(board.workspaceId, user.id);
    return { sprintId: sprint.id };
  });
}

export async function updateSprint(input: {
  sprintId: string;
  name?: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  capacity?: number | null;
  retrospective?: string | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        sprintId: z.string().min(1),
        name: sprintName.optional(),
        goal: z.string().max(2_000).nullable().optional(),
        startDate: z.string().nullable().optional(),
        endDate: z.string().nullable().optional(),
        capacity: z.number().int().min(0).max(10_000).nullable().optional(),
        retrospective: z.string().max(20_000).nullable().optional(),
      })
      .parse(input);
    const sprint = await loadSprint(data.sprintId);
    const { user } = await requireBoardAccess(sprint.boardId, "ADMIN");
    const startDate = parseDate(data.startDate);
    const endDate = parseDate(data.endDate);
    if (startDate && endDate && endDate < startDate) {
      throw new Error("Sprint end date must be after the start date.");
    }

    await prisma.sprint.update({
      where: { id: sprint.id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.goal !== undefined ? { goal: data.goal } : {}),
        ...(startDate !== undefined ? { startDate } : {}),
        ...(endDate !== undefined ? { endDate } : {}),
        ...(data.capacity !== undefined ? { capacity: data.capacity } : {}),
        ...(data.retrospective !== undefined
          ? { retrospective: data.retrospective }
          : {}),
      },
    });
    await notifyBoard(sprint.boardId, user.id);
    await notifyWorkspace(sprint.board.workspaceId, user.id);
    return undefined;
  });
}

export async function startSprint(
  sprintId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(sprintId);
    const sprint = await loadSprint(data);
    const { user, board } = await requireBoardAccess(sprint.boardId, "ADMIN");
    if (sprint.status === "ACTIVE") return undefined;
    if (sprint.status === "COMPLETED") {
      throw new Error("A completed sprint cannot be restarted.");
    }

    const active = await prisma.sprint.findFirst({
      where: { boardId: board.id, status: "ACTIVE" },
      select: { id: true, name: true },
    });
    if (active) {
      throw new Error(`“${active.name}” is already active. Complete it first.`);
    }

    const startDate = sprint.startDate ?? new Date();
    const endDate =
      sprint.endDate ??
      new Date(startDate.getTime() + 14 * 24 * 60 * 60 * 1000);

    await prisma.sprint.update({
      where: { id: sprint.id },
      data: { status: "ACTIVE", startDate, endDate },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "sprint.started",
      entityType: "sprint",
      entityId: sprint.id,
      summary: `Started sprint “${sprint.name}”`,
    });
    await notifyBoard(board.id, user.id);
    await notifyWorkspace(board.workspaceId, user.id);
    return undefined;
  });
}

export async function completeSprint(input: {
  sprintId: string;
  moveToSprintId?: string | null;
}): Promise<ActionResult<{ moved: number }>> {
  return safeAction(async () => {
    const data = z
      .object({
        sprintId: z.string().min(1),
        moveToSprintId: z.string().min(1).nullable().optional(),
      })
      .parse(input);
    const sprint = await loadSprint(data.sprintId);
    const { user, board } = await requireBoardAccess(sprint.boardId, "ADMIN");
    if (sprint.status !== "ACTIVE") {
      throw new Error("Only an active sprint can be completed.");
    }

    if (data.moveToSprintId) {
      const destination = await prisma.sprint.findUnique({
        where: { id: data.moveToSprintId },
        select: { boardId: true, status: true },
      });
      if (
        !destination ||
        destination.boardId !== board.id ||
        destination.status === "COMPLETED"
      ) {
        throw new Error("Choose an open sprint on this board.");
      }
    }

    const incomplete = await prisma.card.updateMany({
      where: { sprintId: sprint.id, completed: false },
      data: { sprintId: data.moveToSprintId ?? null },
    });

    await prisma.sprint.update({
      where: { id: sprint.id },
      data: { status: "COMPLETED", endDate: sprint.endDate ?? new Date() },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "sprint.completed",
      entityType: "sprint",
      entityId: sprint.id,
      summary: `Completed sprint “${sprint.name}”`,
    });
    await notifyBoard(board.id, user.id);
    await notifyWorkspace(board.workspaceId, user.id);
    return { moved: incomplete.count };
  });
}

export async function deleteSprint(
  sprintId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(sprintId);
    const sprint = await loadSprint(data);
    const { user, board } = await requireBoardAccess(sprint.boardId, "ADMIN");
    if (sprint.status === "ACTIVE") {
      throw new Error("Complete the active sprint before deleting it.");
    }
    await prisma.sprint.delete({ where: { id: sprint.id } });
    await notifyBoard(board.id, user.id);
    await notifyWorkspace(board.workspaceId, user.id);
    return undefined;
  });
}

export async function assignCardToSprint(input: {
  cardId: string;
  sprintId: string | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        cardId: z.string().min(1),
        sprintId: z.string().min(1).nullable(),
      })
      .parse(input);
    const card = await prisma.card.findUnique({
      where: { id: data.cardId },
      select: { id: true, title: true, boardId: true },
    });
    if (!card) throw new Error("Card not found.");
    const { user } = await requireBoardAccess(card.boardId);

    if (data.sprintId) {
      const sprint = await prisma.sprint.findUnique({
        where: { id: data.sprintId },
        select: { boardId: true, status: true },
      });
      if (!sprint || sprint.boardId !== card.boardId) {
        throw new Error("Sprint does not belong to this board.");
      }
      if (sprint.status === "COMPLETED") {
        throw new Error("Cards cannot be added to a completed sprint.");
      }
    }

    await prisma.card.update({
      where: { id: card.id },
      data: { sprintId: data.sprintId },
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

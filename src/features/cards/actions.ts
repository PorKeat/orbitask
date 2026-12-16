"use server";

import { revalidatePath } from "next/cache";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import { recordAudit } from "@/lib/audit";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess } from "@/lib/auth";
import { canViewBoard } from "@/lib/board-visibility";
import { prisma } from "@/lib/db";
import { methodologyProfile } from "@/lib/methodology";
import { assertBulkMove, assertCardMove } from "@/lib/methodology-server";
import { createNotification } from "@/lib/notifications";
import { getCardDetailData } from "@/lib/queries";
import { notifyBoard } from "@/lib/realtime";
import { deleteObject } from "@/lib/storage";
import {
  cardWorkflowNode,
  listWorkflowNodeId,
  normalizeWorkflow,
  workflowNodeForList,
  type WorkflowNode,
} from "@/lib/workflow";
import { getBoardStepTypes } from "@/lib/step-type-queries";
import { syncCardWorkflowAutoLabel } from "@/lib/workflow-labels";
import type { CardDetails } from "@/features/boards/types";

const cardTitle = z
  .string()
  .trim()
  .min(1, "Card title is required")
  .max(250, "Card title is too long");

async function loadCard(
  cardId: string,
  options: { allowArchived?: boolean } = {},
) {
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: {
      id: true,
      boardId: true,
      listId: true,
      position: true,
      title: true,
      description: true,
      acceptanceCriteria: true,
      dueAt: true,
      completed: true,
      completedAt: true,
      workflowNodeId: true,
      archivedAt: true,
      priority: true,
      recurrence: true,
      sprintId: true,
      storyPoints: true,
      startDate: true,
      parentId: true,
      locationName: true,
      latitude: true,
      longitude: true,
      list: { select: { archivedAt: true, title: true } },
      board: { select: { workspaceId: true, workflow: true } },
    },
  });
  if (!card) throw new Error("Card not found.");
  if (!options.allowArchived && card.archivedAt) {
    throw new Error("This card is archived.");
  }
  return card;
}

function nextRecurrence(date: Date, recurrence: "DAILY" | "WEEKLY" | "MONTHLY") {
  const next = new Date(date);
  if (recurrence === "DAILY") next.setDate(next.getDate() + 1);
  if (recurrence === "WEEKLY") next.setDate(next.getDate() + 7);
  if (recurrence === "MONTHLY") next.setMonth(next.getMonth() + 1);
  return next;
}

function resolveMoveCompletion(
  card: {
    completed: boolean;
    completedAt: Date | null;
    dueAt: Date | null;
    recurrence: "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";
  },
  targetNode: Pick<WorkflowNode, "role" | "stepType"> | null,
) {
  const completesCard =
    targetNode?.stepType?.behaviors.completesCard ??
    targetNode?.role === "done";
  const completing = Boolean(targetNode && completesCard && !card.completed);
  const reopening = Boolean(
    targetNode && !completesCard && card.completed,
  );
  const recurringCompletion = completing && card.recurrence !== "NONE";
  const dueAt = recurringCompletion
    ? nextRecurrence(
        card.dueAt ?? new Date(),
        card.recurrence as "DAILY" | "WEEKLY" | "MONTHLY",
      )
    : undefined;
  const completed = recurringCompletion
    ? false
    : completing
      ? true
      : reopening
        ? false
        : card.completed;
  const completedAt = recurringCompletion
    ? null
    : completing
      ? new Date()
      : reopening
        ? null
        : card.completedAt;
  return { completing, reopening, completed, completedAt, dueAt };
}

export async function getCardDetails(
  cardId: string,
): Promise<ActionResult<CardDetails>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(cardId);
    const card = await prisma.card.findUnique({
      where: { id: data },
      select: { boardId: true, archivedAt: true },
    });
    if (!card) throw new Error("Card not found.");
    if (card.archivedAt) throw new Error("This card is archived.");
    await requireBoardAccess(card.boardId, "VIEW");

    const { comments, activity, dependencies } = await getCardDetailData(data);
    return {
      dependencies: dependencies
        ? {
            blockers: dependencies.blockers,
            blocking: dependencies.blocking,
          }
        : null,
      comments: comments.map((comment) => ({
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt.toISOString(),
        author: comment.author,
        mentions: comment.mentions.map((mention) => ({
          user: mention.user,
        })),
      })),
      activity: activity.map((event) => ({
        id: event.id,
        summary: event.summary,
        createdAt: event.createdAt.toISOString(),
        actor: event.actor,
      })),
    };
  });
}

const createCardSchema = z.object({
  listId: z.string().min(1),
  title: cardTitle,
  clientId: z.string().uuid().optional(),
});

const prioritySchema = z.enum([
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
]);

const recurrenceSchema = z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY"]);

const updateCardSchema = z.object({
  cardId: z.string().min(1),
  title: cardTitle.optional(),
  description: z.string().max(10_000, "Description is too long").optional(),
  acceptanceCriteria: z.string().max(10_000, "Acceptance criteria is too long").nullable().optional(),
  dueAt: z.string().nullable().optional(),
  startDate: z.string().nullable().optional(),
  completed: z.boolean().optional(),
  priority: prioritySchema.optional(),
  recurrence: recurrenceSchema.optional(),
  storyPoints: z.number().int().min(0).max(1_000).nullable().optional(),
  sprintId: z.string().min(1).nullable().optional(),
  milestoneId: z.string().min(1).nullable().optional(),
  parentId: z.string().min(1).nullable().optional(),
  locationName: z.string().max(200).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});

const moveCardSchema = z.object({
  cardId: z.string().min(1),
  listId: z.string().min(1),
  position: z.string().min(1).max(200),
});

export async function createCard(input: {
  listId: string;
  title: string;
  clientId?: string;
}): Promise<ActionResult<{ cardId: string }>> {
  return safeAction(async () => {
    const data = createCardSchema.parse(input);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: {
        id: true,
        title: true,
        boardId: true,
        wipLimit: true,
        board: { select: { workspaceId: true, methodology: true } },
      },
    });
    if (!list) throw new Error("List not found.");
    const { user } = await requireBoardAccess(list.boardId);

    if (data.clientId) {
      const existing = await prisma.card.findUnique({
        where: { clientId: data.clientId },
        select: { id: true, boardId: true },
      });
      if (existing) {
        if (existing.boardId !== list.boardId) {
          throw new Error("Card idempotency key belongs to another board.");
        }
        return { cardId: existing.id };
      }
    }

    const lists = await prisma.list.findMany({
      where: { boardId: list.boardId },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    const profile = methodologyProfile(list.board.methodology);
    const listIndex = lists.findIndex((entry) => entry.id === list.id);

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
        clientId: data.clientId ?? null,
        title: data.title,
        position,
        createdById: user.id,
      },
    });
    await recordAudit({
      workspaceId: list.board.workspaceId,
      boardId: list.boardId,
      cardId: card.id,
      actorId: user.id,
      action: "card.created",
      entityType: "card",
      entityId: card.id,
      summary: `Created card “${data.title}”`,
    });
    await notifyBoard(list.boardId, user.id);
    return { cardId: card.id };
  });
}

export async function updateCard(input: {
  cardId: string;
  title?: string;
  description?: string;
  acceptanceCriteria?: string | null;
  dueAt?: string | null;
  completed?: boolean;
  priority?: z.infer<typeof prioritySchema>;
  recurrence?: z.infer<typeof recurrenceSchema>;
  storyPoints?: number | null;
  sprintId?: string | null;
  milestoneId?: string | null;
  parentId?: string | null;
  locationName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  startDate?: string | null;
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

    const startDate =
      data.startDate === undefined
        ? undefined
        : data.startDate === null
          ? null
          : new Date(data.startDate);
    if (startDate instanceof Date && Number.isNaN(startDate.getTime())) {
      throw new Error("Invalid start date.");
    }

    let scopeChangeSprint: string | null = null;
    if (data.sprintId) {
      const sprint = await prisma.sprint.findUnique({
        where: { id: data.sprintId },
        select: { boardId: true, status: true, name: true },
      });
      if (!sprint || sprint.boardId !== card.boardId) {
        throw new Error("Sprint does not belong to this board.");
      }
      if (sprint.status === "COMPLETED") {
        throw new Error("Cards cannot be added to a completed sprint.");
      }
      if (
        sprint.status === "ACTIVE" &&
        card.sprintId !== data.sprintId
      ) {
        scopeChangeSprint = sprint.name;
      }
    }

    if (data.milestoneId) {
      const milestone = await prisma.milestone.findUnique({
        where: { id: data.milestoneId },
        select: { boardId: true },
      });
      if (!milestone || milestone.boardId !== card.boardId) {
        throw new Error("Milestone does not belong to this board.");
      }
    }

    if (data.parentId) {
      if (data.parentId === card.id) {
        throw new Error("A card cannot be its own parent.");
      }
      const parent = await prisma.card.findUnique({
        where: { id: data.parentId },
        select: { boardId: true },
      });
      if (!parent || parent.boardId !== card.boardId) {
        throw new Error("Parent card does not belong to this board.");
      }
    }

    const recurrence = data.recurrence ?? card.recurrence;
    const completing = data.completed === true && !card.completed;
    let nextDueAt = dueAt;

    // Recurring cards roll forward instead of closing: completing one advances
    // its due date and leaves it open for the next cycle.
    if (completing && recurrence !== "NONE") {
      const base = (dueAt ?? card.dueAt) ?? new Date();
      nextDueAt = nextRecurrence(base, recurrence);
    }

    await prisma.card.update({
      where: { id: card.id },
      data: {
        ...(data.title ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.acceptanceCriteria !== undefined
          ? { acceptanceCriteria: data.acceptanceCriteria }
          : {}),
        ...(nextDueAt !== undefined ? { dueAt: nextDueAt } : {}),
        ...(data.completed !== undefined
          ? {
              completed:
                completing && recurrence !== "NONE" ? false : data.completed,
              completedAt:
                completing && recurrence !== "NONE"
                  ? null
                  : data.completed
                    ? new Date()
                    : null,
            }
          : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.recurrence !== undefined ? { recurrence: data.recurrence } : {}),
        ...(data.storyPoints !== undefined
          ? { storyPoints: data.storyPoints }
          : {}),
        ...(data.sprintId !== undefined ? { sprintId: data.sprintId } : {}),
        ...(data.milestoneId !== undefined
          ? { milestoneId: data.milestoneId }
          : {}),
        ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
        ...(data.locationName !== undefined
          ? { locationName: data.locationName }
          : {}),
        ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
        ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
        ...(startDate !== undefined ? { startDate } : {}),
      },
    });
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action:
        data.completed === true && !card.completed
          ? "card.completed"
          : data.completed === false && card.completed
            ? "card.reopened"
            : "card.updated",
      entityType: "card",
      entityId: card.id,
      summary:
        data.completed === true && !card.completed
          ? `Completed “${card.title}”`
          : data.completed === false && card.completed
            ? `Reopened “${card.title}”`
            : `Updated “${card.title}”`,
    });
    if (scopeChangeSprint) {
      await recordAudit({
        workspaceId: card.board.workspaceId,
        boardId: card.boardId,
        cardId: card.id,
        actorId: user.id,
        action: "sprint.scope_change",
        entityType: "card",
        entityId: card.id,
        summary: `Added “${card.title}” to active sprint “${scopeChangeSprint}” — scope change`,
      });
    }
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
      select: { id: true, boardId: true, title: true },
    });
    if (!targetList || targetList.boardId !== card.boardId) {
      throw new Error("Cannot move a card to another board.");
    }

    await assertCardMove({
      cardId: card.id,
      targetListId: targetList.id,
    });

    // Reordering inside the same list should never emit move/completion alerts.
    if (card.listId === targetList.id) {
      await prisma.card.update({
        where: { id: card.id },
        data: { position: data.position },
      });
      await notifyBoard(card.boardId, user.id);
      return undefined;
    }

    const [lists, stepTypes] = await Promise.all([
      prisma.list.findMany({
        where: { boardId: card.boardId, archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true, color: true },
      }),
      getBoardStepTypes(card.boardId),
    ]);
    const workflow = normalizeWorkflow(card.board.workflow, lists, stepTypes);
    const sourceNode = cardWorkflowNode(workflow, card);
    if (sourceNode?.stepType?.behaviors.lockCards) {
      throw new Error(
        `Cards in “${sourceNode.label}” are locked from moving out. Update the step type behavior first.`,
      );
    }
    const workflowNode = workflowNodeForList(workflow, targetList.id);
    const outcome = resolveMoveCompletion(card, workflowNode);

    await prisma.$transaction(async (tx) => {
      await tx.card.update({
        where: { id: card.id },
        data: {
          listId: targetList.id,
          position: data.position,
          workflowNodeId: workflowNode?.id ?? null,
          completed: outcome.completed,
          completedAt: outcome.completedAt,
          ...(outcome.dueAt !== undefined ? { dueAt: outcome.dueAt } : {}),
        },
      });
      await syncCardWorkflowAutoLabel(tx, {
        cardId: card.id,
        boardId: card.boardId,
        workflow,
        targetNode: workflowNode,
      });
    });
    const destinationId = workflowNode?.id ?? listWorkflowNodeId(targetList.id);
    const destinationLabel = workflowNode?.label ?? targetList.title;
    const action = outcome.completing
      ? "card.completed"
      : outcome.reopening
        ? "card.reopened"
        : "card.moved";
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action,
      entityType: "card",
      entityId: card.id,
      summary: outcome.completing
        ? `Completed “${card.title}” in “${targetList.title}”`
        : outcome.reopening
          ? `Reopened “${card.title}” in “${targetList.title}”`
          : `Moved “${card.title}” to “${targetList.title}”`,
      telegram: {
        moveTargetId: destinationId,
        moveTargetLabel: destinationLabel,
        moveTargetKind: workflowNode?.kind ?? "list",
        ...(outcome.completing
          ? { completionChanged: "completed" as const }
          : outcome.reopening
            ? { completionChanged: "reopened" as const }
            : {}),
      },
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function transitionCardWorkflow(input: {
  cardId: string;
  targetNodeId: string;
}): Promise<
  ActionResult<{ workflowNodeId: string; listId: string }>
> {
  return safeAction(async () => {
    const data = z
      .object({
        cardId: z.string().min(1),
        targetNodeId: z.string().min(1),
      })
      .parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);

    const [lists, stepTypes] = await Promise.all([
      prisma.list.findMany({
        where: { boardId: card.boardId, archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true, color: true },
      }),
      getBoardStepTypes(card.boardId),
    ]);
    const workflow = normalizeWorkflow(card.board.workflow, lists, stepTypes);
    const current = cardWorkflowNode(workflow, card);
    if (!current) throw new Error("This board has no workflow yet.");

    const target = workflow.nodes.find((node) => node.id === data.targetNodeId);
    if (!target) throw new Error("That workflow step no longer exists.");

    const isSameNode = target.id === current.id;
    if (!isSameNode) {
      if (current.stepType?.behaviors.lockCards) {
        throw new Error(
          `Cards in “${current.label}” are locked from moving out. Update the step type behavior first.`,
        );
      }
      const isNextStep = workflow.edges.some(
        (edge) =>
          edge.source === current.id && edge.target === target.id,
      );
      // Reopen follows the incoming edge from the completing step, matching
      // the action shown on a completed card. The graph itself can stay one-way.
      const currentCompletes =
        current.stepType?.behaviors.completesCard ??
        current.role === "done";
      const isReopen =
        currentCompletes &&
        card.completed &&
        workflow.edges.some(
          (edge) =>
            edge.source === target.id && edge.target === current.id,
        );
      if (!isNextStep && !isReopen) {
        throw new Error(
          `“${target.label}” is not a next step from “${current.label}”.`,
        );
      }
    } else {
      const targetCompletes =
        target.stepType?.behaviors.completesCard ??
        target.role === "done";
      if (!targetCompletes) {
        throw new Error("Choose the next workflow step.");
      }
    }

    if (
      target.kind === "list" &&
      target.listId &&
      target.listId !== card.listId
    ) {
      await assertCardMove({
        cardId: card.id,
        targetListId: target.listId,
      });
    }

    const outcome = resolveMoveCompletion(card, target);
    const { completing, reopening } = outcome;

    let position = card.position;
    if (
      target.kind === "list" &&
      target.listId &&
      target.listId !== card.listId
    ) {
      const last = await prisma.card.findFirst({
        where: { listId: target.listId, archivedAt: null },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      position = generateKeyBetween(last?.position ?? null, null);
    }

    await prisma.$transaction(async (tx) => {
      await tx.card.update({
        where: { id: card.id },
        data: {
          workflowNodeId: target.id,
          ...(target.kind === "list" && target.listId
            ? { listId: target.listId, position }
            : {}),
          ...(outcome.dueAt !== undefined ? { dueAt: outcome.dueAt } : {}),
          completed: outcome.completed,
          completedAt: outcome.completedAt,
        },
      });
      await syncCardWorkflowAutoLabel(tx, {
        cardId: card.id,
        boardId: card.boardId,
        workflow,
        targetNode: target,
      });
    });

    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action: completing
        ? "card.completed"
        : reopening
          ? "card.reopened"
          : "card.moved",
      entityType: "card",
      entityId: card.id,
      summary: completing
        ? `Completed “${card.title}” in ${target.label}`
        : reopening
          ? `Reopened “${card.title}” in ${target.label}`
          : `Moved “${card.title}” to ${target.label}`,
      telegram: {
        moveTargetId: target.id,
        moveTargetLabel: target.label,
        moveTargetKind: target.kind,
        ...(completing
          ? { completionChanged: "completed" as const }
          : reopening
            ? { completionChanged: "reopened" as const }
            : {}),
      },
    });
    await notifyBoard(card.boardId, user.id);
    return {
      workflowNodeId: target.id,
      listId: target.listId ?? card.listId,
    };
  });
}

export async function deleteCard(cardId: string): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const card = await loadCard(cardId);
    const { user } = await requireBoardAccess(card.boardId);
    const attachments = await prisma.attachment.findMany({
      where: { cardId },
      select: { storageKey: true, thumbnailKey: true },
    });
    await prisma.card.delete({ where: { id: cardId } });
    for (const attachment of attachments) {
      for (const key of [attachment.storageKey, attachment.thumbnailKey]) {
        if (key) await deleteObject(key).catch(() => undefined);
      }
    }
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      actorId: user.id,
      action: "card.deleted",
      entityType: "card",
      entityId: card.id,
      summary: `Deleted card “${card.title}”`,
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function archiveCard(
  cardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const card = await loadCard(cardId, { allowArchived: true });
    const { user } = await requireBoardAccess(card.boardId);
    if (card.archivedAt) return undefined;

    await prisma.card.update({
      where: { id: card.id },
      data: { archivedAt: new Date() },
    });
    await prisma.notification.deleteMany({ where: { cardId: card.id } });
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      actorId: user.id,
      action: "card.archived",
      entityType: "card",
      entityId: card.id,
      summary: `Archived card “${card.title}”`,
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function restoreCard(
  cardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const card = await loadCard(cardId, { allowArchived: true });
    const { user } = await requireBoardAccess(card.boardId);
    if (!card.archivedAt) return undefined;
    if (card.list.archivedAt) {
      throw new Error("Restore the list before restoring this card.");
    }

    await prisma.card.update({
      where: { id: card.id },
      data: { archivedAt: null },
    });
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      actorId: user.id,
      action: "card.restored",
      entityType: "card",
      entityId: card.id,
      summary: `Restored card “${card.title}”`,
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function deleteArchivedCard(
  cardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const card = await loadCard(cardId, { allowArchived: true });
    const { user } = await requireBoardAccess(card.boardId);
    if (!card.archivedAt) {
      throw new Error("Only archived cards can be permanently deleted.");
    }

    const attachments = await prisma.attachment.findMany({
      where: { cardId: card.id },
      select: { storageKey: true, thumbnailKey: true },
    });
    await prisma.card.delete({ where: { id: card.id } });
    for (const attachment of attachments) {
      for (const key of [attachment.storageKey, attachment.thumbnailKey]) {
        if (key) await deleteObject(key).catch(() => undefined);
      }
    }
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      actorId: user.id,
      action: "card.deleted",
      entityType: "card",
      entityId: card.id,
      summary: `Permanently deleted card “${card.title}”`,
    });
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
        priority: card.priority,
        recurrence: card.recurrence,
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
      include: { user: { select: { name: true, email: true } } },
    });
    if (!targetMembership) {
      throw new Error("Only workspace members can be assigned to cards.");
    }
    if (
      !canViewBoard({
        userId: data.userId,
        role: targetMembership.role,
        visibility: board.visibility,
        createdById: board.createdById,
      })
    ) {
      throw new Error("This member cannot access this board.");
    }

    const assigneeName =
      targetMembership.user.name ??
      targetMembership.user.email ??
      "a teammate";
    const existing = await prisma.cardMember.findUnique({
      where: { cardId_userId: { cardId: card.id, userId: data.userId } },
    });
    if (existing) {
      await prisma.cardMember.delete({
        where: { cardId_userId: { cardId: card.id, userId: data.userId } },
      });
      await recordAudit({
        workspaceId: card.board.workspaceId,
        boardId: card.boardId,
        cardId: card.id,
        actorId: user.id,
        action: "card.unassigned",
        entityType: "card",
        entityId: data.userId,
        summary: `Unassigned “${card.title}” from ${assigneeName}`,
        telegram: {
          assigneeId: data.userId,
          assigneeName,
        },
      });
      await notifyBoard(card.boardId, user.id);
      return { attached: false };
    }

    await prisma.cardMember.create({
      data: { cardId: card.id, userId: data.userId },
    });
    await createNotification({
      userId: data.userId,
      actorId: user.id,
      type: "ASSIGNED",
      title: `${user.name ?? "A teammate"} assigned you to “${card.title}”`,
      url: `/b/${card.boardId}?card=${card.id}`,
      boardId: card.boardId,
      cardId: card.id,
    });
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action: "card.assigned",
      entityType: "card",
      entityId: data.userId,
      summary: `Assigned “${card.title}” to ${assigneeName}`,
      telegram: {
        assigneeId: data.userId,
        assigneeName,
      },
    });
    await notifyBoard(card.boardId, user.id);
    return { attached: true };
  });
}

export async function clearCardMembers(
  cardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(cardId);
    const card = await loadCard(id);
    const { user } = await requireBoardAccess(card.boardId);
    const existing = await prisma.cardMember.count({
      where: { cardId: card.id },
    });
    if (existing === 0) return undefined;
    await prisma.cardMember.deleteMany({ where: { cardId: card.id } });
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action: "card.updated",
      entityType: "card",
      entityId: card.id,
      summary: `Removed all assignees from “${card.title}”`,
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

export async function toggleCardWatch(
  cardId: string,
): Promise<ActionResult<{ watching: boolean }>> {
  return safeAction(async () => {
    const card = await loadCard(cardId);
    const { user } = await requireBoardAccess(card.boardId, "VIEW");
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
    revalidatePath(`/b/${card.boardId}`);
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

async function loadChecklistItem(itemId: string) {
  const item = await prisma.checklistItem.findUnique({
    where: { id: itemId },
    include: {
      checklist: {
        include: { card: { select: { id: true, boardId: true } } },
      },
    },
  });
  if (!item) throw new Error("Checklist item not found.");
  return item;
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

export async function updateChecklist(input: {
  checklistId: string;
  title: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        checklistId: z.string().min(1),
        title: z.string().trim().min(1, "Checklist title is required").max(120),
      })
      .parse(input);
    const checklist = await loadChecklist(data.checklistId);
    const { user } = await requireBoardAccess(checklist.card.boardId);
    await prisma.checklist.update({
      where: { id: checklist.id },
      data: { title: data.title },
    });
    await notifyBoard(checklist.card.boardId, user.id);
    return undefined;
  });
}

export async function updateChecklistItem(input: {
  itemId: string;
  content: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({
        itemId: z.string().min(1),
        content: z
          .string()
          .trim()
          .min(1, "Item text is required")
          .max(300),
      })
      .parse(input);
    const item = await loadChecklistItem(data.itemId);
    const { user } = await requireBoardAccess(item.checklist.card.boardId);
    await prisma.checklistItem.update({
      where: { id: item.id },
      data: { content: data.content },
    });
    await notifyBoard(item.checklist.card.boardId, user.id);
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
    const item = await loadChecklistItem(data.itemId);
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
    const item = await loadChecklistItem(itemId);
    const { user } = await requireBoardAccess(item.checklist.card.boardId);
    await prisma.checklistItem.delete({ where: { id: item.id } });
    await notifyBoard(item.checklist.card.boardId, user.id);
    return undefined;
  });
}

const bulkSchema = z.object({
  cardIds: z.array(z.string().min(1)).min(1).max(200),
  listId: z.string().min(1).optional(),
  priority: prioritySchema.optional(),
  addLabelId: z.string().min(1).optional(),
  removeLabelId: z.string().min(1).optional(),
});

export async function bulkUpdateCards(input: {
  cardIds: string[];
  listId?: string;
  priority?: z.infer<typeof prioritySchema>;
  addLabelId?: string;
  removeLabelId?: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = bulkSchema.parse(input);
    const cards = await prisma.card.findMany({
      where: { id: { in: data.cardIds } },
      select: {
        id: true,
        listId: true,
        boardId: true,
        position: true,
        title: true,
        completed: true,
        completedAt: true,
        dueAt: true,
        recurrence: true,
        workflowNodeId: true,
        board: { select: { workspaceId: true, workflow: true } },
      },
    });
    if (cards.length !== data.cardIds.length) {
      throw new Error("Some selected cards no longer exist.");
    }
    const boardIds = new Set(cards.map((card) => card.boardId));
    if (boardIds.size !== 1) {
      throw new Error("Select cards from a single board.");
    }
    const boardId = cards[0].boardId;
    const { user } = await requireBoardAccess(boardId);

    if (data.listId) {
      const list = await prisma.list.findUnique({
        where: { id: data.listId },
        select: { boardId: true },
      });
      if (!list || list.boardId !== boardId) {
        throw new Error("Choose a list on this board.");
      }
      await assertBulkMove({
        boardId,
        cardIds: data.cardIds,
        targetListId: data.listId,
      });
      const [lists, stepTypes] = await Promise.all([
        prisma.list.findMany({
          where: { boardId, archivedAt: null },
          orderBy: { position: "asc" },
          select: { id: true, title: true, color: true },
        }),
        getBoardStepTypes(boardId),
      ]);
      const workflow = normalizeWorkflow(
        cards[0].board.workflow,
        lists,
        stepTypes,
      );
      const workflowNode = workflowNodeForList(workflow, data.listId);
      for (const card of cards) {
        if (card.listId === data.listId) continue;
        const sourceNode = cardWorkflowNode(workflow, card);
        if (sourceNode?.stepType?.behaviors.lockCards) {
          throw new Error(
            `Cards in “${sourceNode.label}” are locked from moving out. Update the step type behavior first.`,
          );
        }
      }
      await prisma.$transaction(async (tx) => {
        const last = await tx.card.findFirst({
          where: { listId: data.listId },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        let position = last?.position ?? null;
        for (const card of cards) {
          position = generateKeyBetween(position, null);
          if (card.listId === data.listId) {
            await tx.card.update({
              where: { id: card.id },
              data: { position },
            });
            continue;
          }
          const outcome = resolveMoveCompletion(card, workflowNode);
          await tx.card.update({
            where: { id: card.id },
            data: {
              listId: data.listId,
              position,
              workflowNodeId: workflowNode?.id ?? null,
              completed: outcome.completed,
              completedAt: outcome.completedAt,
              ...(outcome.dueAt !== undefined ? { dueAt: outcome.dueAt } : {}),
            },
          });
          await syncCardWorkflowAutoLabel(tx, {
            cardId: card.id,
            boardId,
            workflow,
            targetNode: workflowNode,
          });
        }
      });
    }

    if (data.priority) {
      await prisma.card.updateMany({
        where: { id: { in: data.cardIds } },
        data: { priority: data.priority },
      });
    }

    if (data.addLabelId) {
      const label = await prisma.label.findUnique({
        where: { id: data.addLabelId },
        select: { boardId: true },
      });
      if (!label || label.boardId !== boardId) {
        throw new Error("Choose a label on this board.");
      }
      await prisma.cardLabel.createMany({
        data: data.cardIds.map((cardId) => ({
          cardId,
          labelId: data.addLabelId as string,
        })),
        skipDuplicates: true,
      });
    }

    if (data.removeLabelId) {
      await prisma.cardLabel.deleteMany({
        where: {
          cardId: { in: data.cardIds },
          labelId: data.removeLabelId,
        },
      });
    }

    await recordAudit({
      workspaceId: cards[0].board.workspaceId,
      boardId,
      actorId: user.id,
      action: "card.bulk_updated",
      entityType: "card",
      summary: `Bulk updated ${cards.length} ${cards.length === 1 ? "card" : "cards"}`,
    });
    await notifyBoard(boardId, user.id);
    return undefined;
  });
}

export async function bulkDeleteCards(
  cardIds: string[],
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.array(z.string().min(1)).min(1).max(200).parse(cardIds);
    const cards = await prisma.card.findMany({
      where: { id: { in: data } },
      select: {
        id: true,
        title: true,
        boardId: true,
        board: { select: { workspaceId: true } },
      },
    });
    if (cards.length === 0) throw new Error("No cards selected.");
    const boardIds = new Set(cards.map((card) => card.boardId));
    if (boardIds.size !== 1) {
      throw new Error("Select cards from a single board.");
    }
    const boardId = cards[0].boardId;
    const { user } = await requireBoardAccess(boardId);

    await prisma.card.deleteMany({ where: { id: { in: data } } });
    await recordAudit({
      workspaceId: cards[0].board.workspaceId,
      boardId,
      actorId: user.id,
      action: "card.bulk_deleted",
      entityType: "card",
      summary: `Bulk deleted ${cards.length} ${cards.length === 1 ? "card" : "cards"}`,
    });
    await notifyBoard(boardId, user.id);
    return undefined;
  });
}

export async function addCardDependency(input: {
  cardId: string;
  blockerId: string;
}): Promise<ActionResult<{ dependencyId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        cardId: z.string().min(1),
        blockerId: z.string().min(1),
      })
      .parse(input);
    if (data.cardId === data.blockerId) {
      throw new Error("A card cannot block itself.");
    }

    const [card, blocker] = await Promise.all([
      prisma.card.findUnique({
        where: { id: data.cardId },
        select: { id: true, title: true, boardId: true },
      }),
      prisma.card.findUnique({
        where: { id: data.blockerId },
        select: { id: true, title: true, boardId: true },
      }),
    ]);
    if (!card || !blocker) throw new Error("Card not found.");
    if (card.boardId !== blocker.boardId) {
      throw new Error("Both cards must be on the same board.");
    }
    const { user } = await requireBoardAccess(card.boardId);

    const reverse = await prisma.cardDependency.findUnique({
      where: {
        blockerId_blockedId: {
          blockerId: card.id,
          blockedId: blocker.id,
        },
      },
    });
    if (reverse) throw new Error("That would create a circular dependency.");

    const dependency = await prisma.cardDependency.create({
      data: { blockerId: blocker.id, blockedId: card.id },
    });
    await notifyBoard(card.boardId, user.id);
    return { dependencyId: dependency.id };
  });
}

export async function removeCardDependency(
  dependencyId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(dependencyId);
    const dependency = await prisma.cardDependency.findUnique({
      where: { id: data },
      select: { id: true, blocked: { select: { boardId: true } } },
    });
    if (!dependency) throw new Error("Dependency not found.");
    const { user } = await requireBoardAccess(dependency.blocked.boardId);
    await prisma.cardDependency.delete({ where: { id: dependency.id } });
    await notifyBoard(dependency.blocked.boardId, user.id);
    return undefined;
  });
}

export async function moveCardToEnd(input: {
  cardId: string;
  listId: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({ cardId: z.string().min(1), listId: z.string().min(1) })
      .parse(input);
    const card = await loadCard(data.cardId);
    const { user } = await requireBoardAccess(card.boardId);
    const list = await prisma.list.findUnique({
      where: { id: data.listId },
      select: { id: true, boardId: true, title: true },
    });
    if (!list || list.boardId !== card.boardId) {
      throw new Error("Choose a list on this board.");
    }
    await assertCardMove({
      cardId: card.id,
      targetListId: data.listId,
    });
    const [lists, stepTypes] = await Promise.all([
      prisma.list.findMany({
        where: { boardId: card.boardId, archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true, color: true },
      }),
      getBoardStepTypes(card.boardId),
    ]);
    const workflow = normalizeWorkflow(card.board.workflow, lists, stepTypes);
    const sourceNode = cardWorkflowNode(workflow, card);
    const workflowNode = workflowNodeForList(workflow, data.listId);
    const last = await prisma.card.findFirst({
      where: { listId: data.listId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const position = generateKeyBetween(last?.position ?? null, null);

    if (card.listId === data.listId) {
      await prisma.card.update({
        where: { id: card.id },
        data: { position },
      });
      await notifyBoard(card.boardId, user.id);
      return undefined;
    }
    if (sourceNode?.stepType?.behaviors.lockCards) {
      throw new Error(
        `Cards in “${sourceNode.label}” are locked from moving out. Update the step type behavior first.`,
      );
    }

    const outcome = resolveMoveCompletion(card, workflowNode);
    await prisma.$transaction(async (tx) => {
      await tx.card.update({
        where: { id: card.id },
        data: {
          listId: data.listId,
          position,
          workflowNodeId: workflowNode?.id ?? null,
          completed: outcome.completed,
          completedAt: outcome.completedAt,
          ...(outcome.dueAt !== undefined ? { dueAt: outcome.dueAt } : {}),
        },
      });
      await syncCardWorkflowAutoLabel(tx, {
        cardId: card.id,
        boardId: card.boardId,
        workflow,
        targetNode: workflowNode,
      });
    });
    const destinationId = workflowNode?.id ?? listWorkflowNodeId(data.listId);
    const destinationLabel = workflowNode?.label ?? list.title;
    const action = outcome.completing
      ? "card.completed"
      : outcome.reopening
        ? "card.reopened"
        : "card.moved";
    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action,
      entityType: "card",
      entityId: card.id,
      summary: outcome.completing
        ? `Completed “${card.title}” in “${list.title}”`
        : outcome.reopening
          ? `Reopened “${card.title}” in “${list.title}”`
          : `Moved “${card.title}” to “${list.title}”`,
      telegram: {
        moveTargetId: destinationId,
        moveTargetLabel: destinationLabel,
        moveTargetKind: workflowNode?.kind ?? "list",
        ...(outcome.completing
          ? { completionChanged: "completed" as const }
          : outcome.reopening
            ? { completionChanged: "reopened" as const }
            : {}),
      },
    });
    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}

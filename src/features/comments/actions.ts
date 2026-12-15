"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireBoardAccess } from "@/lib/auth";
import { canViewBoard } from "@/lib/board-visibility";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { notifyBoard } from "@/lib/realtime";

const bodySchema = z
  .string()
  .trim()
  .min(1, "Write a comment first.")
  .max(5_000, "Comment is too long.");

async function loadComment(commentId: string) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      authorId: true,
      body: true,
      card: {
        select: {
          id: true,
          title: true,
          boardId: true,
          board: { select: { workspaceId: true } },
        },
      },
    },
  });
  if (!comment) throw new Error("Comment not found.");
  return comment;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function addComment(input: {
  cardId: string;
  body: string;
  clientId?: string;
}): Promise<ActionResult<{ commentId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        cardId: z.string().min(1),
        body: bodySchema,
        clientId: z.string().uuid().optional(),
      })
      .parse(input);

    const card = await prisma.card.findUnique({
      where: { id: data.cardId },
      select: {
        id: true,
        title: true,
        boardId: true,
        board: {
          select: {
            workspaceId: true,
            visibility: true,
            createdById: true,
          },
        },
      },
    });
    if (!card) throw new Error("Card not found.");
    const { user } = await requireBoardAccess(card.boardId, "COMMENT");

    if (data.clientId) {
      const existing = await prisma.comment.findUnique({
        where: { clientId: data.clientId },
        select: { id: true, cardId: true },
      });
      if (existing) {
        if (existing.cardId !== card.id) {
          throw new Error("Comment idempotency key belongs to another card.");
        }
        return { commentId: existing.id };
      }
    }

    const [members, watchers] = await Promise.all([
      prisma.workspaceMember.findMany({
        where: { workspaceId: card.board.workspaceId },
        select: {
          userId: true,
          role: true,
          user: { select: { name: true } },
        },
      }),
      prisma.cardWatcher.findMany({
        where: { cardId: card.id, userId: { not: user.id } },
        select: { userId: true },
      }),
    ]);

    const mentioned = members.filter((member) => {
      if (!member.user.name) return false;
      if (
        !canViewBoard({
          userId: member.userId,
          role: member.role,
          visibility: card.board.visibility,
          createdById: card.board.createdById,
        })
      ) {
        return false;
      }
      const pattern = new RegExp(
        `(^|\\s)@${escapeRegExp(member.user.name)}(?=$|[\\s.,!?;:])`,
        "i",
      );
      return pattern.test(data.body);
    }).slice(0, 20);
    const memberRoles = new Map(
      members.map((member) => [member.userId, member.role]),
    );
    const visibleWatchers = watchers.filter((watcher) => {
      const role = memberRoles.get(watcher.userId);
      return (
        role &&
        canViewBoard({
          userId: watcher.userId,
          role,
          visibility: card.board.visibility,
          createdById: card.board.createdById,
        })
      );
    });

    const comment = await prisma.comment.create({
      data: {
        cardId: card.id,
        clientId: data.clientId ?? null,
        authorId: user.id,
        body: data.body,
        mentions: {
          create: mentioned
            .filter((member) => member.userId !== user.id)
            .map((member) => ({ userId: member.userId })),
        },
      },
    });

    const mentionedIds = new Set(
      mentioned
        .filter((member) => member.userId !== user.id)
        .map((member) => member.userId),
    );
    const actorName = user.name ?? "A teammate";

    await Promise.all([
      ...mentioned
        .filter((member) => member.userId !== user.id)
        .map((member) =>
          createNotification({
            userId: member.userId,
            actorId: user.id,
            type: "MENTION",
            title: `${actorName} mentioned you on “${card.title}”`,
            body: data.body,
            url: `/b/${card.boardId}?card=${card.id}`,
            boardId: card.boardId,
            cardId: card.id,
            commentId: comment.id,
          }),
        ),
      ...visibleWatchers
        .filter((watcher) => !mentionedIds.has(watcher.userId))
        .map((watcher) =>
          createNotification({
            userId: watcher.userId,
            actorId: user.id,
            type: "COMMENT",
            title: `${actorName} commented on “${card.title}”`,
            body: data.body,
            url: `/b/${card.boardId}?card=${card.id}`,
            boardId: card.boardId,
            cardId: card.id,
            commentId: comment.id,
          }),
        ),
      recordAudit({
        workspaceId: card.board.workspaceId,
        boardId: card.boardId,
        cardId: card.id,
        actorId: user.id,
        action: "comment.created",
        entityType: "comment",
        entityId: comment.id,
        summary: `Commented on “${card.title}”`,
      }),
      notifyBoard(card.boardId, user.id, {
        kind: "comment",
        cardId: card.id,
        delta: 1,
      }),
    ]);
    return { commentId: comment.id };
  });
}

export async function updateComment(input: {
  commentId: string;
  body: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({ commentId: z.string().min(1), body: bodySchema })
      .parse(input);
    const comment = await loadComment(data.commentId);
    const { user } = await requireBoardAccess(comment.card.boardId, "COMMENT");

    if (comment.authorId !== user.id) {
      throw new Error("You can only edit your own comments.");
    }

    await prisma.comment.update({
      where: { id: comment.id },
      data: { body: data.body },
    });
    await notifyBoard(comment.card.boardId, user.id, {
      kind: "comment",
      cardId: comment.card.id,
      delta: 0,
    });
    return undefined;
  });
}

export async function deleteComment(
  commentId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(commentId);
    const comment = await loadComment(data);
    const { user, board } = await requireBoardAccess(comment.card.boardId, "COMMENT");

    if (comment.authorId !== user.id) {
      const membership = await prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: board.workspaceId,
            userId: user.id,
          },
        },
        select: { role: true },
      });
      if (!membership || membership.role === "MEMBER") {
        throw new Error("You can only delete your own comments.");
      }
    }

    await prisma.comment.delete({ where: { id: comment.id } });
    await recordAudit({
      workspaceId: comment.card.board.workspaceId,
      boardId: comment.card.boardId,
      cardId: comment.card.id,
      actorId: user.id,
      action: "comment.deleted",
      entityType: "comment",
      entityId: comment.id,
      summary: `Deleted a comment on “${comment.card.title}”`,
    });
    await notifyBoard(comment.card.boardId, user.id, {
      kind: "comment",
      cardId: comment.card.id,
      delta: -1,
    });
    return undefined;
  });
}

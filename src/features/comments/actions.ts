"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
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
}): Promise<ActionResult<{ commentId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({ cardId: z.string().min(1), body: bodySchema })
      .parse(input);

    const card = await prisma.card.findUnique({
      where: { id: data.cardId },
      select: {
        id: true,
        title: true,
        boardId: true,
        board: { select: { workspaceId: true } },
      },
    });
    if (!card) throw new Error("Card not found.");
    const { user } = await requireBoardAccess(card.boardId);

    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId: card.board.workspaceId },
      select: { userId: true, user: { select: { name: true } } },
    });

    const mentioned = members.filter((member) => {
      if (!member.user.name) return false;
      const pattern = new RegExp(
        `(^|\\s)@${escapeRegExp(member.user.name)}(?=$|[\\s.,!?;:])`,
        "i",
      );
      return pattern.test(data.body);
    });

    const comment = await prisma.comment.create({
      data: {
        cardId: card.id,
        authorId: user.id,
        body: data.body,
        mentions: {
          create: mentioned
            .filter((member) => member.userId !== user.id)
            .map((member) => ({ userId: member.userId })),
        },
      },
    });

    await recordAudit({
      workspaceId: card.board.workspaceId,
      boardId: card.boardId,
      cardId: card.id,
      actorId: user.id,
      action: "comment.created",
      entityType: "comment",
      entityId: comment.id,
      summary: `Commented on “${card.title}”`,
    });
    await notifyBoard(card.boardId, user.id, {
      kind: "comment",
      cardId: card.id,
      delta: 1,
    });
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
    const { user } = await requireBoardAccess(comment.card.boardId);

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
    const { user, board } = await requireBoardAccess(comment.card.boardId);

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

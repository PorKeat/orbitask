"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireBoardAccess, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  createInviteToken,
  hashInviteToken,
  inviteExpiryDate,
  isInviteUsable,
} from "@/lib/invites";
import { notifyBoard } from "@/lib/realtime";
import type { BoardRole } from "@prisma/client";

const boardRoleSchema = z.enum(["VIEWER", "COMMENTER", "EDITOR"]);

const createInviteSchema = z.object({
  boardId: z.string().min(1),
  role: boardRoleSchema,
});

export type BoardCollaborator = {
  id: string;
  role: BoardRole;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
  };
};

export type BoardPendingInvite = {
  id: string;
  role: BoardRole;
  email: string | null;
  inviteeName: string | null;
  expiresAt: string;
  createdAt: string;
  createdBy: { name: string | null };
};

export async function getBoardSharing(boardId: string): Promise<
  ActionResult<{
    collaborators: BoardCollaborator[];
    invites: BoardPendingInvite[];
  }>
> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(boardId);
    const { board } = await requireBoardAccess(data, "ADMIN");

    const [members, invites] = await Promise.all([
      prisma.boardMember.findMany({
        where: {
          boardId: data,
          user: {
            memberships: { none: { workspaceId: board.workspaceId } },
          },
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          createdAt: true,
          user: {
            select: { id: true, name: true, email: true, image: true },
          },
        },
      }),
      prisma.boardInvite.findMany({
        where: {
          boardId: data,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          role: true,
          email: true,
          inviteeName: true,
          expiresAt: true,
          createdAt: true,
          createdBy: { select: { name: true } },
        },
      }),
    ]);

    return {
      collaborators: members.map((member) => ({
        ...member,
        createdAt: member.createdAt.toISOString(),
      })),
      invites: invites.map((invite) => ({
        ...invite,
        expiresAt: invite.expiresAt.toISOString(),
        createdAt: invite.createdAt.toISOString(),
      })),
    };
  });
}

export async function createBoardInvite(input: {
  boardId: string;
  role: BoardRole;
}): Promise<
  ActionResult<{
    url: string;
    role: BoardRole;
    expiresAt: string;
  }>
> {
  return safeAction(async () => {
    const data = createInviteSchema.parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    const { token, tokenHash } = createInviteToken();
    const expiresAt = inviteExpiryDate();

    await prisma.boardInvite.create({
      data: {
        boardId: data.boardId,
        role: data.role,
        tokenHash,
        createdById: user.id,
        expiresAt,
      },
    });

    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: data.boardId,
      actorId: user.id,
      action: "board.invite_created",
      entityType: "board",
      entityId: data.boardId,
      summary: `Created a ${data.role.toLowerCase()} board invite`,
    });
    await notifyBoard(data.boardId, user.id);

    return {
      url: `/board-invite/${token}`,
      role: data.role,
      expiresAt: expiresAt.toISOString(),
    };
  });
}

export async function revokeBoardInvite(
  inviteId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(inviteId);
    const invite = await prisma.boardInvite.findUnique({
      where: { id: data },
      select: { id: true, boardId: true, role: true },
    });
    if (!invite) throw new Error("Board invite not found.");
    const { user } = await requireBoardAccess(invite.boardId, "ADMIN");

    await prisma.boardInvite.delete({ where: { id: invite.id } });
    const board = await prisma.board.findUnique({
      where: { id: invite.boardId },
      select: { workspaceId: true },
    });
    if (board) {
      await recordAudit({
        workspaceId: board.workspaceId,
        boardId: invite.boardId,
        actorId: user.id,
        action: "board.invite_revoked",
        entityType: "board",
        entityId: invite.boardId,
        summary: "Revoked a board invite",
      });
    }
    await notifyBoard(invite.boardId, user.id);
    revalidatePath(`/b/${invite.boardId}`);
    return undefined;
  });
}

export async function removeBoardMember(input: {
  boardId: string;
  userId: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z
      .object({ boardId: z.string().min(1), userId: z.string().min(1) })
      .parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    await prisma.boardMember.deleteMany({
      where: { boardId: data.boardId, userId: data.userId },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: data.boardId,
      actorId: user.id,
      action: "board.member_removed",
      entityType: "board",
      entityId: data.boardId,
      summary: "Removed a board collaborator",
    });
    await notifyBoard(data.boardId, user.id);
    revalidatePath(`/b/${data.boardId}`);
    return undefined;
  });
}

export async function acceptBoardInvite(
  token: string,
): Promise<ActionResult<{ boardId: string }>> {
  return safeAction(async () => {
    const rawToken = z.string().min(1).parse(token);
    const user = await requireUser();
    const tokenHash = hashInviteToken(rawToken);

    const invite = await prisma.$transaction(async (tx) => {
      const found = await tx.boardInvite.findUnique({
        where: { tokenHash },
        include: {
          board: { select: { id: true, workspaceId: true } },
        },
      });
      if (!found || !isInviteUsable(found)) {
        throw new Error("This board invite is invalid, used, or expired.");
      }
      if (
        found.email &&
        (!user.email ||
          found.email.toLowerCase() !== user.email.toLowerCase())
      ) {
        throw new Error("This board invite is for a different account.");
      }

      const claimed = await tx.boardInvite.updateMany({
        where: { id: found.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new Error("This board invite has already been used.");
      }

      await tx.boardMember.upsert({
        where: {
          boardId_userId: { boardId: found.boardId, userId: user.id },
        },
        create: {
          boardId: found.boardId,
          userId: user.id,
          role: found.role,
        },
        update: { role: found.role },
      });

      return found;
    });

    await recordAudit({
      workspaceId: invite.board.workspaceId,
      boardId: invite.boardId,
      actorId: user.id,
      action: "board.member_added",
      entityType: "board",
      entityId: invite.boardId,
      summary: `Joined the board as ${invite.role.toLowerCase()}`,
    });
    await notifyBoard(invite.boardId, user.id);
    revalidatePath(`/b/${invite.boardId}`);
    return { boardId: invite.boardId };
  });
}

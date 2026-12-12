import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";

import { auth } from "@/auth";
import { canManageBoard, canViewBoard } from "@/lib/board-visibility";
import { prisma } from "@/lib/db";
import { hasMinimumRole } from "@/lib/permissions";

export const getCurrentUser = cache(async () => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  return prisma.user.findUnique({ where: { id: userId } });
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireWorkspaceAccess(
  workspaceId: string,
  minimum: Role = "MEMBER",
) {
  const user = await requireUser();
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: user.id } },
    include: { workspace: true },
  });

  if (!membership || !hasMinimumRole(membership.role, minimum)) {
    throw new Error("You do not have access to this workspace.");
  }

  return { user, membership, workspace: membership.workspace };
}

export async function getBoardAccess(userId: string, boardId: string) {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: {
      id: true,
      workspaceId: true,
      coverImagePath: true,
      visibility: true,
      createdById: true,
    },
  });
  if (!board) return null;
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: board.workspaceId,
        userId,
      },
    },
  });
  if (!membership) return null;
  if (
    !canViewBoard({
      userId,
      role: membership.role,
      visibility: board.visibility,
      createdById: board.createdById,
    })
  ) {
    return null;
  }
  return { board, membership };
}

export async function requireBoardAccess(
  boardId: string,
  minimum: Role = "MEMBER",
) {
  const user = await requireUser();
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: { workspace: true },
  });

  if (!board) throw new Error("Board not found.");

  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: board.workspaceId,
        userId: user.id,
      },
    },
  });

  if (!membership) {
    throw new Error("You do not have access to this board.");
  }

  const visibility = {
    userId: user.id,
    role: membership.role,
    visibility: board.visibility,
    createdById: board.createdById,
  };

  if (!canViewBoard(visibility)) {
    throw new Error("You do not have access to this board.");
  }

  if (minimum === "ADMIN" && !canManageBoard(visibility)) {
    throw new Error("You do not have access to this board.");
  }

  if (minimum === "OWNER" && membership.role !== "OWNER") {
    throw new Error("You do not have access to this board.");
  }

  return { user, board, membership };
}

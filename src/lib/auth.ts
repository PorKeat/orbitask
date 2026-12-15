import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";

import { auth } from "@/auth";
import {
  boardRoleAccessLevel,
  hasBoardAccess,
  maxBoardAccessLevel,
  type BoardAccessLevel,
} from "@/lib/board-roles";
import { canViewBoard } from "@/lib/board-visibility";
import { prisma } from "@/lib/db";
import { hasMinimumRole } from "@/lib/permissions";

export const getCurrentUser = cache(async () => {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return null;
  // The database session already joined the user row. Avoid a second query on
  // every page render and server action just to read these four fields.
  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email ?? null,
    image: user.image ?? null,
  };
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

function getBoardMembership(userId: string, boardId: string) {
  return prisma.workspaceMember.findFirst({
    where: {
      userId,
      workspace: { boards: { some: { id: boardId } } },
    },
  });
}

export async function getBoardAccess(userId: string, boardId: string) {
  const [board, membership, boardMember] = await Promise.all([
    prisma.board.findUnique({
      where: { id: boardId },
      select: {
        id: true,
        name: true,
        workspaceId: true,
        coverImagePath: true,
        logoImagePath: true,
        visibility: true,
        createdById: true,
      },
    }),
    getBoardMembership(userId, boardId),
    prisma.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId } },
      select: { role: true },
    }),
  ]);
  if (!board) return null;

  const workspaceLevel: BoardAccessLevel | null =
    membership &&
    canViewBoard({
      userId,
      role: membership.role,
      visibility: board.visibility,
      createdById: board.createdById,
    })
      ? membership.role === "ADMIN" || membership.role === "OWNER"
        ? "MANAGE"
        : "EDIT"
      : null;
  const boardLevel = boardMember
    ? boardRoleAccessLevel(boardMember.role)
    : null;
  // Public boards are readable by any signed-in user who has the link,
  // without giving them workspace or edit access.
  const publicLevel: BoardAccessLevel | null =
    board.visibility === "PUBLIC" ? "VIEW" : null;
  const accessLevel = maxBoardAccessLevel(
    maxBoardAccessLevel(workspaceLevel, boardLevel),
    publicLevel,
  );
  if (!accessLevel) return null;

  return { board, membership, boardMember, accessLevel };
}

export type BoardAccessRequirement = Role | BoardAccessLevel;

export async function requireBoardAccess(
  boardId: string,
  minimum: BoardAccessRequirement = "EDIT",
) {
  const user = await requireUser();
  const [board, membership, boardMember] = await Promise.all([
    prisma.board.findUnique({
      where: { id: boardId },
      include: { workspace: true },
    }),
    getBoardMembership(user.id, boardId),
    prisma.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId: user.id } },
      select: { role: true },
    }),
  ]);

  if (!board) throw new Error("Board not found.");

  const workspaceLevel: BoardAccessLevel | null =
    membership &&
    canViewBoard({
      userId: user.id,
      role: membership.role,
      visibility: board.visibility,
      createdById: board.createdById,
    })
      ? membership.role === "ADMIN" || membership.role === "OWNER"
        ? "MANAGE"
        : "EDIT"
      : null;
  const boardLevel = boardMember
    ? boardRoleAccessLevel(boardMember.role)
    : null;
  const publicLevel: BoardAccessLevel | null =
    board.visibility === "PUBLIC" ? "VIEW" : null;
  const accessLevel = maxBoardAccessLevel(
    maxBoardAccessLevel(workspaceLevel, boardLevel),
    publicLevel,
  );

  if (!accessLevel) {
    throw new Error("You do not have access to this board.");
  }

  if (minimum === "ADMIN" || minimum === "OWNER") {
    if (!membership || !hasMinimumRole(membership.role, minimum)) {
      throw new Error("You do not have access to this board.");
    }
  } else if (
    !hasBoardAccess(accessLevel, minimum === "MEMBER" ? "EDIT" : minimum)
  ) {
    throw new Error("You do not have access to this board.");
  }

  return { user, board, membership, boardMember, accessLevel };
}

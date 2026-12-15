import "server-only";

import type { BoardVisibility, Prisma, Role } from "@prisma/client";

/**
 * Boards a user may discover in lists, search, and activity.
 *
 * Workspace members can discover workspace/public boards and private boards
 * they created or administer. Board-only collaborators only discover boards
 * they were explicitly added to.
 */
export function boardVisibilityWhere(userId: string): Prisma.BoardWhereInput {
  return {
    OR: [
      {
        workspace: {
          members: {
            some: { userId, role: { in: ["OWNER", "ADMIN", "MEMBER"] } },
          },
        },
        OR: [
          { visibility: { in: ["WORKSPACE", "PUBLIC"] } },
          { visibility: "PRIVATE", createdById: userId },
          {
            visibility: "PRIVATE",
            workspace: {
              members: {
                some: { userId, role: { in: ["ADMIN", "OWNER"] } },
              },
            },
          },
        ],
      },
      { members: { some: { userId } } },
    ],
  };
}

/** Boards a user can open by link in recent/favorite lists. */
export function accessibleBoardWhere(userId: string): Prisma.BoardWhereInput {
  return {
    OR: [boardVisibilityWhere(userId), { visibility: "PUBLIC" }],
  };
}

export function canViewBoard({
  userId,
  role,
  visibility,
  createdById,
}: {
  userId: string;
  role: Role;
  visibility: BoardVisibility;
  createdById: string | null;
}) {
  if (visibility !== "PRIVATE") return true;
  return (
    createdById === userId || role === "ADMIN" || role === "OWNER"
  );
}

export function canManageBoard({
  userId,
  role,
  visibility,
  createdById,
}: {
  userId: string;
  role: Role;
  visibility: BoardVisibility;
  createdById: string | null;
}) {
  if (role === "ADMIN" || role === "OWNER") return true;
  return visibility === "PRIVATE" && createdById === userId;
}

import "server-only";

import type { BoardVisibility, Prisma, Role } from "@prisma/client";

/**
 * Boards a user may discover in lists, search, and activity.
 *
 * Workspace and public boards are visible to every workspace member. Private
 * boards are visible only to their creator and workspace admins/owners.
 */
export function boardVisibilityWhere(userId: string): Prisma.BoardWhereInput {
  return {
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

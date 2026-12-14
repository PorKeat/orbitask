import type { BoardRole } from "@prisma/client";

export const BOARD_ROLE_OPTIONS = [
  {
    value: "VIEWER",
    label: "Viewer",
    description:
      "Open the board and read cards, comments, and files. No edits.",
  },
  {
    value: "COMMENTER",
    label: "Commenter",
    description:
      "Everything a Viewer can do, plus add comments. No card edits.",
  },
  {
    value: "EDITOR",
    label: "Editor",
    description:
      "Create and edit cards, lists, and checklists. No board settings or member management.",
  },
] as const satisfies ReadonlyArray<{
  value: BoardRole;
  label: string;
  description: string;
}>;

export function boardRoleLabel(role: BoardRole) {
  return (
    BOARD_ROLE_OPTIONS.find((option) => option.value === role)?.label ??
    "Viewer"
  );
}

export type BoardAccessLevel = "VIEW" | "COMMENT" | "EDIT" | "MANAGE";

const ACCESS_RANK: Record<BoardAccessLevel, number> = {
  VIEW: 1,
  COMMENT: 2,
  EDIT: 3,
  MANAGE: 4,
};

export function boardRoleAccessLevel(role: BoardRole): BoardAccessLevel {
  if (role === "EDITOR") return "EDIT";
  if (role === "COMMENTER") return "COMMENT";
  return "VIEW";
}

export function hasBoardAccess(
  level: BoardAccessLevel | null | undefined,
  minimum: BoardAccessLevel,
) {
  return Boolean(level && ACCESS_RANK[level] >= ACCESS_RANK[minimum]);
}

export function maxBoardAccessLevel(
  a: BoardAccessLevel | null,
  b: BoardAccessLevel | null,
): BoardAccessLevel | null {
  if (!a) return b;
  if (!b) return a;
  return ACCESS_RANK[a] >= ACCESS_RANK[b] ? a : b;
}

/** A view-only public link is not a signed-in board role. */
export function boardRoleFromInviteRole(role: BoardRole) {
  return boardRoleAccessLevel(role);
}

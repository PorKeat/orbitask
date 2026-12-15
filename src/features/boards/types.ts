import type { BoardData } from "@/lib/queries";

export type BoardList = BoardData["lists"][number];
export type BoardCard = BoardList["cards"][number];
export type BoardMember = BoardData["workspace"]["members"][number];
export type BoardLabel = BoardData["labels"][number];
export type BoardStepType = BoardData["stepTypes"][number];
export type BoardSprint = BoardData["sprints"][number];
export type BoardMilestone = BoardData["milestones"][number];

export const BOARD_VIEW_MODES = [
  "board",
  "backlog",
  "table",
  "calendar",
  "timeline",
  "dashboard",
  "map",
] as const;

export type BoardViewMode = (typeof BOARD_VIEW_MODES)[number];

export function parseBoardView(value: string | undefined): BoardViewMode {
  return BOARD_VIEW_MODES.includes(value as BoardViewMode)
    ? (value as BoardViewMode)
    : "board";
}

export type CardComment = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string | null; image: string | null };
  mentions: Array<{ user: { id: string; name: string | null } }>;
};

export type CardActivity = {
  id: string;
  summary: string;
  createdAt: string;
  actor: { id: string; name: string | null; image: string | null } | null;
};

export type BoardCommentEvent = {
  boardId: string;
  cardId: string;
  delta: number;
  actorId: string;
};

export type CardDetails = {
  comments: CardComment[];
  activity: CardActivity[];
  dependencies: {
    blockers: Array<{
      id: string;
      blocker: { id: string; title: string };
    }>;
    blocking: Array<{
      id: string;
      blocked: { id: string; title: string };
    }>;
  } | null;
};

export type PresenceUser = {
  id: string;
  name: string | null;
  image: string | null;
};

export type BoardFilters = {
  labelIds: string[];
  memberIds: string[];
  listIds: string[];
  priorities: string[];
  sprint: "all" | "backlog" | string;
  due: "any" | "overdue" | "week";
  completed: "all" | "open" | "done";
};

export function emptyFilters({
  showCompleted = true,
}: {
  showCompleted?: boolean;
} = {}): BoardFilters {
  return {
    labelIds: [],
    memberIds: [],
    listIds: [],
    priorities: [],
    sprint: "all",
    due: "any",
    completed: showCompleted ? "all" : "open",
  };
}

export function activeFilterCount(filters: BoardFilters) {
  return (
    (filters.labelIds.length ? 1 : 0) +
    (filters.memberIds.length ? 1 : 0) +
    (filters.listIds.length ? 1 : 0) +
    (filters.priorities.length ? 1 : 0) +
    (filters.sprint !== "all" ? 1 : 0) +
    (filters.due !== "any" ? 1 : 0) +
    (filters.completed !== "all" ? 1 : 0)
  );
}

export function applyFilters(cards: BoardCard[], filters: BoardFilters) {
  const now = Date.now();
  const week = now + 7 * 24 * 60 * 60 * 1000;

  return cards.filter((card) => {
    if (filters.labelIds.length > 0) {
      const matches = card.labels.some((entry) =>
        filters.labelIds.includes(entry.labelId),
      );
      if (!matches) return false;
    }

    if (filters.memberIds.length > 0) {
      const matches = card.members.some((entry) =>
        filters.memberIds.includes(entry.userId),
      );
      if (!matches) return false;
    }

    if (filters.listIds.length > 0 && !filters.listIds.includes(card.listId)) {
      return false;
    }

    if (
      filters.priorities.length > 0 &&
      !filters.priorities.includes(card.priority)
    ) {
      return false;
    }

    if (filters.sprint !== "all") {
      if (filters.sprint === "backlog") {
        if (card.sprintId) return false;
      } else if (card.sprintId !== filters.sprint) {
        return false;
      }
    }

    if (filters.completed === "open" && card.completed) return false;
    if (filters.completed === "done" && !card.completed) return false;

    if (filters.due !== "any") {
      if (!card.dueAt) return false;
      const due = new Date(card.dueAt).getTime();
      if (filters.due === "overdue" && (due >= now || card.completed)) {
        return false;
      }
      if (filters.due === "week" && (due < now || due > week)) {
        return false;
      }
    }

    return true;
  });
}

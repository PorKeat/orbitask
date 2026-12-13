import type { BoardCard } from "@/features/boards/types";

export type ListSortMode = "MANUAL" | "DUE" | "PRIORITY" | "CREATED";

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  NONE: 1,
};

export function sortCardsForList(
  cards: BoardCard[],
  mode: ListSortMode | string,
) {
  if (mode === "MANUAL") return cards;

  const sorted = [...cards];
  if (mode === "DUE") {
    sorted.sort((a, b) => {
      const aTime = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
      const bTime = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
      return aTime - bTime;
    });
  } else if (mode === "PRIORITY") {
    sorted.sort(
      (a, b) =>
        (PRIORITY_RANK[b.priority] ?? 1) - (PRIORITY_RANK[a.priority] ?? 1),
    );
  } else if (mode === "CREATED") {
    sorted.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
  return sorted;
}

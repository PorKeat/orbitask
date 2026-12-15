import { describe, expect, it } from "vitest";

import {
  activeFilterCount,
  applyFilters,
  emptyFilters,
  type BoardCard,
} from "@/features/boards/types";

function card(overrides: {
  id: string;
  listId?: string;
  labelId?: string;
  userId?: string;
  completed?: boolean;
  dueAt?: Date | null;
  priority?: string;
}) {
  return {
    id: overrides.id,
    listId: overrides.listId ?? "todo",
    completed: overrides.completed ?? false,
    dueAt: overrides.dueAt ?? null,
    priority: overrides.priority ?? "NONE",
    labels: overrides.labelId ? [{ labelId: overrides.labelId }] : [],
    members: overrides.userId ? [{ userId: overrides.userId }] : [],
  } as unknown as BoardCard;
}

describe("board filters", () => {
  const cards = [
    card({ id: "a", labelId: "design", userId: "alice", priority: "HIGH" }),
    card({
      id: "b",
      labelId: "bug",
      userId: "bob",
      completed: true,
      priority: "LOW",
    }),
    card({
      id: "c",
      labelId: "design",
      userId: "bob",
      dueAt: new Date(Date.now() - 60_000),
    }),
    card({
      id: "d",
      userId: "alice",
      dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    }),
  ];

  it("starts with no active filters", () => {
    const filters = emptyFilters();
    expect(activeFilterCount(filters)).toBe(0);
    expect(applyFilters(cards, filters)).toHaveLength(4);
  });

  it("filters by label", () => {
    const filters = { ...emptyFilters(), labelIds: ["design"] };
    expect(applyFilters(cards, filters).map((entry) => entry.id)).toEqual([
      "a",
      "c",
    ]);
    expect(activeFilterCount(filters)).toBe(1);
  });

  it("filters by member", () => {
    const filters = { ...emptyFilters(), memberIds: ["bob"] };
    expect(applyFilters(cards, filters).map((entry) => entry.id)).toEqual([
      "b",
      "c",
    ]);
  });

  it("filters by list", () => {
    const byList = [
      { ...cards[0], listId: "todo" },
      { ...cards[1], listId: "done" },
    ] as BoardCard[];
    const filters = { ...emptyFilters(), listIds: ["done"] };
    expect(applyFilters(byList, filters).map((entry) => entry.id)).toEqual([
      "b",
    ]);
    expect(activeFilterCount(filters)).toBe(1);
  });

  it("filters by priority", () => {
    const filters = { ...emptyFilters(), priorities: ["HIGH"] };
    expect(applyFilters(cards, filters).map((entry) => entry.id)).toEqual([
      "a",
    ]);
    expect(activeFilterCount(filters)).toBe(1);
  });

  it("filters completed and open cards", () => {
    expect(
      applyFilters(cards, { ...emptyFilters(), completed: "done" }).map(
        (entry) => entry.id,
      ),
    ).toEqual(["b"]);
    expect(
      applyFilters(cards, { ...emptyFilters(), completed: "open" }).map(
        (entry) => entry.id,
      ),
    ).toEqual(["a", "c", "d"]);
  });

  it("filters overdue and upcoming due dates", () => {
    expect(
      applyFilters(cards, { ...emptyFilters(), due: "overdue" }).map(
        (entry) => entry.id,
      ),
    ).toEqual(["c"]);
    expect(
      applyFilters(cards, { ...emptyFilters(), due: "week" }).map(
        (entry) => entry.id,
      ),
    ).toEqual(["d"]);
  });

  it("combines filters", () => {
    const filters = {
      ...emptyFilters(),
      labelIds: ["design"],
      memberIds: ["alice"],
    };
    expect(applyFilters(cards, filters).map((entry) => entry.id)).toEqual(["a"]);
    expect(activeFilterCount(filters)).toBe(2);
  });
});

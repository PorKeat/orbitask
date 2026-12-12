import "server-only";

import { prisma } from "@/lib/db";
import { methodologyProfile } from "@/lib/methodology";

async function getMoveContext(boardId: string, targetListId: string) {
  const [board, targetList, lists] = await Promise.all([
    prisma.board.findUnique({
      where: { id: boardId },
      select: { methodology: true },
    }),
    prisma.list.findUnique({
      where: { id: targetListId },
      select: { id: true, boardId: true, title: true, wipLimit: true },
    }),
    prisma.list.findMany({
      where: { boardId },
      orderBy: { position: "asc" },
      select: { id: true },
    }),
  ]);

  if (!board || !targetList || targetList.boardId !== boardId) {
    throw new Error("Choose a list on this board.");
  }

  const profile = methodologyProfile(board.methodology);
  const targetIndex = lists.findIndex((list) => list.id === targetListId);

  return { profile, targetList, targetIndex, lists };
}

async function assertWipLimit(
  targetList: { id: string; title: string; wipLimit: number | null },
  incomingCount: number,
) {
  if (
    !targetList.wipLimit ||
    targetList.wipLimit <= 0 ||
    incomingCount <= 0
  ) {
    return;
  }

  const existing = await prisma.card.count({
    where: { listId: targetList.id },
  });

  if (existing + incomingCount > targetList.wipLimit) {
    throw new Error(
      `${targetList.title} is at its WIP limit (${targetList.wipLimit}). Move a card out before adding another.`,
    );
  }
}

export async function assertCardMove({
  cardId,
  targetListId,
}: {
  cardId: string;
  targetListId: string;
}) {
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: {
      id: true,
      boardId: true,
      listId: true,
      title: true,
      acceptanceCriteria: true,
      milestoneId: true,
    },
  });
  if (!card) throw new Error("Card not found.");
  if (card.listId === targetListId) return;

  const { profile, targetList, targetIndex, lists } = await getMoveContext(
    card.boardId,
    targetListId,
  );
  await assertWipLimit(targetList, 1);

  const sourceIndex = lists.findIndex((list) => list.id === card.listId);
  if (targetIndex <= sourceIndex || targetIndex < profile.activeListIndex) {
    return;
  }

  if (profile.features.dependencies) {
    const blockers = await prisma.cardDependency.findMany({
      where: {
        blockedId: card.id,
        blocker: { completed: false },
      },
      select: { blocker: { select: { title: true } } },
    });
    if (blockers.length > 0) {
      throw new Error(
        `Blocked by ${blockers
          .map((entry) => `“${entry.blocker.title}”`)
          .join(", ")}. Complete blockers before moving this card.`,
      );
    }
  }

  if (
    profile.features.acceptanceCriteria &&
    !card.acceptanceCriteria?.trim()
  ) {
    throw new Error(
      "Add acceptance criteria before moving this story into active work.",
    );
  }

  if (profile.features.milestoneLink && !card.milestoneId) {
    throw new Error(
      "Link this task to a milestone before moving it into active work.",
    );
  }
}

export async function assertBulkMove({
  boardId,
  cardIds,
  targetListId,
}: {
  boardId: string;
  cardIds: string[];
  targetListId: string;
}) {
  const { profile, targetList, targetIndex, lists } = await getMoveContext(
    boardId,
    targetListId,
  );

  const cards = await prisma.card.findMany({
    where: { id: { in: cardIds } },
    select: {
      id: true,
      listId: true,
      acceptanceCriteria: true,
      milestoneId: true,
    },
  });
  await assertWipLimit(
    targetList,
    cards.filter((card) => card.listId !== targetList.id).length,
  );

  const movingForward = cards.filter(
    (card) =>
      targetIndex > lists.findIndex((list) => list.id === card.listId),
  );
  if (
    targetIndex < profile.activeListIndex ||
    movingForward.length === 0
  ) {
    return;
  }

  if (profile.features.dependencies) {
    const blocked = await prisma.cardDependency.findMany({
      where: {
        blockedId: { in: movingForward.map((card) => card.id) },
        blocker: { completed: false },
      },
      select: { blocker: { select: { title: true } } },
    });
    if (blocked.length > 0) {
      const titles = [...new Set(blocked.map((entry) => entry.blocker.title))];
      throw new Error(
        `Some selected cards are blocked by ${titles.slice(0, 3).join(", ")}. Complete blockers first.`,
      );
    }
  }

  if (profile.features.acceptanceCriteria) {
    const missing = movingForward.filter(
      (card) => !card.acceptanceCriteria?.trim(),
    );
    if (missing.length > 0) {
      throw new Error(
        `Add acceptance criteria to ${missing.length} selected ${missing.length === 1 ? "story" : "stories"} before moving them into active work.`,
      );
    }
  }

  if (profile.features.milestoneLink) {
    const missing = movingForward.filter((card) => !card.milestoneId);
    if (missing.length > 0) {
      throw new Error(
        `Link ${missing.length} selected ${missing.length === 1 ? "task" : "tasks"} to a milestone first.`,
      );
    }
  }
}

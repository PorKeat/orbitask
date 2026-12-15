import "server-only";

import { prisma } from "@/lib/db";

export async function getBoardStepTypes(boardId: string) {
  return prisma.boardStepType.findMany({
    where: { boardId },
    select: {
      id: true,
      name: true,
      description: true,
      icon: true,
      color: true,
      behaviors: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

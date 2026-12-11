import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return Response.json({ boards: [], cards: [] });
  }

  const [boards, cards] = await Promise.all([
    prisma.board.findMany({
      where: {
        workspace: { members: { some: { userId } } },
        name: { contains: query, mode: "insensitive" },
      },
      take: 5,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        coverPreset: true,
        coverType: true,
        workspace: { select: { id: true, name: true } },
      },
    }),
    prisma.card.findMany({
      where: {
        board: { workspace: { members: { some: { userId } } } },
        OR: [
          { title: { contains: query, mode: "insensitive" } },
          { description: { contains: query, mode: "insensitive" } },
        ],
      },
      take: 8,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        board: { select: { id: true, name: true } },
      },
    }),
  ]);

  return Response.json({ boards, cards });
}

import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { boardVisibilityWhere } from "@/lib/board-visibility";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return Response.json({ boards: [], cards: [], comments: [], files: [] });
  }

  const [boards, cards, comments, files] = await Promise.all([
    prisma.board.findMany({
      where: {
        workspace: { members: { some: { userId } } },
        archivedAt: null,
        ...boardVisibilityWhere(userId),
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
        board: {
          archivedAt: null,
          workspace: { members: { some: { userId } } },
          ...boardVisibilityWhere(userId),
        },
        archivedAt: null,
        list: { archivedAt: null },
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
    prisma.comment.findMany({
      where: {
        body: { contains: query, mode: "insensitive" },
        card: {
          archivedAt: null,
          board: {
            archivedAt: null,
            workspace: { members: { some: { userId } } },
            ...boardVisibilityWhere(userId),
          },
          list: { archivedAt: null },
        },
      },
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        body: true,
        author: { select: { name: true } },
        card: {
          select: {
            id: true,
            title: true,
            board: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.attachment.findMany({
      where: {
        fileName: { contains: query, mode: "insensitive" },
        card: {
          archivedAt: null,
          board: {
            archivedAt: null,
            workspace: { members: { some: { userId } } },
            ...boardVisibilityWhere(userId),
          },
          list: { archivedAt: null },
        },
      },
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fileName: true,
        card: {
          select: {
            id: true,
            title: true,
            board: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  return Response.json({ boards, cards, comments, files });
}

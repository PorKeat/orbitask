import { promises as fs } from "node:fs";
import path from "node:path";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const uploadRoot = path.join(process.cwd(), "uploads");

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ boardId: string }> },
) {
  const { boardId } = await params;
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: {
      coverImagePath: true,
      visibility: true,
      archivedAt: true,
    },
  });
  if (!board?.coverImagePath) return new Response("Not found", { status: 404 });

  const isPublic = board.visibility === "PUBLIC" && !board.archivedAt;
  if (!isPublic) {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return new Response("Unauthorized", { status: 401 });

    const access = await getBoardAccess(userId, boardId);
    if (!access) return new Response("Forbidden", { status: 403 });
  }

  const resolved = path.resolve(uploadRoot, board.coverImagePath);
  if (!resolved.startsWith(uploadRoot + path.sep)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const data = await fs.readFile(resolved);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": isPublic
          ? "public, max-age=3600"
          : "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

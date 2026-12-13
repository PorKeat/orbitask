import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getObject, isMissingObject } from "@/lib/storage";

export const runtime = "nodejs";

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

  try {
    const object = await getObject(board.coverImagePath);
    return new Response(new Uint8Array(object.bytes), {
      headers: {
        "Content-Type": object.contentType,
        "Cache-Control": isPublic
          ? "public, max-age=3600"
          : "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (isMissingObject(error)) {
      return new Response("Not found", { status: 404 });
    }
    console.error("Board cover fetch failed", error);
    return new Response("Storage unavailable", { status: 500 });
  }
}

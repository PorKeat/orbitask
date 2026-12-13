import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getObject, isMissingObject } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const attachment = await prisma.attachment.findUnique({
    where: { id },
    include: { card: { select: { boardId: true } } },
  });
  if (!attachment) return new Response("Not found", { status: 404 });

  const access = await getBoardAccess(userId, attachment.card.boardId);
  if (!access) return new Response("Forbidden", { status: 403 });

  const wantsThumb = request.nextUrl.searchParams.get("thumb") === "1";
  const key = wantsThumb
    ? (attachment.thumbnailKey ?? attachment.storageKey)
    : attachment.storageKey;

  try {
    const object = await getObject(key);
    return new Response(new Uint8Array(object.bytes), {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(object.bytes.byteLength),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="${encodeURIComponent(attachment.fileName)}"`,
      },
    });
  } catch (error) {
    if (isMissingObject(error)) {
      return new Response("Not found", { status: 404 });
    }
    console.error("Attachment fetch failed", error);
    return new Response("Storage unavailable", { status: 500 });
  }
}

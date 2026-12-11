import { promises as fs } from "node:fs";
import path from "node:path";

import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const uploadRoot = path.join(process.cwd(), "uploads");

function safeJoin(key: string) {
  const resolved = path.resolve(uploadRoot, key);
  if (!resolved.startsWith(uploadRoot + path.sep)) return null;
  return resolved;
}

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
  const filePath = safeJoin(key);
  if (!filePath) return new Response("Not found", { status: 404 });

  try {
    const data = await fs.readFile(filePath);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(data.byteLength),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="${encodeURIComponent(attachment.fileName)}"`,
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { fileTypeFromBuffer } from "file-type";
import { NextRequest } from "next/server";
import sharp from "sharp";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasMinimumRole } from "@/lib/permissions";
import { notifyBoard } from "@/lib/realtime";

export const runtime = "nodejs";

const MAX_BYTES = 15 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ALLOWED_TYPES = new Set([...IMAGE_TYPES, "application/pdf"]);

const uploadRoot = path.join(process.cwd(), "uploads");

function safeFileName(name: string) {
  return name.replace(/[^\w.\-() ]+/g, "_").slice(0, 180) || "file";
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  const boardId = form.get("boardId");
  const cardId = form.get("cardId");
  const kind = form.get("kind") === "cover" ? "cover" : "attachment";

  if (!(file instanceof File) || typeof boardId !== "string") {
    return Response.json({ error: "Missing file or board." }, { status: 400 });
  }
  if (!file.size || file.size > MAX_BYTES) {
    return Response.json({ error: "Files must be 15 MB or smaller." }, { status: 400 });
  }

  const access = await getBoardAccess(userId, boardId);
  if (!access) {
    return Response.json({ error: "You do not have access to this board." }, { status: 403 });
  }
  if (kind === "cover" && !hasMinimumRole(access.membership.role, "ADMIN")) {
    return Response.json({ error: "Only admins can change the board cover." }, { status: 403 });
  }

  let card:
    | {
        id: string;
        boardId: string;
      }
    | null = null;
  if (kind === "attachment") {
    if (typeof cardId !== "string") {
      return Response.json({ error: "Missing card." }, { status: 400 });
    }
    card = await prisma.card.findUnique({
      where: { id: cardId },
      select: { id: true, boardId: true },
    });
    if (!card || card.boardId !== boardId) {
      return Response.json({ error: "Card not found on this board." }, { status: 404 });
    }
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_TYPES.has(detected.mime)) {
    return Response.json(
      { error: "Only PNG, JPG, WebP, GIF, or PDF files are allowed." },
      { status: 415 },
    );
  }

  const folder = path.join(uploadRoot, "boards", boardId);
  await fs.mkdir(folder, { recursive: true });
  const uuid = randomUUID();

  if (kind === "cover") {
    const output = await sharp(buffer)
      .rotate()
      .resize({ width: 2200, height: 1400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    const key = `boards/${boardId}/cover-${uuid}.webp`;
    await fs.writeFile(path.join(uploadRoot, key), output);
    await prisma.board.update({
      where: { id: boardId },
      data: { coverType: "IMAGE", coverImagePath: key },
    });
    await notifyBoard(boardId, userId);
    return Response.json({ ok: true });
  }

  if (!card) {
    return Response.json({ error: "Missing card." }, { status: 400 });
  }

  let storageKey: string;
  let thumbnailKey: string | null = null;
  let mimeType: string;
  let width: number | null = null;
  let height: number | null = null;
  let storedSize = buffer.byteLength;

  if (IMAGE_TYPES.has(detected.mime)) {
    const image = sharp(buffer).rotate();
    const metadata = await image.metadata();
    const main = await image
      .clone()
      .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    const thumb = await image
      .clone()
      .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();

    storageKey = `boards/${boardId}/${uuid}.webp`;
    thumbnailKey = `boards/${boardId}/${uuid}-thumb.webp`;
    await fs.writeFile(path.join(uploadRoot, storageKey), main);
    await fs.writeFile(path.join(uploadRoot, thumbnailKey), thumb);
    mimeType = "image/webp";
    width = metadata.width ?? null;
    height = metadata.height ?? null;
    storedSize = main.byteLength;
  } else {
    storageKey = `boards/${boardId}/${uuid}.pdf`;
    await fs.writeFile(path.join(uploadRoot, storageKey), buffer);
    mimeType = "application/pdf";
  }

  const attachment = await prisma.attachment.create({
    data: {
      cardId: card.id,
      fileName: safeFileName(file.name),
      mimeType,
      size: storedSize,
      storageKey,
      thumbnailKey,
      width,
      height,
    },
  });
  await notifyBoard(boardId, userId);

  return Response.json({
    attachment: {
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      width: attachment.width,
      height: attachment.height,
      isCover: attachment.isCover,
      createdAt: attachment.createdAt.toISOString(),
    },
  });
}

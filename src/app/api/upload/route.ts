import { randomUUID } from "node:crypto";

import { fileTypeFromBuffer } from "file-type";
import { NextRequest } from "next/server";
import sharp from "sharp";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasBoardAccess } from "@/lib/board-roles";
import { notifyBoard } from "@/lib/realtime";
import { putObject, deleteObject } from "@/lib/storage";

export const runtime = "nodejs";

const MAX_BYTES = 15 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ALLOWED_TYPES = new Set([...IMAGE_TYPES, "application/pdf"]);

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
  const requestedKind = form.get("kind");
  const kind =
    requestedKind === "cover" || requestedKind === "logo"
      ? requestedKind
      : "attachment";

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
  const canManageAppearance =
    access.board.createdById === userId || access.accessLevel === "MANAGE";
  if (kind !== "attachment" && !canManageAppearance) {
    return Response.json(
      {
        error:
          kind === "logo"
            ? "You cannot change the board logo."
            : "You cannot change the board cover.",
      },
      { status: 403 },
    );
  }
  if (kind === "attachment" && !hasBoardAccess(access.accessLevel, "EDIT")) {
    return Response.json(
      { error: "You have view-only access to this board." },
      { status: 403 },
    );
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
  if (kind !== "attachment" && !IMAGE_TYPES.has(detected.mime)) {
    return Response.json(
      {
        error:
          kind === "logo"
            ? "Board logos must be a PNG, JPG, WebP, or GIF image."
            : "Board covers must be a PNG, JPG, WebP, or GIF image.",
      },
      { status: 415 },
    );
  }

  const uuid = randomUUID();

  try {
    if (kind === "logo") {
      const output = await sharp(buffer)
        .rotate()
        .resize({
          width: 512,
          height: 512,
          fit: "contain",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
          withoutEnlargement: true,
        })
        .webp({ quality: 90 })
        .toBuffer();
      const key = `boards/${boardId}/logo-${uuid}.webp`;
      await putObject(key, output, "image/webp");
      await prisma.board.update({
        where: { id: boardId },
        data: { logoImagePath: key },
      });
      if (access.board.logoImagePath) {
        await deleteObject(access.board.logoImagePath).catch(() => undefined);
      }
      await notifyBoard(boardId, userId);
      return Response.json({ ok: true });
    }

    if (kind === "cover") {
      const output = await sharp(buffer)
        .rotate()
        .resize({ width: 2200, height: 1400, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer();
      const key = `boards/${boardId}/cover-${uuid}.webp`;
      await putObject(key, output, "image/webp");
      await prisma.board.update({
        where: { id: boardId },
        data: {
          coverType: "IMAGE",
          coverImagePath: key,
          useCoverBackground: true,
        },
      });
      if (access.board.coverImagePath) {
        await deleteObject(access.board.coverImagePath).catch(() => undefined);
      }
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
      await putObject(storageKey, main, "image/webp");
      await putObject(thumbnailKey, thumb, "image/webp");
      mimeType = "image/webp";
      width = metadata.width ?? null;
      height = metadata.height ?? null;
      storedSize = main.byteLength;
    } else {
      storageKey = `boards/${boardId}/${uuid}.pdf`;
      await putObject(storageKey, buffer, "application/pdf");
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
  } catch (error) {
    console.error("Upload failed", error);
    return Response.json(
      { error: "The upload could not be stored. Try again." },
      { status: 500 },
    );
  }
}

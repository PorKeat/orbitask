import "server-only";

import { randomUUID } from "node:crypto";

import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import { prisma } from "@/lib/db";
import { notifyBoard } from "@/lib/realtime";
import { putObject } from "@/lib/storage";
import {
  trelloApiDownloadUrl,
  trelloOAuthHeader,
  type TrelloApiAuth,
  type TrelloImportAttachment,
} from "@/lib/trello-import";

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_IMAGES = 60;
const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export type TrelloAttachmentPlanItem = {
  cardId: string;
  attachment: TrelloImportAttachment;
  isCover: boolean;
};

type StoredImage = {
  fileName: string;
  mimeType: string;
  size: number;
  storageKey: string;
  thumbnailKey: string;
  width: number | null;
  height: number | null;
};

function safeFileName(name: string) {
  return name.replace(/[^\w.\-() ]+/g, "_").slice(0, 180) || "image";
}

async function downloadImage(url: URL, auth: TrelloApiAuth) {
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "follow",
    headers: { Authorization: trelloOAuthHeader(auth) },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Trello returned ${response.status} for the image.`);
  }
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) throw new Error("Trello image is too large.");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > MAX_BYTES) throw new Error("Trello image is too large.");
  return buffer;
}

async function downloadAttachment(
  attachment: TrelloImportAttachment,
  auth: TrelloApiAuth,
) {
  const candidates = [attachment.url, attachment.previewUrl].filter(
    (value): value is string => Boolean(value),
  );
  let lastError: unknown = null;
  for (const candidate of candidates) {
    const url = trelloApiDownloadUrl(candidate);
    if (!url) continue;
    try {
      return await downloadImage(url, auth);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Trello image URL is unavailable.");
}

async function storeImage(
  boardId: string,
  attachment: TrelloImportAttachment,
  buffer: Buffer,
): Promise<StoredImage> {
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !IMAGE_TYPES.has(detected.mime)) {
    throw new Error("Trello attachment is not a supported image.");
  }
  const image = sharp(buffer).rotate();
  const metadata = await image.metadata();
  const main = await image
    .clone()
    .resize({
      width: 2000,
      height: 2000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 84 })
    .toBuffer();
  const thumb = await image
    .clone()
    .resize({
      width: 480,
      height: 480,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 76 })
    .toBuffer();
  const uuid = randomUUID();
  const storageKey = `boards/${boardId}/${uuid}.webp`;
  const thumbnailKey = `boards/${boardId}/${uuid}-thumb.webp`;
  await putObject(storageKey, main, "image/webp");
  await putObject(thumbnailKey, thumb, "image/webp");
  return {
    fileName: safeFileName(attachment.name),
    mimeType: "image/webp",
    size: main.byteLength,
    storageKey,
    thumbnailKey,
    width: metadata.width ?? null,
    height: metadata.height ?? null,
  };
}

export async function importTrelloImages(input: {
  boardId: string;
  actorId: string;
  items: TrelloAttachmentPlanItem[];
  auth?: TrelloApiAuth;
}): Promise<{ imported: number; skipped: number; needsAuth: boolean }> {
  const items = input.items.slice(0, MAX_IMAGES);
  const skippedWithoutLimit = Math.max(0, input.items.length - items.length);
  if (!input.auth || items.length === 0) {
    return {
      imported: 0,
      skipped: items.length + skippedWithoutLimit,
      needsAuth: !input.auth && items.length > 0,
    };
  }

  const storedByUrl = new Map<string, StoredImage>();
  const imported: Array<
    TrelloAttachmentPlanItem & { image: StoredImage }
  > = [];
  let skipped = skippedWithoutLimit;
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        const cacheKey = `${item.cardId}:${item.attachment.url}`;
        let image = storedByUrl.get(cacheKey);
        if (!image) {
          const buffer = await downloadAttachment(item.attachment, input.auth!);
          image = await storeImage(input.boardId, item.attachment, buffer);
          storedByUrl.set(cacheKey, image);
        }
        imported.push({ ...item, image });
      } catch {
        skipped += 1;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(4, items.length) }, () => worker()),
  );

  const coveredCards = new Set<string>();
  const rows = imported.map((entry) => {
    const isCover = entry.isCover && !coveredCards.has(entry.cardId);
    if (isCover) coveredCards.add(entry.cardId);
    return {
      cardId: entry.cardId,
      fileName: entry.image.fileName,
      mimeType: entry.image.mimeType,
      size: entry.image.size,
      storageKey: entry.image.storageKey,
      thumbnailKey: entry.image.thumbnailKey,
      width: entry.image.width,
      height: entry.image.height,
      isCover,
    };
  });

  for (let index = 0; index < rows.length; index += 200) {
    await prisma.attachment.createMany({
      data: rows.slice(index, index + 200),
    });
  }
  if (rows.length > 0) {
    await notifyBoard(input.boardId, input.actorId);
  }

  return { imported: rows.length, skipped, needsAuth: false };
}

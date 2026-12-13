"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard } from "@/lib/realtime";
import { deleteObject } from "@/lib/storage";

export async function deleteAttachment(
  attachmentId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(attachmentId);
    const attachment = await prisma.attachment.findUnique({
      where: { id: data },
      include: { card: { select: { boardId: true } } },
    });
    if (!attachment) throw new Error("Attachment not found.");
    const { user } = await requireBoardAccess(attachment.card.boardId);

    await prisma.attachment.delete({ where: { id: attachment.id } });

    for (const key of [attachment.storageKey, attachment.thumbnailKey]) {
      if (!key) continue;
      await deleteObject(key).catch(() => undefined);
    }

    await notifyBoard(attachment.card.boardId, user.id);
    return undefined;
  });
}

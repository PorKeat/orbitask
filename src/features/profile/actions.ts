"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  DISPLAY_NAME_MAX_LENGTH,
  normalizeDisplayName,
  profileAvatarStorageKey,
} from "@/lib/profile";
import { notifyUser } from "@/lib/realtime";
import { deleteObject } from "@/lib/storage";

const displayNameSchema = z
  .string()
  .transform(normalizeDisplayName)
  .pipe(
    z
      .string()
      .min(1, "Display name is required.")
      .max(
        DISPLAY_NAME_MAX_LENGTH,
        `Display name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`,
      ),
  );

export async function updateDisplayName(input: {
  displayName: string;
}): Promise<ActionResult<{ displayName: string }>> {
  return safeAction(async () => {
    const data = z.object({ displayName: displayNameSchema }).parse(input);
    const user = await requireUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { name: data.displayName },
    });
    revalidatePath("/", "layout");
    await notifyUser(user.id, user.id);
    return { displayName: data.displayName };
  });
}

export async function removeProfilePhoto(): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const user = await requireUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { image: null },
    });
    await deleteObject(profileAvatarStorageKey(user.id)).catch(() => undefined);
    revalidatePath("/", "layout");
    await notifyUser(user.id, user.id);
    return undefined;
  });
}

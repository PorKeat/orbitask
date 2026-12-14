"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyUser } from "@/lib/realtime";

export async function markNotificationRead(
  notificationId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(notificationId);
    const user = await requireUser();
    const result = await prisma.notification.updateMany({
      where: { id, userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count > 0) await notifyUser(user.id);
    return undefined;
  });
}

export async function markAllNotificationsRead(): Promise<
  ActionResult<undefined>
> {
  return safeAction(async () => {
    const user = await requireUser();
    const result = await prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count > 0) await notifyUser(user.id);
    return undefined;
  });
}

const preferenceSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
  mentions: z.boolean(),
  assignments: z.boolean(),
  comments: z.boolean(),
});

export async function updateNotificationPreferences(input: {
  inApp: boolean;
  email: boolean;
  mentions: boolean;
  assignments: boolean;
  comments: boolean;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = preferenceSchema.parse(input);
    const user = await requireUser();
    await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    return undefined;
  });
}

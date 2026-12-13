import "server-only";

import type { NotificationType } from "@prisma/client";

import { prisma } from "@/lib/db";
import { renderNotificationEmail } from "@/lib/email-template";
import { notifyUser } from "@/lib/realtime";

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  inApp: true,
  email: true,
  mentions: true,
  assignments: true,
  comments: true,
};

export type NotificationPreferences = typeof DEFAULT_NOTIFICATION_PREFERENCES;

const TYPE_PREFERENCE: Record<
  NotificationType,
  "mentions" | "assignments" | "comments"
> = {
  MENTION: "mentions",
  ASSIGNED: "assignments",
  COMMENT: "comments",
};

export async function getNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences> {
  const stored = await prisma.notificationPreference.findUnique({
    where: { userId },
    select: {
      inApp: true,
      email: true,
      mentions: true,
      assignments: true,
      comments: true,
    },
  });
  return stored ?? DEFAULT_NOTIFICATION_PREFERENCES;
}

export async function createNotification(input: {
  userId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  url: string;
  body?: string | null;
  boardId?: string | null;
  cardId?: string | null;
  commentId?: string | null;
}) {
  if (input.userId === input.actorId) return;
  if (!input.url.startsWith("/")) {
    throw new Error("Notification links must stay inside Orbitask.");
  }

  try {
    const [user, preferences] = await Promise.all([
      prisma.user.findUnique({
        where: { id: input.userId },
        select: { id: true, name: true, email: true },
      }),
      getNotificationPreferences(input.userId),
    ]);
    if (!user) return;
    if (!preferences[TYPE_PREFERENCE[input.type]]) return;

    const wantsInApp = preferences.inApp;
    let wantsEmail = preferences.email && Boolean(user.email);
    if (!wantsInApp && !wantsEmail) return;

    if (wantsEmail && user.email) {
      const recentEmails = await prisma.emailOutbox.count({
        where: {
          recipient: user.email,
          createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) },
        },
      });
      if (recentEmails >= 20) wantsEmail = false;
    }

    const title = input.title.trim().slice(0, 200);
    const body = input.body?.trim().slice(0, 280) || null;
    const email = wantsEmail
      ? renderNotificationEmail({
          appUrl: process.env.AUTH_URL,
          recipientName: user.name,
          title,
          body,
          url: input.url,
        })
      : null;

    await prisma.$transaction(async (tx) => {
      const notification = wantsInApp
        ? await tx.notification.create({
            data: {
              userId: input.userId,
              actorId: input.actorId,
              type: input.type,
              title,
              body,
              url: input.url,
              boardId: input.boardId ?? null,
              cardId: input.cardId ?? null,
              commentId: input.commentId ?? null,
            },
          })
        : null;

      if (email && user.email) {
        await tx.emailOutbox.create({
          data: {
            notificationId: notification?.id ?? null,
            recipient: user.email,
            subject: email.subject,
            text: email.text,
            html: email.html,
          },
        });
      }
    });

    if (wantsInApp) {
      await notifyUser(input.userId, input.actorId);
    }
  } catch (error) {
    // Notifications must never roll back the action that produced them.
    console.error("Failed to create notification", error);
  }
}

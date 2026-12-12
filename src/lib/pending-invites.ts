import "server-only";

import { prisma } from "@/lib/db";
import { notifyWorkspace } from "@/lib/realtime";

/** Join any pending Keycloak-targeted invites for this email. */
export async function acceptPendingInvites(
  userId: string,
  email: string | null,
) {
  if (!email) return 0;

  const now = new Date();
  const invites = await prisma.workspaceInvite.findMany({
    where: {
      email: { equals: email, mode: "insensitive" },
      usedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true, workspaceId: true, role: true },
  });

  if (invites.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    for (const invite of invites) {
      await tx.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: invite.workspaceId,
            userId,
          },
        },
        create: {
          workspaceId: invite.workspaceId,
          userId,
          role: invite.role,
        },
        update: {},
      });
      await tx.workspaceInvite.update({
        where: { id: invite.id },
        data: { usedAt: now },
      });
    }
  });

  await Promise.all(
    [...new Set(invites.map((invite) => invite.workspaceId))].map(
      (workspaceId) => notifyWorkspace(workspaceId, userId),
    ),
  );

  return invites.length;
}

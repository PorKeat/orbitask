"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireWorkspaceAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getKeycloakUser, searchKeycloakUsers } from "@/lib/keycloak-admin";
import { createInviteToken, inviteExpiryDate } from "@/lib/invites";
import { notifyWorkspace } from "@/lib/realtime";
import type { KeycloakCandidate } from "@/lib/types";

const searchSchema = z.object({
  workspaceId: z.string().min(1),
  query: z.string().trim().min(2, "Type at least two characters.").max(80),
});

const inviteSchema = z.object({
  workspaceId: z.string().min(1),
  keycloakUserId: z.string().min(1),
  role: z.enum(["ADMIN", "MEMBER"]),
});

export async function searchWorkspacePeople(input: {
  workspaceId: string;
  query: string;
}): Promise<ActionResult<KeycloakCandidate[]>> {
  return safeAction(async () => {
    const data = searchSchema.parse(input);
    const { workspace, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "MEMBER",
    );
    if (!workspace.membersCanInvite && membership.role === "MEMBER") {
      throw new Error("Only workspace admins can invite people.");
    }

    const users = await searchKeycloakUsers(data.query, 10);
    const emails = users.map((user) => user.email);

    const [localUsers, pendingInvites] = await Promise.all([
      emails.length
        ? prisma.user.findMany({
            where: {
              OR: emails.map((email) => ({
                email: { equals: email, mode: "insensitive" as const },
              })),
            },
            select: { id: true, email: true },
          })
        : Promise.resolve([]),
      emails.length
        ? prisma.workspaceInvite.findMany({
            where: {
              workspaceId: data.workspaceId,
              usedAt: null,
              expiresAt: { gt: new Date() },
              OR: emails.map((email) => ({
                email: { equals: email, mode: "insensitive" as const },
              })),
            },
            select: { email: true },
          })
        : Promise.resolve([]),
    ]);

    const localIds = localUsers.map((user) => user.id);
    const memberships = localIds.length
      ? await prisma.workspaceMember.findMany({
          where: {
            workspaceId: data.workspaceId,
            userId: { in: localIds },
          },
          select: { userId: true },
        })
      : [];
    const memberIds = new Set(memberships.map((membership) => membership.userId));
    const localByEmail = new Map(
      localUsers
        .filter((user) => user.email)
        .map((user) => [user.email!.toLowerCase(), user]),
    );
    const invitedEmails = new Set(
      pendingInvites
        .map((invite) => invite.email?.toLowerCase())
        .filter((email): email is string => Boolean(email)),
    );

    return users.map((user) => {
      const local = localByEmail.get(user.email);
      const status = local && memberIds.has(local.id)
        ? "member"
        : invitedEmails.has(user.email)
          ? "invited"
          : "available";
      return { ...user, status } satisfies KeycloakCandidate;
    });
  });
}

export async function inviteKeycloakUser(input: {
  workspaceId: string;
  keycloakUserId: string;
  role: "ADMIN" | "MEMBER";
}): Promise<
  ActionResult<{ status: "member" | "invited"; email: string; name: string }>
> {
  return safeAction(async () => {
    const data = inviteSchema.parse(input);
    const { user, workspace, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "MEMBER",
    );
    if (!workspace.membersCanInvite && membership.role === "MEMBER") {
      throw new Error("Only workspace admins can invite people.");
    }
    if (membership.role === "MEMBER" && data.role === "ADMIN") {
      throw new Error("Only workspace admins can invite admins.");
    }
    const keycloakUser = await getKeycloakUser(data.keycloakUserId);
    if (!keycloakUser) {
      throw new Error("That Keycloak user is unavailable or has no email.");
    }

    const localUser = await prisma.user.findFirst({
      where: {
        email: { equals: keycloakUser.email, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (localUser) {
      const existing = await prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: data.workspaceId,
            userId: localUser.id,
          },
        },
      });
      if (!existing) {
        await prisma.workspaceMember.create({
          data: {
            workspaceId: data.workspaceId,
            userId: localUser.id,
            role: data.role,
          },
        });
        await prisma.workspaceInvite.updateMany({
          where: {
            workspaceId: data.workspaceId,
            email: { equals: keycloakUser.email, mode: "insensitive" },
            usedAt: null,
          },
          data: { usedAt: new Date() },
        });
        await notifyWorkspace(data.workspaceId, user.id);
      }
      revalidatePath(`/w/${data.workspaceId}/members`);
      revalidatePath(`/w/${data.workspaceId}`);
      return {
        status: "member" as const,
        email: keycloakUser.email,
        name: keycloakUser.name,
      };
    }

    const existingInvite = await prisma.workspaceInvite.findFirst({
      where: {
        workspaceId: data.workspaceId,
        email: { equals: keycloakUser.email, mode: "insensitive" },
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existingInvite) {
      await prisma.workspaceInvite.update({
        where: { id: existingInvite.id },
        data: {
          role: data.role,
          inviteeName: keycloakUser.name,
          keycloakUserId: keycloakUser.id,
        },
      });
    } else {
      const recent = await prisma.workspaceInvite.count({
        where: {
          createdById: user.id,
          createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) },
        },
      });
      if (recent >= 20) {
        throw new Error("Too many invites created. Please try again later.");
      }

      const { tokenHash } = createInviteToken();
      await prisma.workspaceInvite.create({
        data: {
          workspaceId: data.workspaceId,
          role: data.role,
          tokenHash,
          createdById: user.id,
          email: keycloakUser.email,
          inviteeName: keycloakUser.name,
          keycloakUserId: keycloakUser.id,
          expiresAt: inviteExpiryDate(),
        },
      });
    }

    revalidatePath(`/w/${data.workspaceId}/members`);
    revalidatePath(`/w/${data.workspaceId}`);
    return {
      status: "invited" as const,
      email: keycloakUser.email,
      name: keycloakUser.name,
    };
  });
}

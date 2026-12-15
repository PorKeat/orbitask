"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import { recordAudit } from "@/lib/audit";
import type { ActionResult } from "@/lib/action-state";
import { requireUser, requireWorkspaceAccess } from "@/lib/auth";
import { WORKSPACE_COLORS } from "@/lib/covers";
import { prisma } from "@/lib/db";
import { notifyWorkspace } from "@/lib/realtime";
import { deletePrefix, deleteObject } from "@/lib/storage";
import {
  createInviteToken,
  hashInviteToken,
  inviteExpiryDate,
  isInviteUsable,
} from "@/lib/invites";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid color");

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(60),
  color: hexColor.optional(),
});

const boardVisibilitySchema = z.enum(["PRIVATE", "WORKSPACE", "PUBLIC"]);
const boardMethodologySchema = z.enum([
  "KANBAN",
  "SCRUM",
  "SCRUMBAN",
  "AGILE",
  "WATERFALL",
  "HYBRID",
]);

const updateWorkspaceSchema = z.object({
  workspaceId: z.string().min(1),
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(60).optional(),
  color: hexColor.optional(),
  description: z.string().trim().max(500).nullable().optional(),
  defaultBoardVisibility: boardVisibilitySchema.optional(),
  defaultMethodology: boardMethodologySchema.optional(),
  membersCanCreateBoards: z.boolean().optional(),
  membersCanInvite: z.boolean().optional(),
});

const inviteSchema = z.object({
  workspaceId: z.string().min(1),
  role: z.enum(["ADMIN", "MEMBER"]),
});

const memberRoleSchema = z.object({
  workspaceId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(["ADMIN", "MEMBER"]),
});

const memberSchema = z.object({
  workspaceId: z.string().min(1),
  userId: z.string().min(1),
});

export async function createWorkspace(input: {
  name: string;
  color?: string;
}): Promise<ActionResult<{ workspaceId: string }>> {
  return safeAction(async () => {
    const user = await requireUser();
    const data = createWorkspaceSchema.parse(input);
    const workspace = await prisma.workspace.create({
      data: {
        name: data.name,
        color: data.color ?? WORKSPACE_COLORS[0],
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    revalidatePath("/");
    revalidatePath("/boards");
    return { workspaceId: workspace.id };
  });
}

export async function updateWorkspace(input: {
  workspaceId: string;
  name?: string;
  color?: string;
  description?: string | null;
  defaultBoardVisibility?: "PRIVATE" | "WORKSPACE" | "PUBLIC";
  defaultMethodology?:
    | "KANBAN"
    | "SCRUM"
    | "SCRUMBAN"
    | "AGILE"
    | "WATERFALL"
    | "HYBRID";
  membersCanCreateBoards?: boolean;
  membersCanInvite?: boolean;
}): Promise<ActionResult<{ workspaceId: string }>> {
  return safeAction(async () => {
    const data = updateWorkspaceSchema.parse(input);
    const { user } = await requireWorkspaceAccess(data.workspaceId, "ADMIN");
    await prisma.workspace.update({
      where: { id: data.workspaceId },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.color ? { color: data.color } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.defaultBoardVisibility
          ? { defaultBoardVisibility: data.defaultBoardVisibility }
          : {}),
        ...(data.defaultMethodology
          ? { defaultMethodology: data.defaultMethodology }
          : {}),
        ...(data.membersCanCreateBoards !== undefined
          ? { membersCanCreateBoards: data.membersCanCreateBoards }
          : {}),
        ...(data.membersCanInvite !== undefined
          ? { membersCanInvite: data.membersCanInvite }
          : {}),
      },
    });
    await recordAudit({
      workspaceId: data.workspaceId,
      actorId: user.id,
      action: "workspace.updated",
      entityType: "workspace",
      entityId: data.workspaceId,
      summary: "Updated workspace settings",
    });
    await notifyWorkspace(data.workspaceId, user.id);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath("/settings");
    revalidatePath(`/w/${data.workspaceId}`);
    revalidatePath(`/w/${data.workspaceId}/members`);
    revalidatePath(`/w/${data.workspaceId}/settings`);
    return { workspaceId: data.workspaceId };
  });
}

export async function removeWorkspaceLogo(
  workspaceId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user } = await requireWorkspaceAccess(workspaceId, "ADMIN");
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { logoImagePath: true },
    });
    if (!workspace) throw new Error("Workspace not found.");
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: { logoImagePath: null },
    });
    if (workspace.logoImagePath) {
      await deleteObject(workspace.logoImagePath).catch(() => undefined);
    }
    await recordAudit({
      workspaceId,
      actorId: user.id,
      action: "workspace.logo_removed",
      entityType: "workspace",
      entityId: workspaceId,
      summary: "Removed workspace logo",
    });
    await notifyWorkspace(workspaceId, user.id);
    revalidatePath("/");
    revalidatePath("/settings");
    revalidatePath(`/w/${workspaceId}`);
    revalidatePath(`/w/${workspaceId}/settings`);
    return undefined;
  });
}

export async function deleteWorkspace(
  workspaceId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user } = await requireWorkspaceAccess(workspaceId, "OWNER");
    const boards = await prisma.board.findMany({
      where: { workspaceId },
      select: { id: true },
    });
    await notifyWorkspace(workspaceId, user.id);
    await prisma.workspace.delete({ where: { id: workspaceId } });
    for (const board of boards) {
      await deletePrefix(`boards/${board.id}/`).catch(() => undefined);
    }
    revalidatePath("/");
    revalidatePath("/boards");
    return undefined;
  });
}

export async function createWorkspaceInvite(input: {
  workspaceId: string;
  role: "ADMIN" | "MEMBER";
}): Promise<
  ActionResult<{ token: string; inviteId: string; expiresAt: string }>
> {
  return safeAction(async () => {
    const data = inviteSchema.parse(input);
    const { user, workspace, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "MEMBER",
    );
    if (!workspace.membersCanInvite && membership.role === "MEMBER") {
      throw new Error("Only workspace admins can create invite links.");
    }
    if (membership.role === "MEMBER" && data.role === "ADMIN") {
      throw new Error("Only workspace admins can invite admins.");
    }

    const recent = await prisma.workspaceInvite.count({
      where: {
        createdById: user.id,
        createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) },
      },
    });
    if (recent >= 20) {
      throw new Error("Too many invites created. Please try again later.");
    }

    const { token, tokenHash } = createInviteToken();
    const invite = await prisma.workspaceInvite.create({
      data: {
        workspaceId: data.workspaceId,
        role: data.role,
        tokenHash,
        createdById: user.id,
        expiresAt: inviteExpiryDate(),
      },
    });

    await recordAudit({
      workspaceId: data.workspaceId,
      actorId: user.id,
      action: "invite.created",
      entityType: "invite",
      entityId: invite.id,
      summary: `Created a ${data.role.toLowerCase()} invite link`,
    });
    revalidatePath(`/w/${data.workspaceId}/members`);
    return {
      token,
      inviteId: invite.id,
      expiresAt: invite.expiresAt.toISOString(),
    };
  });
}

export async function revokeWorkspaceInvite(
  inviteId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const invite = await prisma.workspaceInvite.findUnique({
      where: { id: inviteId },
      select: { workspaceId: true },
    });
    if (!invite) throw new Error("Invite not found.");
    const { user } = await requireWorkspaceAccess(invite.workspaceId, "ADMIN");
    await prisma.workspaceInvite.delete({ where: { id: inviteId } });
    await recordAudit({
      workspaceId: invite.workspaceId,
      actorId: user.id,
      action: "invite.revoked",
      entityType: "invite",
      entityId: inviteId,
      summary: "Revoked an invite link",
    });
    revalidatePath(`/w/${invite.workspaceId}/members`);
    return undefined;
  });
}

export async function acceptWorkspaceInvite(
  token: string,
): Promise<ActionResult<{ workspaceId: string }>> {
  return safeAction(async () => {
    const user = await requireUser();
    const tokenHash = hashInviteToken(token);
    const invite = await prisma.workspaceInvite.findUnique({
      where: { tokenHash },
    });
    if (!invite || !isInviteUsable(invite)) {
      throw new Error("This invite link is invalid, used, or has expired.");
    }
    if (
      invite.email &&
      invite.email.toLowerCase() !== (user.email ?? "").toLowerCase()
    ) {
      throw new Error("This invitation is for a different Keycloak account.");
    }

    const existing = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invite.workspaceId,
          userId: user.id,
        },
      },
    });
    if (existing) return { workspaceId: invite.workspaceId };

    await prisma.$transaction([
      prisma.workspaceMember.create({
        data: {
          workspaceId: invite.workspaceId,
          userId: user.id,
          role: invite.role,
        },
      }),
      prisma.workspaceInvite.update({
        where: { id: invite.id },
        data: { usedAt: new Date() },
      }),
    ]);

    await recordAudit({
      workspaceId: invite.workspaceId,
      actorId: user.id,
      action: "member.joined",
      entityType: "member",
      entityId: user.id,
      summary: `${user.name ?? user.email ?? "A new member"} joined the workspace`,
    });
    await notifyWorkspace(invite.workspaceId, user.id);
    revalidatePath("/");
    revalidatePath("/boards");
    return { workspaceId: invite.workspaceId };
  });
}

export async function updateWorkspaceMemberRole(input: {
  workspaceId: string;
  userId: string;
  role: "ADMIN" | "MEMBER";
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = memberRoleSchema.parse(input);
    const { user } = await requireWorkspaceAccess(data.workspaceId, "OWNER");
    const target = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: data.workspaceId,
          userId: data.userId,
        },
      },
    });
    if (!target) throw new Error("Member not found.");
    if (target.role === "OWNER") throw new Error("The workspace owner cannot be changed.");

    await prisma.workspaceMember.update({
      where: { id: target.id },
      data: { role: data.role },
    });
    const targetUser = await prisma.user.findUnique({
      where: { id: data.userId },
      select: { name: true, email: true },
    });
    await recordAudit({
      workspaceId: data.workspaceId,
      actorId: user.id,
      action: "member.role_changed",
      entityType: "member",
      entityId: data.userId,
      summary: `Changed ${targetUser?.name ?? targetUser?.email ?? "a member"} to ${data.role.toLowerCase()}`,
    });
    await notifyWorkspace(data.workspaceId, user.id);
    revalidatePath(`/w/${data.workspaceId}/members`);
    return undefined;
  });
}

export async function transferWorkspaceOwnership(input: {
  workspaceId: string;
  userId: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = memberSchema.parse(input);
    const { user, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "OWNER",
    );
    if (data.userId === user.id) {
      throw new Error("You already own this workspace.");
    }

    const target = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: data.workspaceId,
          userId: data.userId,
        },
      },
    });
    if (!target) throw new Error("Member not found.");

    await prisma.$transaction([
      prisma.workspaceMember.update({
        where: { id: membership.id },
        data: { role: "ADMIN" },
      }),
      prisma.workspaceMember.update({
        where: { id: target.id },
        data: { role: "OWNER" },
      }),
    ]);
    const targetUser = await prisma.user.findUnique({
      where: { id: data.userId },
      select: { name: true, email: true },
    });
    await recordAudit({
      workspaceId: data.workspaceId,
      actorId: user.id,
      action: "member.ownership_transferred",
      entityType: "member",
      entityId: data.userId,
      summary: `Transferred ownership to ${targetUser?.name ?? targetUser?.email ?? "a member"}`,
    });
    await notifyWorkspace(data.workspaceId, user.id);
    revalidatePath(`/w/${data.workspaceId}/members`);
    revalidatePath(`/w/${data.workspaceId}/settings`);
    return undefined;
  });
}

export async function removeWorkspaceMember(input: {
  workspaceId: string;
  userId: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = memberSchema.parse(input);
    const { user, membership } = await requireWorkspaceAccess(data.workspaceId, "ADMIN");
    const target = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: data.workspaceId,
          userId: data.userId,
        },
      },
    });
    if (!target) throw new Error("Member not found.");
    if (target.role === "OWNER") throw new Error("The workspace owner cannot be removed.");
    if (membership.role === "ADMIN" && target.role === "ADMIN") {
      throw new Error("Only the owner can remove another admin.");
    }

    await prisma.workspaceMember.delete({ where: { id: target.id } });
    const targetUser = await prisma.user.findUnique({
      where: { id: data.userId },
      select: { name: true, email: true },
    });
    await recordAudit({
      workspaceId: data.workspaceId,
      actorId: user.id,
      action: "member.removed",
      entityType: "member",
      entityId: data.userId,
      summary: `Removed ${targetUser?.name ?? targetUser?.email ?? "a member"} from the workspace`,
    });
    await notifyWorkspace(data.workspaceId, user.id);
    revalidatePath(`/w/${data.workspaceId}/members`);
    return undefined;
  });
}

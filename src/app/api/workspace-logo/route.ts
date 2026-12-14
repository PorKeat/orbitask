import { randomUUID } from "node:crypto";

import { fileTypeFromBuffer } from "file-type";
import { NextRequest } from "next/server";
import sharp from "sharp";

import { auth } from "@/auth";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { hasMinimumRole } from "@/lib/permissions";
import { notifyWorkspace } from "@/lib/realtime";
import { deleteObject, putObject } from "@/lib/storage";

export const runtime = "nodejs";

const MAX_BYTES = 15 * 1024 * 1024;
const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  const workspaceId = form.get("workspaceId");
  if (!(file instanceof File) || typeof workspaceId !== "string") {
    return Response.json(
      { error: "Missing file or workspace." },
      { status: 400 },
    );
  }
  if (!file.size || file.size > MAX_BYTES) {
    return Response.json(
      { error: "Logo images must be 15 MB or smaller." },
      { status: 400 },
    );
  }

  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  if (!membership || !hasMinimumRole(membership.role, "ADMIN")) {
    return Response.json(
      { error: "You cannot change this workspace logo." },
      { status: 403 },
    );
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { logoImagePath: true },
  });
  if (!workspace) {
    return Response.json({ error: "Workspace not found." }, { status: 404 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !IMAGE_TYPES.has(detected.mime)) {
    return Response.json(
      { error: "Use a PNG, JPG, WebP, or GIF image." },
      { status: 415 },
    );
  }

  try {
    const output = await sharp(buffer)
      .rotate()
      .resize({
        width: 512,
        height: 512,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88 })
      .toBuffer();
    const key = `workspaces/${workspaceId}/logo-${randomUUID()}.webp`;
    await putObject(key, output, "image/webp");
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: { logoImagePath: key },
    });
    if (workspace.logoImagePath) {
      await deleteObject(workspace.logoImagePath).catch(() => undefined);
    }
    await recordAudit({
      workspaceId,
      actorId: userId,
      action: "workspace.logo_updated",
      entityType: "workspace",
      entityId: workspaceId,
      summary: "Updated workspace logo",
    });
    await notifyWorkspace(workspaceId, userId);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Workspace logo upload failed", error);
    return Response.json(
      { error: "The logo could not be stored. Try again." },
      { status: 500 },
    );
  }
}

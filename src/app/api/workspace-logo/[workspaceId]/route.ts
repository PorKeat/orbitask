import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { getObject, isMissingObject } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { logoImagePath: true },
  });
  if (!workspace?.logoImagePath) {
    return new Response("Not found", { status: 404 });
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { id: true },
  });
  if (!membership) return new Response("Forbidden", { status: 403 });

  try {
    const object = await getObject(workspace.logoImagePath);
    return new Response(new Uint8Array(object.bytes), {
      headers: {
        "Content-Type": object.contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (isMissingObject(error)) {
      return new Response("Not found", { status: 404 });
    }
    console.error("Workspace logo fetch failed", error);
    return new Response("Storage unavailable", { status: 500 });
  }
}

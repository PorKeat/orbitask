import { NextRequest } from "next/server";
import { SignJWT } from "jose";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const boardId = request.nextUrl.searchParams.get("boardId");
  if (!boardId) {
    return Response.json({ error: "Missing boardId" }, { status: 400 });
  }

  const access = await getBoardAccess(userId, boardId);
  if (!access) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const secret = process.env.REALTIME_TICKET_SECRET;
  if (!secret) {
    return Response.json({ error: "Realtime is not configured" }, { status: 500 });
  }

  const token = await new SignJWT({ sub: userId, boardId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(new TextEncoder().encode(secret));

  return Response.json({ token });
}

import { SignJWT } from "jose";
import { NextResponse } from "next/server";

import { auth } from "@/auth";

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const secret = process.env.REALTIME_TICKET_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Realtime is not configured." },
      { status: 500 },
    );
  }

  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(new TextEncoder().encode(secret));

  return NextResponse.json({ token });
}

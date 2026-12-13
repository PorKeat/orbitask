import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { reversePlace } from "@/lib/geocode";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  if (!checkRateLimit(`reverse:${userId}`, 30, 60_000)) {
    return Response.json(
      { error: "Too many lookups. Wait a moment and try again." },
      { status: 429 },
    );
  }

  const latitude = Number(request.nextUrl.searchParams.get("lat"));
  const longitude = Number(request.nextUrl.searchParams.get("lon"));
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return Response.json({ error: "Invalid coordinates." }, { status: 400 });
  }

  try {
    const result = await reversePlace(latitude, longitude);
    return Response.json({ result });
  } catch (error) {
    console.error("Reverse geocode failed", error);
    return Response.json(
      { error: "Could not name this point." },
      { status: 502 },
    );
  }
}

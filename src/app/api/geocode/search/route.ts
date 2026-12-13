import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { searchPlaces } from "@/lib/geocode";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const cache = new Map<string, { expiresAt: number; data: unknown }>();

export async function GET(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  if (!checkRateLimit(`geocode:${userId}`, 20, 60_000)) {
    return Response.json(
      { error: "Too many searches. Wait a moment and try again." },
      { status: 429 },
    );
  }

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return Response.json({ results: [] });
  }
  if (query.length > 120) {
    return Response.json({ error: "Search text is too long." }, { status: 400 });
  }

  const country =
    request.nextUrl.searchParams.get("country") === "all" ? null : "kh";
  const key = `${country ?? "all"}:${query.toLocaleLowerCase()}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json(cached.data, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  }

  try {
    const results = await searchPlaces(query, country);
    if (cache.size > 200) cache.clear();
    cache.set(key, { expiresAt: Date.now() + 10 * 60_000, data: { results } });
    return Response.json(
      { results },
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (error) {
    console.error("Place search failed", error);
    return Response.json(
      { error: "Place search is unavailable. Try the map or a Maps link." },
      { status: 502 },
    );
  }
}

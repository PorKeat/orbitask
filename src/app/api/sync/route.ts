import { NextRequest } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import { addComment } from "@/features/comments/actions";
import { createCard, moveCard } from "@/features/cards/actions";
import { moveList } from "@/features/lists/actions";

export const runtime = "nodejs";

const windowMs = 60_000;
const maxRequests = 120;

const globalForSync = globalThis as unknown as {
  orbitaskSyncBuckets?: Map<string, { count: number; resetAt: number }>;
};
const buckets =
  globalForSync.orbitaskSyncBuckets ??
  (globalForSync.orbitaskSyncBuckets = new Map());

function rateLimited(userId: string) {
  const now = Date.now();
  const bucket = buckets.get(userId);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(userId, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > maxRequests;
}

const mutationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("move-card"),
    payload: z.object({
      cardId: z.string().min(1),
      listId: z.string().min(1),
      position: z.string().min(1).max(200),
    }),
  }),
  z.object({
    type: z.literal("move-list"),
    payload: z.object({
      listId: z.string().min(1),
      position: z.string().min(1).max(200),
    }),
  }),
  z.object({
    type: z.literal("create-card"),
    payload: z.object({
      listId: z.string().min(1),
      title: z.string().trim().min(1).max(250),
      clientId: z.string().uuid(),
    }),
  }),
  z.object({
    type: z.literal("add-comment"),
    payload: z.object({
      cardId: z.string().min(1),
      body: z.string().trim().min(1).max(5_000),
      clientId: z.string().uuid(),
    }),
  }),
]);

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const origin = request.headers.get("origin");
  const expected = process.env.AUTH_URL
    ? new URL(process.env.AUTH_URL).origin
    : request.nextUrl.origin;
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== expected)
  ) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  if (rateLimited(userId)) {
    return Response.json(
      { error: "Too many sync requests. Try again shortly." },
      { status: 429 },
    );
  }

  let input: z.infer<typeof mutationSchema>;
  try {
    input = mutationSchema.parse(await request.json());
  } catch {
    return Response.json({ error: "Invalid sync request." }, { status: 400 });
  }

  const result =
    input.type === "move-card"
      ? await moveCard(input.payload)
      : input.type === "move-list"
        ? await moveList(input.payload)
        : input.type === "create-card"
          ? await createCard(input.payload)
          : await addComment(input.payload);

  return Response.json(result);
}

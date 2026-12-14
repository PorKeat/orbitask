import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";

import {
  createTelegramMiniAppCard,
  resolveMiniAppUser,
  telegramMiniAppCardSchema,
} from "@/lib/telegram-mini-app";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const initData = request.headers.get("x-telegram-init-data") ?? "";
  const resolved = await resolveMiniAppUser(initData);
  if (!resolved.ok) {
    return NextResponse.json(
      {
        error: resolved.error,
        code: resolved.status === 409 ? "link_required" : "unauthorized",
      },
      { status: resolved.status },
    );
  }

  if (!checkRateLimit(`telegram-card:${resolved.telegramUser.id}`, 20, 60_000)) {
    return NextResponse.json(
      { error: "Too many cards created. Try again in a minute." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = telegramMiniAppCardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid card." },
      { status: 400 },
    );
  }

  try {
    const card = await createTelegramMiniAppCard(resolved.user, parsed.data);
    return NextResponse.json({ ok: true, ...card });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Could not create card.",
      },
      { status: 400 },
    );
  }
}

import { NextResponse } from "next/server";

import {
  getMiniAppBootstrap,
  resolveMiniAppUser,
} from "@/lib/telegram-mini-app";
import { getTelegramBotUsername, telegramConfigured } from "@/lib/telegram";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const initData = request.headers.get("x-telegram-init-data") ?? "";
  const resolved = await resolveMiniAppUser(initData);
  if (!resolved.ok) {
    return NextResponse.json(
      {
        error: resolved.error,
        code: resolved.status === 409 ? "link_required" : "unauthorized",
        ...(resolved.telegramUser
          ? {
              telegramUser: {
                id: resolved.telegramUser.id,
                username: resolved.telegramUser.username,
                firstName: resolved.telegramUser.firstName,
              },
            }
          : {}),
      },
      { status: resolved.status },
    );
  }

  const [bootstrap, botUsername] = await Promise.all([
    getMiniAppBootstrap(resolved.user.id),
    getTelegramBotUsername(),
  ]);

  return NextResponse.json({
    session: {
      userId: resolved.user.id,
      name: resolved.user.name,
      telegramUsername: resolved.link.username,
    },
    ...bootstrap,
    botUsername,
    telegramConfigured: telegramConfigured(),
  });
}

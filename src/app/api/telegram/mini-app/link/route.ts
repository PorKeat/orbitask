import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import {
  hashTelegramToken,
  verifyTelegramInitData,
} from "@/lib/telegram";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const initData = request.headers.get("x-telegram-init-data") ?? "";
  const verified = verifyTelegramInitData(initData);
  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    code?: string;
  } | null;
  const code = body?.code?.trim();
  if (!code) {
    return NextResponse.json({ error: "Enter a link code." }, { status: 400 });
  }

  const token = await prisma.telegramToken.findUnique({
    where: { tokenHash: hashTelegramToken(code) },
    select: {
      id: true,
      purpose: true,
      userId: true,
      expiresAt: true,
      usedAt: true,
    },
  });
  if (!token || token.purpose !== "link" || token.usedAt || token.expiresAt < new Date()) {
    return NextResponse.json(
      { error: "That link code is invalid or expired." },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: token.userId },
    select: { id: true },
  });
  if (!user) {
    return NextResponse.json(
      { error: "That Orbitask account no longer exists." },
      { status: 400 },
    );
  }

  const telegramUserId = verified.user.id;
  await prisma.$transaction([
    prisma.telegramUserLink.deleteMany({
      where: { OR: [{ userId: token.userId }, { telegramUserId }] },
    }),
    prisma.telegramUserLink.create({
      data: {
        telegramUserId,
        userId: token.userId,
        username: verified.user.username ?? null,
        firstName: verified.user.firstName ?? null,
      },
    }),
    prisma.telegramToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return NextResponse.json({ ok: true });
}

import { createHash, randomBytes } from "node:crypto";

export const INVITE_TTL_DAYS = 7;

export function createInviteToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInviteToken(token) };
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function inviteExpiryDate(days = INVITE_TTL_DAYS, now = new Date()) {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

export function isInviteUsable(invite: {
  usedAt: Date | null;
  expiresAt: Date;
}, now = new Date()) {
  return invite.usedAt === null && invite.expiresAt.getTime() > now.getTime();
}

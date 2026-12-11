import { describe, expect, it } from "vitest";

import {
  createInviteToken,
  hashInviteToken,
  inviteExpiryDate,
  isInviteUsable,
} from "@/lib/invites";

describe("invite tokens", () => {
  it("creates unique, URL-safe tokens", () => {
    const first = createInviteToken();
    const second = createInviteToken();

    expect(first.token).not.toEqual(second.token);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(first.tokenHash).toHaveLength(64);
  });

  it("stores a deterministic sha256 hash, never the raw token", () => {
    const { token, tokenHash } = createInviteToken();
    expect(hashInviteToken(token)).toEqual(tokenHash);
    expect(tokenHash).not.toContain(token);
  });

  it("marks invites expired after seven days", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const expiresAt = inviteExpiryDate(7, now);
    expect(expiresAt.toISOString()).toBe("2026-01-08T00:00:00.000Z");

    expect(
      isInviteUsable({ usedAt: null, expiresAt }, new Date("2026-01-07T23:59:59.000Z")),
    ).toBe(true);
    expect(
      isInviteUsable({ usedAt: null, expiresAt }, new Date("2026-01-08T00:00:01.000Z")),
    ).toBe(false);
  });

  it("rejects already-used invites", () => {
    expect(
      isInviteUsable({
        usedAt: new Date(),
        expiresAt: inviteExpiryDate(7),
      }),
    ).toBe(false);
  });
});

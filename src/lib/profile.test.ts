import { describe, expect, it } from "vitest";

import {
  isManagedAvatarUrl,
  normalizeDisplayName,
  profileAvatarStorageKey,
  profileAvatarUrl,
} from "@/lib/profile";

describe("profile helpers", () => {
  it("normalizes display names for display and storage", () => {
    expect(normalizeDisplayName("  Sokha   Chan  ")).toBe("Sokha Chan");
    expect(normalizeDisplayName("\tDara\nKim\t")).toBe("Dara Kim");
    expect(normalizeDisplayName("   ")).toBe("");
  });

  it("builds versioned managed avatar URLs", () => {
    expect(profileAvatarStorageKey("user-1")).toBe(
      "profiles/user-1/avatar.webp",
    );
    expect(profileAvatarUrl("user-1")).toBe("/api/profile/avatar/user-1");
    expect(profileAvatarUrl("user 1", 123)).toBe(
      "/api/profile/avatar/user%201?v=123",
    );
    expect(isManagedAvatarUrl("/api/profile/avatar/user-1?v=1")).toBe(true);
    expect(isManagedAvatarUrl("https://example.com/avatar.png")).toBe(false);
    expect(isManagedAvatarUrl(null)).toBe(false);
  });
});

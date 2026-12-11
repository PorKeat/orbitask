import { describe, expect, it } from "vitest";

import { initials, formatBytes, formatDueDate } from "@/lib/format";

describe("format helpers", () => {
  it("builds initials from names", () => {
    expect(initials("Alice Nguyen")).toBe("AN");
    expect(initials("bob")).toBe("B");
    expect(initials(null)).toBe("?");
  });

  it("formats byte sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("formats today and tomorrow", () => {
    const today = new Date();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(formatDueDate(today)).toBe("Today");
    expect(formatDueDate(tomorrow)).toBe("Tomorrow");
  });
});

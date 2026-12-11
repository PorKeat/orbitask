import { describe, expect, it } from "vitest";

import { hasMinimumRole } from "@/lib/permissions";

describe("role hierarchy", () => {
  it("lets owners do everything", () => {
    expect(hasMinimumRole("OWNER", "OWNER")).toBe(true);
    expect(hasMinimumRole("OWNER", "ADMIN")).toBe(true);
    expect(hasMinimumRole("OWNER", "MEMBER")).toBe(true);
  });

  it("lets admins manage members but not ownership", () => {
    expect(hasMinimumRole("ADMIN", "OWNER")).toBe(false);
    expect(hasMinimumRole("ADMIN", "ADMIN")).toBe(true);
    expect(hasMinimumRole("ADMIN", "MEMBER")).toBe(true);
  });

  it("keeps members read/write on content but not management", () => {
    expect(hasMinimumRole("MEMBER", "OWNER")).toBe(false);
    expect(hasMinimumRole("MEMBER", "ADMIN")).toBe(false);
    expect(hasMinimumRole("MEMBER", "MEMBER")).toBe(true);
  });
});

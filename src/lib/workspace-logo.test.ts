import { describe, expect, it } from "vitest";

import { workspaceLogoUrl } from "@/lib/workspace-logo";

describe("workspaceLogoUrl", () => {
  it("returns null when the workspace has no uploaded logo", () => {
    expect(
      workspaceLogoUrl({ id: "workspace-1", logoImagePath: null }),
    ).toBeNull();
    expect(workspaceLogoUrl({ id: "workspace-1" })).toBeNull();
  });

  it("versions the authenticated logo URL by storage key", () => {
    expect(
      workspaceLogoUrl({
        id: "workspace-1",
        logoImagePath: "workspaces/workspace-1/logo-a.webp",
      }),
    ).toBe(
      "/api/workspace-logo/workspace-1?v=workspaces%2Fworkspace-1%2Flogo-a.webp",
    );
  });
});

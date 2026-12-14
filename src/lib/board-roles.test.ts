import { describe, expect, it } from "vitest";

import {
  boardRoleAccessLevel,
  hasBoardAccess,
  maxBoardAccessLevel,
} from "@/lib/board-roles";

describe("board roles", () => {
  it("maps board roles to access levels", () => {
    expect(boardRoleAccessLevel("VIEWER")).toBe("VIEW");
    expect(boardRoleAccessLevel("COMMENTER")).toBe("COMMENT");
    expect(boardRoleAccessLevel("EDITOR")).toBe("EDIT");
  });

  it("checks minimum board access", () => {
    expect(hasBoardAccess("VIEW", "VIEW")).toBe(true);
    expect(hasBoardAccess("VIEW", "COMMENT")).toBe(false);
    expect(hasBoardAccess("COMMENT", "EDIT")).toBe(false);
    expect(hasBoardAccess("EDIT", "COMMENT")).toBe(true);
    expect(hasBoardAccess("MANAGE", "EDIT")).toBe(true);
    expect(hasBoardAccess(null, "VIEW")).toBe(false);
  });

  it("keeps the strongest access when a user has both", () => {
    expect(maxBoardAccessLevel("VIEW", "EDIT")).toBe("EDIT");
    expect(maxBoardAccessLevel("MANAGE", "COMMENT")).toBe("MANAGE");
    expect(maxBoardAccessLevel(null, "COMMENT")).toBe("COMMENT");
    expect(maxBoardAccessLevel(null, null)).toBeNull();
  });
});

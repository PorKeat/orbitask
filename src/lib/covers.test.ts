import { describe, expect, it } from "vitest";

import { readableOn } from "./covers";

describe("readableOn", () => {
  it("uses the higher-contrast label colour", () => {
    expect(readableOn("#F59E0B")).toBe("#0B0C0E");
    expect(readableOn("#22C55E")).toBe("#0B0C0E");
    expect(readableOn("#3B82F6")).toBe("#0B0C0E");
  });

  it("keeps white text on dark colours", () => {
    expect(readableOn("#0C66E4")).toBe("#FFFFFF");
    expect(readableOn("#0747A6")).toBe("#FFFFFF");
    expect(readableOn("#111214")).toBe("#FFFFFF");
  });
});

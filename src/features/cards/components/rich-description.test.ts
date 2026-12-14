import { describe, expect, it } from "vitest";

import { descriptionBlocks } from "@/features/cards/components/rich-description";

describe("card description links", () => {
  it("turns a standalone Trello smart-card link into a preview block", () => {
    expect(
      descriptionBlocks(
        'Passkeys are safer.\n\n[https://safety.google/passkey/](https://safety.google/passkey/ "smartCard-inline")',
      ),
    ).toEqual([
      { type: "text", text: "Passkeys are safer." },
      {
        type: "link",
        url: "https://safety.google/passkey/",
        label: "https://safety.google/passkey/",
      },
    ]);
  });

  it("keeps inline links in the text block", () => {
    expect(
      descriptionBlocks(
        "Read [the guide](https://example.com/guide) before shipping.",
      ),
    ).toEqual([
      {
        type: "text",
        text: "Read [the guide](https://example.com/guide) before shipping.",
      },
    ]);
  });

  it("keeps bare links on their own line as previews", () => {
    expect(descriptionBlocks("https://example.com/docs")).toEqual([
      { type: "link", url: "https://example.com/docs", label: "https://example.com/docs" },
    ]);
  });

  it("preserves blank lines and ignores unsafe links", () => {
    const blocks = descriptionBlocks(
      "First line\n\n[javascript:alert(1)](javascript:alert(1))\nLast line",
    );
    expect(blocks).toEqual([
      {
        type: "text",
        text: "First line\n\n[javascript:alert(1)](javascript:alert(1))\nLast line",
      },
    ]);
  });

  it("trims sentence punctuation from bare links", () => {
    expect(descriptionBlocks("See https://example.com/docs.")).toEqual([
      { type: "text", text: "See https://example.com/docs." },
    ]);
    expect(descriptionBlocks("https://example.com/docs.")).toEqual([
      {
        type: "link",
        url: "https://example.com/docs",
        label: "https://example.com/docs",
      },
    ]);
  });
});

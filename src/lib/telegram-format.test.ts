import { describe, expect, it } from "vitest";

import {
  buildTelegramAlertText,
  escapeTelegramHtml,
} from "@/lib/telegram-format";

const baseInput = {
  title: "Fix <bug> & polish",
  boardName: "Unity <Workspace>",
  listTitle: "QA & Report",
  actorName: "Alice",
  actionWithActor: "assigned this card to Bob",
  actionWithoutActor: "Assigned to Bob",
  includeActor: true,
  meta: ["Priority: High", "Status: Info"],
  includeMeta: true,
  comment: "Looks good <ready>",
  includeComment: true,
};

describe("Telegram alert formatting", () => {
  it("escapes Telegram HTML special characters", () => {
    expect(escapeTelegramHtml("a < b & c > d")).toBe(
      "a &lt; b &amp; c &gt; d",
    );
  });

  it("formats detailed alerts with clean section spacing", () => {
    expect(
      buildTelegramAlertText({ ...baseInput, format: "DETAILED" }),
    ).toBe(
      [
        "<b>Fix &lt;bug&gt; &amp; polish</b>\n<i>Unity &lt;Workspace&gt; › QA &amp; Report</i>",
        "<b>Alice</b> assigned this card to Bob",
        "<i>Priority: High</i>\n<i>Status: Info</i>",
        "<blockquote>Looks good &lt;ready&gt;</blockquote>",
      ].join("\n\n"),
    );
  });

  it("formats compact alerts and omits disabled sections", () => {
    expect(
      buildTelegramAlertText({
        ...baseInput,
        format: "COMPACT",
        includeActor: false,
        includeComment: false,
      }),
    ).toBe(
      [
        "<b>Fix &lt;bug&gt; &amp; polish</b>\n<i>Unity &lt;Workspace&gt; › QA &amp; Report</i>",
        "Assigned to Bob\n<i>Priority: High</i>\n<i>Status: Info</i>",
      ].join("\n\n"),
    );

    expect(
      buildTelegramAlertText({
        ...baseInput,
        format: "DETAILED",
        includeMeta: false,
        includeActor: false,
        includeComment: false,
      }),
    ).toBe(
      [
        "<b>Fix &lt;bug&gt; &amp; polish</b>\n<i>Unity &lt;Workspace&gt; › QA &amp; Report</i>",
        "Assigned to Bob",
      ].join("\n\n"),
    );
  });
});

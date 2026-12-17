import { describe, expect, it } from "vitest";

import {
  buildTelegramActionCopy,
  buildTelegramAlertText,
  escapeTelegramHtml,
} from "@/lib/telegram-format";

const baseInput = {
  title: "Fix <bug> & polish",
  boardName: "Unity <Workspace>",
  listTitle: "QA & Report",
  actorName: "Alice",
  actionByActor: "Assigned",
  actionWithoutActor: "Assigned",
  includeActor: true,
  handlers: ["Bob"],
  meta: ["Priority: High", "Due: Dec 20"],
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

  it("formats detailed alerts with a clean action and handler block", () => {
    expect(
      buildTelegramAlertText({ ...baseInput, format: "DETAILED" }),
    ).toBe(
      [
        "<b>Fix &lt;bug&gt; &amp; polish</b>\n<i>Unity &lt;Workspace&gt; › QA &amp; Report</i>",
        "• Assigned by <b>Alice</b>\n• Handled by Bob",
        "<i>Priority: High</i>\n<i>Due: Dec 20</i>",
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
        "• Assigned\n• Handled by Bob\n<i>Priority: High</i>\n<i>Due: Dec 20</i>",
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
        "• Assigned\n• Handled by Bob",
      ].join("\n\n"),
    );
  });

  it("omits missing handlers and trims long handler lists", () => {
    expect(
      buildTelegramAlertText({
        ...baseInput,
        format: "DETAILED",
        handlers: [],
        meta: [],
        includeMeta: false,
        comment: null,
        includeComment: false,
      }),
    ).toBe(
      [
        "<b>Fix &lt;bug&gt; &amp; polish</b>\n<i>Unity &lt;Workspace&gt; › QA &amp; Report</i>",
        "• Assigned by <b>Alice</b>",
      ].join("\n\n"),
    );

    expect(
      buildTelegramAlertText({
        ...baseInput,
        format: "DETAILED",
        handlers: ["Bob", "Sokha <Chan>", "Dara", "Maly"],
        meta: [],
        includeMeta: false,
        comment: null,
        includeComment: false,
      }),
    ).toContain(
      "• Assigned by <b>Alice</b>\n• Handled by Bob, Sokha &lt;Chan&gt;, Dara +1 more",
    );
  });
});

describe("Telegram alert action copy", () => {
  it("attributes actions to the actor with a byline", () => {
    expect(
      buildTelegramActionCopy({
        action: "card.created",
        eventType: "card.created",
      }),
    ).toEqual({ byActor: "Created", withoutActor: "New card created" });

    expect(
      buildTelegramActionCopy({
        action: "card.assigned",
        eventType: "card.assigned",
        assigneeName: "Alice Nguyen",
      }),
    ).toEqual({
      byActor: "Assigned",
      withoutActor: "Assigned",
    });

    expect(
      buildTelegramActionCopy({
        action: "card.unassigned",
        eventType: "card.assigned",
        assigneeName: "Bob",
      }),
    ).toEqual({
      byActor: "Unassigned from Bob",
      withoutActor: "Unassigned from Bob",
    });

    expect(
      buildTelegramActionCopy({
        action: "comment.created",
        eventType: "comment.created",
      }),
    ).toEqual({ byActor: "Commented", withoutActor: "New comment" });
  });

  it("describes completed cards as moves when completed by moving", () => {
    expect(
      buildTelegramActionCopy({
        action: "card.completed",
        eventType: "card.completed",
        moveTargetLabel: "Done",
      }),
    ).toEqual({ byActor: "Moved to Done", withoutActor: "Moved to Done" });

    expect(
      buildTelegramActionCopy({
        action: "card.completed",
        eventType: "card.completed",
      }),
    ).toEqual({ byActor: "Completed", withoutActor: "Card completed" });

    expect(
      buildTelegramActionCopy({
        action: "card.moved",
        eventType: "card.moved",
        moveTargetLabel: "Info",
      }),
    ).toEqual({ byActor: "Moved to Info", withoutActor: "Moved to Info" });

    expect(
      buildTelegramActionCopy({
        action: "card.reopened",
        eventType: "card.completed",
        moveTargetLabel: "Backlog",
      }),
    ).toEqual({
      byActor: "Reopened in Backlog",
      withoutActor: "Reopened in Backlog",
    });
  });
});

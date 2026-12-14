import { describe, expect, it } from "vitest";

import {
  parseTrelloBoard,
  TRELLO_APP_KEY,
  trelloApiDownloadUrl,
  trelloAuthorizeUrl,
  trelloDoneListId,
  trelloLabelColor,
  trelloListRole,
  trelloOAuthHeader,
} from "@/lib/trello-import";

const board = {
  name: "Unity Workspace",
  lists: [
    { id: "list-backlog", name: "Backlog", pos: 65_535, closed: false },
    { id: "list-completed", name: "Completed", pos: 131_071, closed: false },
    { id: "list-qa", name: "QA Report", pos: 196_607, closed: false },
    { id: "list-old", name: "Old ideas", pos: 262_143, closed: true },
  ],
  labels: [
    { id: "label-green", name: "Marketing", color: "green" },
    { id: "label-issue", name: "Issue", color: "red_dark" },
    { id: "label-empty", name: "", color: "sky" },
  ],
  members: [
    { id: "trello-a", fullName: "Vuthy Tourn", username: "vuthytourn" },
    { id: "trello-b", fullName: "", username: "channimey1" },
  ],
  cards: [
    {
      id: "card-1",
      name: "Build passkey",
      desc: "  Passkeys are easier.  ",
      idList: "list-backlog",
      pos: 16_384,
      closed: false,
      idLabels: ["label-green", "label-missing"],
      idMembers: ["trello-a"],
      idChecklists: ["checklist-1"],
      attachments: [
        {
          id: "attachment-1",
          name: "passkey.png",
          mimeType: "image/png",
          url: "https://trello.com/1/cards/card-1/attachments/attachment-1/download/passkey.png",
          previews: [
            {
              url: "https://trello.com/previews/passkey-150.webp",
              width: 150,
              height: 150,
              bytes: 100,
            },
            {
              url: "https://trello.com/previews/passkey-600.webp",
              width: 600,
              height: 400,
              bytes: 1_000,
            },
          ],
        },
      ],
    },
    {
      id: "card-2",
      name: "Ship it",
      desc: "",
      idList: "list-completed",
      pos: 32_768,
      closed: false,
      dueComplete: true,
      dateCompleted: "2026-12-11T03:41:58.873Z",
      idLabels: ["label-issue"],
      idMembers: ["trello-a", "trello-b"],
    },
    {
      id: "card-3",
      name: "Old card",
      desc: "Archived card",
      idList: "list-old",
      pos: 49_152,
      closed: true,
      idMembers: ["trello-b"],
    },
    {
      id: "card-4",
      name: "Missing list",
      idList: "list-missing",
      pos: 1,
      closed: false,
    },
  ],
  checklists: [
    {
      id: "checklist-1",
      idCard: "card-1",
      name: "Launch",
      pos: 1,
      checkItems: [
        { name: "Write docs", state: "complete", pos: 2 },
        { name: "Record demo", state: "incomplete", pos: 1 },
      ],
    },
  ],
};

describe("trello import parser", () => {
  it("normalizes board data and reports counts", () => {
    const data = parseTrelloBoard(board);

    expect(data.name).toBe("Unity Workspace");
    expect(data.counts).toMatchObject({
      lists: 3,
      archivedLists: 1,
      cards: 2,
      archivedCards: 1,
      labels: 3,
      members: 2,
      checklists: 1,
      attachments: 1,
      skippedCards: 1,
    });
    expect(data.lists.map((list) => list.title)).toEqual([
      "Backlog",
      "Completed",
      "QA Report",
      "Old ideas",
    ]);
  });

  it("maps Trello label colors and derives names for unnamed labels", () => {
    const data = parseTrelloBoard(board);

    expect(data.labels).toEqual([
      { id: "label-green", name: "Marketing", color: "#22C55E" },
      { id: "label-issue", name: "Issue", color: "#B91C1C" },
      { id: "label-empty", name: "Sky", color: "#0EA5E9" },
    ]);
    expect(trelloLabelColor("lime")).toBe("#84CC16");
    expect(trelloLabelColor("not-a-color")).toBe("#64748B");
  });

  it("keeps assignees, labels, checklists, and completion", () => {
    const data = parseTrelloBoard(board);
    const first = data.cards.find((card) => card.id === "card-1");
    const second = data.cards.find((card) => card.id === "card-2");

    expect(first).toMatchObject({
      title: "Build passkey",
      description: "Passkeys are easier.",
      archived: false,
      memberIds: ["trello-a"],
      labelIds: ["label-green"],
    });
    expect(first?.checklists[0].items).toEqual([
      { content: "Record demo", done: false },
      { content: "Write docs", done: true },
    ]);
    expect(first?.attachments).toEqual([
      {
        id: "attachment-1",
        name: "passkey.png",
        mimeType: "image/png",
        url: "https://trello.com/1/cards/card-1/attachments/attachment-1/download/passkey.png",
        previewUrl: "https://trello.com/previews/passkey-600.webp",
      },
    ]);
    expect(second).toMatchObject({
      completed: true,
      completedAt: "2026-12-11T03:41:58.873Z",
      archived: false,
    });
    expect(second?.memberIds).toEqual(["trello-a", "trello-b"]);
    expect(
      data.members.find((member) => member.id === "trello-a"),
    ).toMatchObject({
      name: "Vuthy Tourn",
      cardCount: 2,
    });
  });

  it("archives cards that live in a closed list", () => {
    const data = parseTrelloBoard(board);
    const archived = data.cards.find((card) => card.id === "card-3");

    expect(archived?.archived).toBe(true);
  });

  it("detects workflow roles from list names", () => {
    expect(trelloListRole("Completed")).toBe("done");
    expect(trelloListRole("Done ✅")).toBe("done");
    expect(trelloListRole("Bugs")).toBe("issue");
    expect(trelloListRole("Errors")).toBe("error");
    expect(trelloListRole("Questions")).toBeNull();
    expect(
      trelloDoneListId([
        { id: "a", title: "To Do", archived: false },
        { id: "b", title: "Completed", archived: false },
        { id: "c", title: "QA Report", archived: false },
      ]),
    ).toBe("b");
  });

  it("builds read-only Trello authorization URLs", () => {
    const url = new URL(
      trelloAuthorizeUrl({
        key: TRELLO_APP_KEY,
        returnUrl: "https://orbitask.example.com/trello/token",
      }),
    );
    expect(url.origin).toBe("https://trello.com");
    expect(url.pathname).toBe("/1/authorize");
    expect(url.searchParams.get("key")).toBe(TRELLO_APP_KEY);
    expect(url.searchParams.get("scope")).toBe("read");
    expect(url.searchParams.get("expiration")).toBe("1day");
    expect(url.searchParams.get("response_type")).toBe("token");
    expect(url.searchParams.get("return_url")).toBe(
      "https://orbitask.example.com/trello/token",
    );
    expect(
      new URL(trelloAuthorizeUrl({ key: "abc", expiration: "30days" }))
        .searchParams
        .get("expiration"),
    ).toBe("30days");
  });

  it("builds Trello API download URLs and OAuth headers", () => {
    const url = trelloApiDownloadUrl(
      "https://trello.com/1/cards/card-1/attachments/att-1/download/passkey.png",
    );
    expect(url?.origin).toBe("https://api.trello.com");
    expect(url?.pathname).toBe(
      "/1/cards/card-1/attachments/att-1/download/passkey.png",
    );
    expect(url?.searchParams.get("key")).toBeNull();
    expect(url?.searchParams.get("token")).toBeNull();
    expect(trelloOAuthHeader({ key: "key-123", token: "token-456" })).toBe(
      'OAuth oauth_consumer_key="key-123", oauth_token="token-456"',
    );
    expect(
      trelloApiDownloadUrl("https://example.com/1/cards/x/attachments/y"),
    ).toBeNull();
    expect(
      trelloApiDownloadUrl("http://trello.com/1/cards/x/attachments/y"),
    ).toBeNull();
  });

  it("rejects files that are not Trello board exports", () => {
    expect(() => parseTrelloBoard({ name: "Nope" })).toThrow(
      /doesn’t look like a Trello board export/,
    );
    expect(() => parseTrelloBoard(null)).toThrow(/does not contain/);
  });
});

import { describe, expect, it } from "vitest";

import {
  mapTrelloAccount,
  mapTrelloApiBoardToImportData,
  mapTrelloBoardSummaries,
} from "@/lib/trello-api-map";

describe("Trello API mapping", () => {
  it("maps account and open board summaries", () => {
    expect(
      mapTrelloAccount({
        id: "member-1",
        fullName: "Alice Nguyen",
        username: "alice",
        avatarUrl: "https://example.com/avatar.png",
      }),
    ).toEqual({
      id: "member-1",
      fullName: "Alice Nguyen",
      username: "alice",
      avatarUrl: "https://example.com/avatar.png",
    });

    const boards = mapTrelloBoardSummaries([
      {
        id: "older",
        name: "Older Board",
        closed: false,
        dateLastActivity: "2025-01-01T00:00:00.000Z",
      },
      {
        id: "newer",
        name: "Newer Board",
        closed: false,
        dateLastActivity: "2026-01-01T00:00:00.000Z",
      },
      { id: "closed", name: "Closed Board", closed: true },
    ]);
    expect(boards.map((board) => board.id)).toEqual(["newer", "older"]);
  });

  it("normalizes API board data into the existing import shape", () => {
    const data = mapTrelloApiBoardToImportData({
      board: { id: "board-1", name: "API Board" },
      lists: [
        { id: "list-a", name: "Backlog", pos: 100, closed: false },
        { id: "list-b", name: "Done", pos: 200, closed: false },
        { id: "list-old", name: "Old", pos: 300, closed: true },
      ],
      labels: [{ id: "label-1", name: "Issue", color: "red" }],
      members: [
        { id: "trello-a", fullName: "Alice Nguyen", username: "alice" },
      ],
      cards: [
        {
          id: "card-1",
          name: "Import this API card",
          desc: "Description",
          idList: "list-a",
          pos: 100,
          closed: false,
          due: "2026-01-02T00:00:00.000Z",
          dueComplete: false,
          idLabels: [{ id: "label-1" }],
          idMembers: [{ id: "trello-a" }],
          attachments: [
            {
              id: "attachment-1",
              name: "cover.png",
              mimeType: "image/png",
              url: "https://api.trello.com/1/cards/card-1/attachments/attachment-1/download/cover.png",
              previews: [],
            },
          ],
          checklists: [
            {
              id: "checklist-1",
              name: "Checks",
              pos: 1,
              checkItems: [
                { id: "item-1", name: "Verify import", state: "complete", pos: 1 },
              ],
            },
          ],
        },
        {
          id: "card-2",
          name: "Done card",
          desc: "",
          idList: "list-b",
          pos: 200,
          closed: false,
          dueComplete: true,
          idLabels: [],
          idMembers: [],
          checklists: [],
          attachments: [],
        },
      ],
    });

    expect(data.name).toBe("API Board");
    expect(data.counts).toMatchObject({
      lists: 2,
      archivedLists: 1,
      cards: 2,
      labels: 1,
      members: 1,
      attachments: 1,
      checklists: 1,
    });
    const card = data.cards.find((entry) => entry.id === "card-1");
    expect(card?.labelIds).toEqual(["label-1"]);
    expect(card?.memberIds).toEqual(["trello-a"]);
    expect(card?.checklists[0]?.items[0]).toMatchObject({
      content: "Verify import",
      done: true,
    });
    expect(card?.attachments[0]).toMatchObject({
      id: "attachment-1",
      name: "cover.png",
    });
    expect(data.cards.find((entry) => entry.id === "card-2")?.completed).toBe(
      true,
    );
    expect(data.members[0]).toMatchObject({
      id: "trello-a",
      name: "Alice Nguyen",
      username: "alice",
      cardCount: 1,
    });
  });
});

import "server-only";

import {
  mapTrelloAccount,
  mapTrelloApiBoardToImportData,
  mapTrelloBoardSummaries,
} from "@/lib/trello-api-map";
import {
  TRELLO_APP_KEY,
  trelloOAuthHeader,
  type TrelloAccountSummary,
  type TrelloApiAuth,
  type TrelloBoardSummary,
  type TrelloImportData,
} from "@/lib/trello-import";

export class TrelloApiError extends Error {
  status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "TrelloApiError";
    this.status = status;
  }
}

function trelloApiBase() {
  return (process.env.TRELLO_API_BASE?.trim() || "https://api.trello.com")
    .replace(/\/$/, "");
}

function errorForStatus(status: number) {
  if (status === 401) {
    return new TrelloApiError(
      "Trello access expired. Connect Trello again to continue.",
      status,
    );
  }
  if (status === 403) {
    return new TrelloApiError(
      "Trello denied access to this board. Reconnect Trello and approve read access.",
      status,
    );
  }
  if (status === 404) {
    return new TrelloApiError(
      "That Trello board could not be found or is no longer accessible.",
      status,
    );
  }
  if (status === 429) {
    return new TrelloApiError(
      "Trello is rate limiting requests. Wait a minute and try again.",
      status,
    );
  }
  return new TrelloApiError(
    `Trello returned an error (${status}). Try again in a moment.`,
    status,
  );
}

async function trelloGet(
  path: string,
  auth: TrelloApiAuth,
  query: Record<string, string> = {},
) {
  if (!path.startsWith("/")) {
    throw new TrelloApiError("Invalid Trello API path.");
  }
  const url = new URL(`${trelloApiBase()}/1${path}`);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: trelloOAuthHeader(auth),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new TrelloApiError("Trello took too long to respond. Try again.");
    }
    throw new TrelloApiError(
      "Could not reach Trello. Check your connection and try again.",
    );
  }
  if (!response.ok) {
    throw errorForStatus(response.status);
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new TrelloApiError("Trello returned an unreadable response.");
  }
}

export async function listTrelloBoardsForToken(
  auth: TrelloApiAuth,
): Promise<{ account: TrelloAccountSummary; boards: TrelloBoardSummary[] }> {
  const [accountRaw, boardsRaw] = await Promise.all([
    trelloGet("/members/me", auth, {
      fields: "id,fullName,username,avatarUrl",
    }),
    trelloGet("/members/me/boards", auth, {
      filter: "open",
      fields: "id,name,closed,dateLastActivity,url",
    }),
  ]);
  return {
    account: mapTrelloAccount(accountRaw),
    boards: mapTrelloBoardSummaries(boardsRaw),
  };
}

export async function fetchTrelloBoardImportData(
  boardId: string,
  auth: TrelloApiAuth,
): Promise<TrelloImportData> {
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(boardId)) {
    throw new TrelloApiError("Invalid Trello board ID.");
  }
  const encoded = encodeURIComponent(boardId);
  const [board, lists, labels, members, cards] = await Promise.all([
    trelloGet(`/boards/${encoded}`, auth, {
      fields: "id,name,closed",
    }),
    trelloGet(`/boards/${encoded}/lists`, auth, {
      filter: "all",
      fields: "id,name,pos,closed",
    }),
    trelloGet(`/boards/${encoded}/labels`, auth, {
      fields: "id,name,color",
      limit: "1000",
    }),
    trelloGet(`/boards/${encoded}/members`, auth, {
      fields: "id,fullName,username,avatarUrl",
    }),
    trelloGet(`/boards/${encoded}/cards`, auth, {
      filter: "all",
      fields: "all",
      attachments: "true",
      checklists: "all",
      limit: "1000",
    }),
  ]);

  if (Array.isArray(cards) && cards.length >= 1000) {
    throw new TrelloApiError(
      "This Trello board has too many cards to import directly. Export it as JSON and use the upload option instead.",
    );
  }

  return mapTrelloApiBoardToImportData({
    board,
    lists,
    labels,
    members,
    cards,
  });
}

export function trelloAuthForKey(token: string): TrelloApiAuth {
  return { key: TRELLO_APP_KEY, token };
}

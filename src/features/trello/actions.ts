"use server";

import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import {
  fetchTrelloBoardImportData,
  listTrelloBoardsForToken,
  trelloAuthForKey,
} from "@/lib/trello-api";
import type {
  TrelloAccountSummary,
  TrelloBoardSummary,
  TrelloImportData,
} from "@/lib/trello-import";

const tokenSchema = z
  .string()
  .trim()
  .min(1, "Connect Trello first.")
  .max(500, "Invalid Trello token.")
  .regex(/^[A-Za-z0-9]+$/, "Invalid Trello token.");

const boardIdSchema = z
  .string()
  .trim()
  .min(1, "Choose a Trello board.")
  .max(120, "Invalid Trello board.");

export async function listTrelloBoards(token: string): Promise<
  ActionResult<{
    account: TrelloAccountSummary;
    boards: TrelloBoardSummary[];
  }>
> {
  return safeAction(async () => {
    await requireUser();
    const validToken = tokenSchema.parse(token);
    return listTrelloBoardsForToken(trelloAuthForKey(validToken));
  });
}

export async function fetchTrelloBoardImport(input: {
  token: string;
  boardId: string;
}): Promise<ActionResult<TrelloImportData>> {
  return safeAction(async () => {
    await requireUser();
    const data = z
      .object({ token: tokenSchema, boardId: boardIdSchema })
      .parse(input);
    return fetchTrelloBoardImportData(
      data.boardId,
      trelloAuthForKey(data.token),
    );
  });
}

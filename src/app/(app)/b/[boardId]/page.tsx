import { notFound } from "next/navigation";

import { BoardView } from "@/features/boards/components/board-view";
import { resolveBoardView } from "@/lib/methodology";
import { getBoardAccess, requireUser } from "@/lib/auth";
import {
  getArchivedCards,
  getArchivedLists,
  getBoardActivity,
  getBoardData,
  getWorkspaceBoards,
} from "@/lib/queries";

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ card?: string; view?: string }>;
}) {
  const { boardId } = await params;
  const { card, view } = await searchParams;
  const user = await requireUser();

  const access = await getBoardAccess(user.id, boardId);
  if (!access) notFound();

  const board = await getBoardData(boardId, user.id);
  if (!board || board.archivedAt) notFound();

  const boardView = resolveBoardView(
    view ?? board.defaultView ?? undefined,
    board.methodology,
  );
  const [workspaceBoards, activity, archivedLists, archivedCards] =
    await Promise.all([
      getWorkspaceBoards(board.workspaceId, user.id),
      boardView === "dashboard"
        ? getBoardActivity(board.id)
        : Promise.resolve([]),
      getArchivedLists(board.id),
      getArchivedCards(board.id),
    ]);
  const workspaceBoardsForSwitcher = workspaceBoards.map((item) => ({
    id: item.id,
    name: item.name,
    coverType: item.coverType,
    coverPreset: item.coverPreset,
    coverImagePath: item.coverImagePath,
  }));

  return (
    <BoardView
      board={board}
      currentUser={{ id: user.id, name: user.name, image: user.image }}
      role={access.membership?.role ?? "MEMBER"}
      accessLevel={access.accessLevel}
      isBoardGuest={!access.membership}
      initialCardId={card ?? null}
      workspaceBoards={workspaceBoardsForSwitcher}
      view={boardView}
      showCompletedByDefault={board.showCompletedByDefault}
      archivedLists={archivedLists}
      archivedCards={archivedCards}
      activity={activity}
    />
  );
}

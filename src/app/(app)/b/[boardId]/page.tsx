import { notFound } from "next/navigation";

import { BoardView } from "@/features/boards/components/board-view";
import { getBoardAccess, requireUser } from "@/lib/auth";
import {
  getBoardData,
  getWorkspaceBoards,
  recordBoardView,
} from "@/lib/queries";

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ card?: string }>;
}) {
  const { boardId } = await params;
  const { card } = await searchParams;
  const user = await requireUser();

  const access = await getBoardAccess(user.id, boardId);
  if (!access) notFound();

  const board = await getBoardData(boardId, user.id);
  if (!board || board.archivedAt) notFound();

  await recordBoardView(boardId, user.id);

  const workspaceBoards = (
    await getWorkspaceBoards(board.workspaceId, user.id)
  ).map((item) => ({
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
      role={access.membership.role}
      initialCardId={card ?? null}
      workspaceBoards={workspaceBoards}
    />
  );
}

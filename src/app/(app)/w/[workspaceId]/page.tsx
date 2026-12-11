import { notFound } from "next/navigation";

import { BoardCard } from "@/features/boards/components/board-card";
import { CreateBoardTile } from "@/features/boards/components/create-board-tile";
import { InviteButton } from "@/features/workspaces/components/invite-button";
import { requireUser } from "@/lib/auth";
import {
  getWorkspaceBoards,
  getWorkspaceDetail,
} from "@/lib/queries";
import { getMembership } from "@/lib/workspace-access";

export default async function WorkspaceBoardsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const user = await requireUser();
  const membership = await getMembership(workspaceId, user.id);
  if (!membership) notFound();

  const [workspace, boards] = await Promise.all([
    getWorkspaceDetail(workspaceId),
    getWorkspaceBoards(workspaceId, user.id),
  ]);
  if (!workspace) notFound();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Boards</h2>
          <p className="text-sm text-muted-foreground">
            Everything your team is working on in this workspace.
          </p>
        </div>
        <InviteButton
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          canManage={membership.role !== "MEMBER"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {boards.map((board) => (
          <BoardCard
            key={board.id}
            board={board}
            starred={board.stars.length > 0}
            workspaceColor={workspace.color}
          />
        ))}
        <CreateBoardTile
          workspace={{
            id: workspace.id,
            name: workspace.name,
            color: workspace.color,
          }}
        />
      </div>
    </div>
  );
}

import { notFound } from "next/navigation";

import { SectionHeader } from "@/components/section-header";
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
    getWorkspaceDetail(workspaceId, user.id),
    getWorkspaceBoards(workspaceId, user.id),
  ]);
  if (!workspace) notFound();

  const canCreateBoard =
    membership.role !== "MEMBER" || workspace.membersCanCreateBoards;
  const canInvite =
    membership.role !== "MEMBER" || workspace.membersCanInvite;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Boards"
        description="Everything your team is working on in this workspace."
        actions={
          canInvite ? (
            <InviteButton
              workspaceId={workspace.id}
              workspaceName={workspace.name}
              canManage
              canInviteAdmins={membership.role !== "MEMBER"}
            />
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {boards.map((board) => (
          <BoardCard
            key={board.id}
            board={board}
            starred={board.stars.length > 0}
            workspaceColor={workspace.color}
            workspaceId={workspace.id}
            canManage={
              membership.role === "OWNER" || membership.role === "ADMIN"
            }
          />
        ))}
        {canCreateBoard && (
          <CreateBoardTile
            workspace={{
              id: workspace.id,
              name: workspace.name,
              color: workspace.color,
              defaultBoardVisibility: workspace.defaultBoardVisibility,
              defaultMethodology: workspace.defaultMethodology,
            }}
          />
        )}
      </div>
    </div>
  );
}

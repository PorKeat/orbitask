import Link from "next/link";
import type { Role } from "@prisma/client";
import { ArrowUpRight } from "lucide-react";

import { WorkspaceAvatar } from "@/components/user-avatar";
import { BoardCard } from "@/features/boards/components/board-card";
import { CreateBoardTile } from "@/features/boards/components/create-board-tile";
import type { WorkspaceOption } from "@/lib/types";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

type WorkspaceSectionData = {
  id: string;
  name: string;
  color: string;
  logoImagePath: string | null;
  defaultBoardVisibility?: "PRIVATE" | "WORKSPACE" | "PUBLIC";
  defaultMethodology?:
    | "KANBAN"
    | "SCRUM"
    | "SCRUMBAN"
    | "AGILE"
    | "WATERFALL"
    | "HYBRID";
  membersCanCreateBoards: boolean;
  members: Array<{ role: Role }>;
  boards: Array<{
    id: string;
    name: string;
    coverType: "GRADIENT" | "IMAGE";
    coverPreset: string;
    coverImagePath: string | null;
    stars: Array<{ boardId: string }>;
  }>;
};

export function WorkspaceSection({
  workspace,
  showActions = true,
  memberCount,
}: {
  workspace: WorkspaceSectionData;
  showActions?: boolean;
  memberCount?: number;
}) {
  const role = workspace.members[0]?.role;
  const canCreateBoard =
    workspace.membersCanCreateBoards ||
    role === "ADMIN" ||
    role === "OWNER";

  const option: WorkspaceOption = {
    id: workspace.id,
    name: workspace.name,
    color: workspace.color,
    defaultBoardVisibility: workspace.defaultBoardVisibility,
    defaultMethodology: workspace.defaultMethodology,
  };

  return (
    <section>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <WorkspaceAvatar
          name={workspace.name}
          color={workspace.color}
          image={workspaceLogoUrl(workspace)}
          className="size-7 rounded-md text-[11px]"
        />
        <div className="min-w-0 flex-1 overflow-hidden">
          <Link
            href={`/w/${workspace.id}`}
            title={workspace.name}
            className="block truncate text-sm font-semibold tracking-tight hover:underline"
          >
            {workspace.name}
          </Link>
          <p className="text-xs text-muted-foreground">
            {workspace.boards.length}{" "}
            {workspace.boards.length === 1 ? "board" : "boards"}
            {typeof memberCount === "number" && (
              <> · {memberCount} {memberCount === 1 ? "member" : "members"}</>
            )}
          </p>
        </div>

        {showActions && (
          <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
            <Link
              href={`/w/${workspace.id}`}
              className="flex items-center gap-1 transition-colors hover:text-foreground"
            >
              Open
              <ArrowUpRight className="size-3" />
            </Link>
            <Link
              href={`/w/${workspace.id}/members`}
              className="transition-colors hover:text-foreground"
            >
              Members
            </Link>
            <Link
              href={`/w/${workspace.id}/settings`}
              className="transition-colors hover:text-foreground"
            >
              Settings
            </Link>
          </div>
        )}
      </div>

      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
        {workspace.boards.map((board) => (
          <BoardCard
            key={board.id}
            board={board}
            starred={board.stars.length > 0}
            workspaceColor={workspace.color}
            compact
            workspaceId={workspace.id}
            canManage={role === "OWNER" || role === "ADMIN"}
          />
        ))}
        {canCreateBoard && (
          <CreateBoardTile workspace={option} className="min-h-24" />
        )}
      </div>
    </section>
  );
}

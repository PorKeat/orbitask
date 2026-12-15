import { notFound } from "next/navigation";

import { SectionHeader } from "@/components/section-header";
import { ArchivedBoards } from "@/features/workspaces/components/archived-boards";
import { WorkspaceTelegramSection } from "@/features/integrations/components/workspace-telegram-section";
import {
  WorkspaceDangerZone,
  WorkspaceSettingsForm,
} from "@/features/workspaces/components/workspace-settings-form";
import { requireUser } from "@/lib/auth";
import { getArchivedBoards, getWorkspaceDetail } from "@/lib/queries";
import { getMembership } from "@/lib/workspace-access";

export default async function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const user = await requireUser();
  const membership = await getMembership(workspaceId, user.id);
  if (!membership) notFound();
  const [workspace, archivedBoards] = await Promise.all([
    getWorkspaceDetail(workspaceId, user.id),
    getArchivedBoards(workspaceId, user.id),
  ]);
  if (!workspace) notFound();

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Settings"
        description="Manage how this workspace looks and who controls it."
      />
      <WorkspaceSettingsForm
        workspaceId={workspace.id}
        name={workspace.name}
        color={workspace.color}
        logoImagePath={workspace.logoImagePath}
        description={workspace.description}
        defaultBoardVisibility={workspace.defaultBoardVisibility}
        defaultMethodology={workspace.defaultMethodology}
        membersCanCreateBoards={workspace.membersCanCreateBoards}
        membersCanInvite={workspace.membersCanInvite}
        canManage={membership.role !== "MEMBER"}
      />
      <WorkspaceTelegramSection
        workspaceId={workspace.id}
        userId={user.id}
        canManage={membership.role !== "MEMBER"}
      />
      <ArchivedBoards
        boards={archivedBoards}
        canManage={membership.role !== "MEMBER"}
      />
      <WorkspaceDangerZone
        workspaceId={workspace.id}
        isOwner={membership.role === "OWNER"}
      />
    </div>
  );
}

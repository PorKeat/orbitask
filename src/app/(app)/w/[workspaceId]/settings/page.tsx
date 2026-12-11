import { notFound } from "next/navigation";

import { WorkspaceSettingsForm } from "@/features/workspaces/components/workspace-settings-form";
import { requireUser } from "@/lib/auth";
import { getWorkspaceDetail } from "@/lib/queries";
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
  const workspace = await getWorkspaceDetail(workspaceId);
  if (!workspace) notFound();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Settings</h2>
        <p className="text-sm text-muted-foreground">
          Manage how this workspace looks and who controls it.
        </p>
      </div>
      <WorkspaceSettingsForm
        workspaceId={workspace.id}
        name={workspace.name}
        color={workspace.color}
        canManage={membership.role !== "MEMBER"}
        isOwner={membership.role === "OWNER"}
      />
    </div>
  );
}

import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { EmptyWorkspaceState } from "@/features/workspaces/components/empty-workspace-state";
import { WorkspaceSection } from "@/features/workspaces/components/workspace-section";
import { requireUser } from "@/lib/auth";
import { getBoardsForUser } from "@/lib/queries";

export default async function BoardsPage() {
  const user = await requireUser();
  const workspaces = await getBoardsForUser(user.id);

  return (
    <PageContainer>
      <PageHeader
        title="All boards"
        description="Every board across your workspaces, grouped and ready to open."
      />

      {workspaces.length === 0 ? (
        <EmptyWorkspaceState />
      ) : (
        <div className="space-y-10">
          {workspaces.map((workspace) => (
            <WorkspaceSection
              key={workspace.id}
              workspace={workspace}
              showActions={false}
            />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

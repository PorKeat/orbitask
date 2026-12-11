import { EmptyWorkspaceState } from "@/features/workspaces/components/empty-workspace-state";
import { WorkspaceSection } from "@/features/workspaces/components/workspace-section";
import { requireUser } from "@/lib/auth";
import { getBoardsForUser } from "@/lib/queries";

export default async function BoardsPage() {
  const user = await requireUser();
  const workspaces = await getBoardsForUser(user.id);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="mb-7">
        <h1 className="text-[26px] font-semibold tracking-tight sm:text-[28px]">
          All boards
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every board across your workspaces, grouped and ready to open.
        </p>
      </header>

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
    </div>
  );
}

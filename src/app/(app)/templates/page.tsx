import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { EmptyWorkspaceState } from "@/features/workspaces/components/empty-workspace-state";
import { TemplateCard } from "@/features/templates/components/template-card";
import { requireUser } from "@/lib/auth";
import { getSidebarWorkspaces } from "@/lib/queries";
import { BOARD_TEMPLATES } from "@/lib/templates";
import type { WorkspaceOption } from "@/lib/types";

export default async function TemplatesPage() {
  const user = await requireUser();
  const workspaces = await getSidebarWorkspaces(user.id);
  const options: WorkspaceOption[] = workspaces.map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    color: workspace.color,
  }));

  return (
    <PageContainer>
      <PageHeader
        title="Templates"
        description={
          options.length === 0
            ? "Create a workspace first, then start your board with a proven structure."
            : "Start fast with a proven board structure. Each template adds lists and color-coded labels you can edit."
        }
      />

      {options.length === 0 ? (
        <EmptyWorkspaceState />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {BOARD_TEMPLATES.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              workspaces={options}
              className="h-full"
            />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

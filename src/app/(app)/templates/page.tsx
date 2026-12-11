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
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="mb-6">
        <h1 className="text-[26px] font-semibold tracking-tight sm:text-[28px]">
          Templates
        </h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          {options.length === 0
            ? "Create a workspace first, then start your board with a proven structure."
            : "Start fast with a proven board structure. Each template adds lists and color-coded labels you can edit."}
        </p>
      </header>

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
    </div>
  );
}

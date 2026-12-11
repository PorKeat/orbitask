"use client";

import { useState } from "react";

import { CreateBoardDialog } from "@/features/boards/components/create-board-dialog";
import { TemplatePreview } from "@/features/templates/components/template-preview";
import type { BoardTemplate } from "@/lib/templates";
import type { WorkspaceOption } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TemplateCard({
  template,
  workspaces,
  className,
}: {
  template: BoardTemplate;
  workspaces: WorkspaceOption[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "group overflow-hidden rounded-lg border border-border/70 bg-card text-left transition-colors duration-200 hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        <TemplatePreview template={template} />
        <div className="space-y-1 p-4">
          <p className="text-sm font-semibold tracking-tight">{template.name}</p>
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {template.description}
          </p>
        </div>
      </button>

      <CreateBoardDialog
        open={open}
        onOpenChange={setOpen}
        workspaces={workspaces}
        templateId={template.id}
        defaultName={template.name}
        title={`Use the ${template.name} template`}
        description="Choose a workspace and name your board. Columns and labels are ready to go."
      />
    </>
  );
}

"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";

import { CreateBoardDialog } from "@/features/boards/components/create-board-dialog";
import type { BoardTemplate } from "@/lib/templates";
import type { WorkspaceOption } from "@/lib/types";

export function TemplateMiniRow({
  template,
  workspaces,
}: {
  template: BoardTemplate;
  workspaces: WorkspaceOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      >
        <span
          className="size-8 shrink-0 rounded-md ring-1 ring-black/10"
          style={{ background: template.gradient }}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {template.name}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {template.lists.length} columns · labels ready
          </span>
        </span>
        <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-muted-foreground" />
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

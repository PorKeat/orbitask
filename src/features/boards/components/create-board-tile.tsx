"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Plus } from "lucide-react";

import type { WorkspaceOption } from "@/lib/types";
import { cn } from "@/lib/utils";

const CreateBoardDialog = dynamic(() =>
  import("@/features/boards/components/create-board-dialog").then(
    (module) => module.CreateBoardDialog,
  ),
);

export function CreateBoardTile({
  workspace,
  className,
}: {
  workspace: WorkspaceOption;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "group flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 text-sm text-muted-foreground transition-colors hover:border-foreground/25 hover:bg-muted/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        <Plus className="size-4" />
        <span className="font-medium">Create new board</span>
        <span className="text-[11px] text-muted-foreground/70">
          in {workspace.name}
        </span>
      </button>

      {open && (
        <CreateBoardDialog
          open
          onOpenChange={setOpen}
          workspaces={[workspace]}
          defaultWorkspaceId={workspace.id}
        />
      )}
    </>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderPlus,
  LayoutGrid,
  LayoutTemplate,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CreateBoardDialog } from "@/features/boards/components/create-board-dialog";
import { CreateWorkspaceDialog } from "@/features/workspaces/components/create-workspace-dialog";
import type { WorkspaceOption } from "@/lib/types";

export function CreateMenu({ workspaces }: { workspaces: WorkspaceOption[] }) {
  const router = useRouter();
  const [boardOpen, setBoardOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="lg"
            aria-label="Create"
            className="gap-1.5 bg-primary px-2 text-primary-foreground shadow-none hover:bg-primary/90 sm:px-2.5"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Create</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onSelect={() => {
              if (workspaces.length === 0) {
                setWorkspaceOpen(true);
              } else {
                setBoardOpen(true);
              }
            }}
          >
            <LayoutGrid className="size-4" />
            New board
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setWorkspaceOpen(true)}>
            <FolderPlus className="size-4" />
            New workspace
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => router.push("/templates")}>
            <LayoutTemplate className="size-4" />
            Browse templates
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateBoardDialog
        open={boardOpen}
        onOpenChange={setBoardOpen}
        workspaces={workspaces}
      />
      <CreateWorkspaceDialog
        open={workspaceOpen}
        onOpenChange={setWorkspaceOpen}
      />
    </>
  );
}

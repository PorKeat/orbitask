"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createBoard } from "@/features/boards/actions";
import type { WorkspaceOption } from "@/lib/types";

export function CreateBoardDialog({
  open,
  onOpenChange,
  workspaces,
  defaultWorkspaceId,
  templateId,
  defaultName,
  title = "Create a board",
  description = "Boards keep your team's work moving. You can change everything later.",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: WorkspaceOption[];
  defaultWorkspaceId?: string;
  templateId?: string;
  defaultName?: string;
  title?: string;
  description?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(defaultName ?? "");
  const [workspaceId, setWorkspaceId] = useState(
    defaultWorkspaceId ?? workspaces[0]?.id ?? "",
  );

  useEffect(() => {
    if (!open) return;
    setName(defaultName ?? "");
    setWorkspaceId(defaultWorkspaceId ?? workspaces[0]?.id ?? "");
  }, [open, defaultName, defaultWorkspaceId, workspaces]);

  function submit() {
    if (!name.trim()) {
      toast.error("Give your board a name.");
      return;
    }
    if (!workspaceId) {
      toast.error("Create a workspace first.");
      return;
    }
    startTransition(async () => {
      const result = await createBoard({
        workspaceId,
        name,
        coverPreset: "ocean",
        templateId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board created.");
      onOpenChange(false);
      router.push(`/b/${result.data.boardId}`);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="board-name">Board name</Label>
            <Input
              id="board-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Website launch"
              maxLength={80}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </div>

          <div className="space-y-2">
            <Label>Workspace</Label>
            <Select value={workspaceId} onValueChange={setWorkspaceId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose a workspace" />
              </SelectTrigger>
              <SelectContent>
                {workspaces.map((workspace) => (
                  <SelectItem key={workspace.id} value={workspace.id}>
                    <span
                      className="size-2.5 rounded-sm"
                      style={{ backgroundColor: workspace.color }}
                    />
                    {workspace.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !workspaces.length}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowUpRight className="size-4" />}
            Create board
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

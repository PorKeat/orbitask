"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { BoardVisibility } from "@prisma/client";
import { Check, Hand, LayoutGrid, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { BoardVisibilitySelect } from "@/features/boards/components/board-visibility-select";
import {
  BOARD_COVERS,
  coverStyle,
  type CoverPreset,
} from "@/lib/covers";
import { methodologyProfile } from "@/lib/methodology";
import type { WorkspaceOption } from "@/lib/types";
import { cn } from "@/lib/utils";

const COVER_PRESETS = Object.entries(BOARD_COVERS) as Array<
  [CoverPreset, (typeof BOARD_COVERS)[CoverPreset]]
>;

export function CreateBoardDialog({
  open,
  onOpenChange,
  workspaces,
  defaultWorkspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: WorkspaceOption[];
  defaultWorkspaceId?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [workspaceId, setWorkspaceId] = useState(
    defaultWorkspaceId ?? workspaces[0]?.id ?? "",
  );
  const [methodology, setMethodology] = useState("KANBAN");
  const [coverPreset, setCoverPreset] = useState<CoverPreset>("orbit");
  const [visibility, setVisibility] =
    useState<BoardVisibility>("WORKSPACE");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initial =
      workspaces.find(
        (workspace) => workspace.id === defaultWorkspaceId,
      ) ?? workspaces[0];
    setName("");
    setWorkspaceId(initial?.id ?? "");
    setMethodology(initial?.defaultMethodology ?? "KANBAN");
    setCoverPreset("orbit");
    setVisibility(initial?.defaultBoardVisibility ?? "WORKSPACE");
    setTouched(false);
  }, [open, defaultWorkspaceId, workspaces]);

  function changeWorkspace(nextWorkspaceId: string) {
    setWorkspaceId(nextWorkspaceId);
    const workspace = workspaces.find(
      (entry) => entry.id === nextWorkspaceId,
    );
    if (workspace?.defaultMethodology) {
      setMethodology(workspace.defaultMethodology);
    }
    if (workspace?.defaultBoardVisibility) {
      setVisibility(workspace.defaultBoardVisibility);
    }
  }

  const selectedWorkspace = workspaces.find(
    (workspace) => workspace.id === workspaceId,
  );
  const profile = methodologyProfile(methodology);
  const showTitleError = touched && !name.trim();
  const canCreate = Boolean(name.trim() && workspaceId && !pending);

  function submit() {
    setTouched(true);
    if (!name.trim()) return;
    if (!workspaceId) {
      toast.error("Create a workspace first.");
      return;
    }
    startTransition(async () => {
      const result = await createBoard({
        workspaceId,
        name,
        coverPreset,
        methodology: methodology as
          | "KANBAN"
          | "SCRUM"
          | "SCRUMBAN"
          | "AGILE"
          | "WATERFALL"
          | "HYBRID",
        visibility,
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
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Create board</DialogTitle>
          <DialogDescription className="sr-only">
            Choose a cover, title, workspace, and visibility for the new board.
          </DialogDescription>
        </DialogHeader>

        <div
          aria-hidden
          className="relative h-40 overflow-hidden rounded-xl border border-border/60"
          style={{ backgroundImage: coverStyle(coverPreset) }}
        >
          <div className="absolute inset-0 bg-black/10" />
          <div className="absolute inset-x-5 top-5 flex gap-2.5">
            {[0, 1, 2].map((column) => (
              <div
                key={column}
                className="min-w-0 flex-1 rounded-lg bg-white/90 p-2 shadow-sm"
              >
                <div className="mb-2 h-1.5 w-6 rounded-full bg-slate-300" />
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="mb-1.5 rounded bg-slate-100 p-1.5 last:mb-0"
                  >
                    <div className="h-1.5 w-3/4 rounded-full bg-slate-300" />
                    <div className="mt-1 h-1 w-1/2 rounded-full bg-slate-200" />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="absolute top-2 left-1/2 -translate-x-1/2 rounded-md bg-white/20 p-1.5 backdrop-blur-sm">
            <LayoutGrid className="size-4 text-white" />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Background</Label>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {COVER_PRESETS.map(([preset, cover]) => {
              const selected = coverPreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-label={`${cover.label} cover`}
                  aria-pressed={selected}
                  title={cover.label}
                  onClick={() => setCoverPreset(preset)}
                  className={cn(
                    "relative h-11 overflow-hidden rounded-lg border-2 transition-[border-color,transform] duration-150",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                    selected
                      ? "border-foreground/70"
                      : "border-transparent hover:border-border",
                  )}
                  style={{ backgroundImage: cover.css }}
                >
                  {selected && (
                    <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-white text-slate-900 shadow-sm">
                      <Check className="size-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="board-name">
            Board title <span className="text-destructive">*</span>
          </Label>
          <Input
            id="board-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setTouched(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="e.g. Website launch"
            maxLength={80}
            autoFocus
            aria-invalid={showTitleError}
            aria-describedby={showTitleError ? "board-name-error" : undefined}
            className="h-11"
          />
          {showTitleError && (
            <p
              id="board-name-error"
              role="alert"
              className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400"
            >
              <Hand className="size-3.5 shrink-0" />
              Board title is required
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="board-workspace">Workspace</Label>
          <Select value={workspaceId} onValueChange={changeWorkspace}>
            <SelectTrigger
              id="board-workspace"
              size="lg"
              className="w-full"
            >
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

        <div className="space-y-1.5">
          <Label id="board-visibility-label">Visibility</Label>
          <BoardVisibilitySelect
            value={visibility}
            onChange={setVisibility}
            workspaceName={selectedWorkspace?.name ?? "this"}
            labelId="board-visibility-label"
            className="h-11"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="board-methodology">Methodology</Label>
          <Select value={methodology} onValueChange={setMethodology}>
            <SelectTrigger
              id="board-methodology"
              size="lg"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="KANBAN">Kanban — continuous flow</SelectItem>
              <SelectItem value="SCRUM">Scrum — sprints and backlog</SelectItem>
              <SelectItem value="SCRUMBAN">
                Scrumban — sprints plus WIP limits
              </SelectItem>
              <SelectItem value="AGILE">
                Agile / XP — stories and iterations
              </SelectItem>
              <SelectItem value="WATERFALL">
                Waterfall — phases and milestones
              </SelectItem>
              <SelectItem value="HYBRID">
                Hybrid — board plus milestones
              </SelectItem>
            </SelectContent>
          </Select>
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium">Recommended setup</p>
              <span className="text-[10px] text-muted-foreground">
                {profile.cadence}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.lists.map((list) => (
                <span
                  key={list.title}
                  className="rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                >
                  {list.title}
                  {list.wipLimit ? ` · WIP ${list.wipLimit}` : ""}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              {profile.shortDescription}
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <Button
            onClick={submit}
            disabled={!canCreate}
            className="h-10 w-full"
            aria-label="Create board"
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Create
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            You can change the cover, visibility, and methodology later.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

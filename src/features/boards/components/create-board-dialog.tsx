"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { BoardVisibility } from "@prisma/client";
import { Check, Hand, Loader2, Plus, Upload, Workflow } from "lucide-react";
import { useDropzone } from "react-dropzone";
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
import { TrelloImportPanel } from "@/features/boards/components/trello-import-dialog";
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

function viewLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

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
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const coverPreviewRef = useRef<string | null>(null);
  const [visibility, setVisibility] =
    useState<BoardVisibility>("WORKSPACE");
  const [touched, setTouched] = useState(false);
  const [mode, setMode] = useState<"create" | "import">("create");

  const coverDropzone = useDropzone({
    accept: {
      "image/png": [],
      "image/jpeg": [],
      "image/webp": [],
      "image/gif": [],
    },
    maxFiles: 1,
    maxSize: 15 * 1024 * 1024,
    disabled: pending,
    noClick: true,
    onDrop: (files) => {
      const file = files[0];
      if (file) chooseCoverFile(file);
    },
    onDropRejected: () =>
      toast.error("Use a PNG, JPG, WebP, or GIF under 15 MB."),
  });

  useEffect(() => {
    if (!open) return;
    const initial =
      workspaces.find(
        (workspace) => workspace.id === defaultWorkspaceId,
      ) ?? workspaces[0];
    if (coverPreviewRef.current) {
      URL.revokeObjectURL(coverPreviewRef.current);
      coverPreviewRef.current = null;
    }
    setName("");
    setWorkspaceId(initial?.id ?? "");
    setMethodology(initial?.defaultMethodology ?? "KANBAN");
    setCoverPreset("orbit");
    setCoverFile(null);
    setCoverPreview(null);
    setVisibility(initial?.defaultBoardVisibility ?? "WORKSPACE");
    setTouched(false);
    setMode("create");
  }, [open, defaultWorkspaceId, workspaces]);

  useEffect(() => {
    return () => {
      if (coverPreviewRef.current) {
        URL.revokeObjectURL(coverPreviewRef.current);
        coverPreviewRef.current = null;
      }
    };
  }, []);

  function chooseCoverFile(file: File) {
    if (coverPreviewRef.current) {
      URL.revokeObjectURL(coverPreviewRef.current);
    }
    const url = URL.createObjectURL(file);
    coverPreviewRef.current = url;
    setCoverFile(file);
    setCoverPreview(url);
  }

  function clearCoverFile() {
    if (coverPreviewRef.current) {
      URL.revokeObjectURL(coverPreviewRef.current);
      coverPreviewRef.current = null;
    }
    setCoverFile(null);
    setCoverPreview(null);
  }

  function choosePreset(preset: CoverPreset) {
    clearCoverFile();
    setCoverPreset(preset);
  }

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
  const previewLists = profile.lists.slice(0, 4);
  const extraLists = profile.lists.length - previewLists.length;
  const featureChips = [
    `${profile.lists.length} lists`,
    profile.features.sprints ? "Sprints" : null,
    profile.features.backlog ? "Backlog" : null,
    profile.features.wipLimits ? "WIP limits" : null,
    profile.features.milestones ? "Milestones" : null,
    profile.features.acceptanceCriteria ? "Acceptance criteria" : null,
  ].filter((chip): chip is string => Boolean(chip));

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

      let coverError: string | null = null;
      if (coverFile) {
        const form = new FormData();
        form.append("file", coverFile);
        form.append("boardId", result.data.boardId);
        form.append("kind", "cover");
        const response = await fetch("/api/upload", {
          method: "POST",
          body: form,
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as
            | { error?: string }
            | null;
          coverError = payload?.error ?? "The cover could not be uploaded.";
        }
      }

      if (coverError) {
        toast.warning(`Board created, but the cover was not saved: ${coverError}`);
      } else {
        toast.success("Board created.");
      }
      onOpenChange(false);
      router.push(`/b/${result.data.boardId}`);
      router.refresh();
    });
  }

  function closeDialog() {
    setMode("create");
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setMode("create");
        onOpenChange(next);
      }}
    >
      {mode === "import" ? (
        <TrelloImportPanel
          workspaceId={workspaceId}
          workspaceName={selectedWorkspace?.name ?? "this workspace"}
          onClose={closeDialog}
          onBack={() => setMode("create")}
        />
      ) : (
        <DialogContent className="h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:h-[min(92dvh,640px)] sm:max-w-[960px]">
        <div className="flex h-full min-h-0 flex-col">
          <DialogHeader className="shrink-0 gap-1 border-b border-border/70 px-5 py-4 pr-14">
            <DialogTitle>Create board</DialogTitle>
            <DialogDescription className="text-xs">
              Set up the basics now — you can change the cover, visibility,
              and methodology later.
            </DialogDescription>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:overflow-hidden">
            <div className="border-b border-border/70 bg-muted/20 p-4 md:min-h-0 md:overflow-y-auto md:border-r md:border-b-0">
              <div className="space-y-4">
                <div className="relative">
                  <div
                    {...coverDropzone.getRootProps({ tabIndex: -1 })}
                    aria-hidden
                    className={cn(
                      "relative h-44 overflow-hidden rounded-xl border border-border/60 transition-colors md:h-52",
                      coverDropzone.isDragActive &&
                        "border-primary ring-2 ring-primary/40",
                    )}
                    style={
                      coverPreview
                        ? {
                            backgroundImage: `url(${coverPreview})`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                          }
                        : { backgroundImage: coverStyle(coverPreset) }
                    }
                  >
                    <input {...coverDropzone.getInputProps()} />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/5 to-black/20" />

                    <div className="absolute inset-x-4 top-3.5 min-w-0 pr-32">
                      <p
                        className={cn(
                          "truncate text-sm font-semibold text-white drop-shadow-sm",
                          !name.trim() && "text-white/70",
                        )}
                      >
                        {name.trim() || "Untitled board"}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] font-medium text-white/75">
                        {profile.label}
                        {selectedWorkspace
                          ? ` · ${selectedWorkspace.name}`
                          : ""}
                      </p>
                    </div>

                    <div className="absolute inset-x-3.5 top-14 bottom-3.5 flex gap-1.5">
                      {previewLists.map((list) => (
                        <div
                          key={list.title}
                          className="min-w-0 flex-1 rounded-md bg-white/95 p-1.5 shadow-sm"
                        >
                          <p className="mb-1.5 truncate text-[8px] font-semibold text-slate-500">
                            {list.title}
                          </p>
                          <div className="space-y-1">
                            {[0, 1, 2, 3, 4].map((row) => (
                              <div
                                key={row}
                                className={cn(
                                  "rounded bg-slate-100 p-1",
                                  row === 4 && "hidden md:block",
                                )}
                              >
                                <div className="h-1 w-3/4 rounded-full bg-slate-300" />
                                <div className="mt-0.5 h-1 w-1/2 rounded-full bg-slate-200" />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                      {extraLists > 0 && (
                        <div className="grid min-w-0 flex-1 place-items-center rounded-md bg-white/25">
                          <span className="text-[9px] font-medium text-white/85">
                            +{extraLists}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => coverDropzone.open()}
                    className="absolute top-2.5 right-2.5 h-7 gap-1.5 rounded-md px-2 text-[11px] shadow-sm"
                  >
                    <Upload className="size-3.5" />
                    {coverFile ? "Replace image" : "Upload image"}
                  </Button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label>Background</Label>
                    {coverFile ? (
                      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        Custom image
                        <span aria-hidden>·</span>
                        <button
                          type="button"
                          onClick={clearCoverFile}
                          className="rounded-sm underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          Use gradient
                        </button>
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {BOARD_COVERS[coverPreset].label}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {COVER_PRESETS.map(([preset, cover]) => {
                      const selected = !coverFile && coverPreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          aria-label={`${cover.label} cover`}
                          aria-pressed={selected}
                          title={cover.label}
                          onClick={() => choosePreset(preset)}
                          className={cn(
                            "relative h-9 overflow-hidden rounded-lg border-2 transition-[border-color,transform] duration-150",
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

                <div className="hidden rounded-lg border border-border/70 bg-background/70 p-3 md:block">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold">{profile.label}</p>
                    <span className="text-[10px] text-muted-foreground">
                      {profile.cadence}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {profile.shortDescription}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {featureChips.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-md border border-border/60 bg-muted/30 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="min-w-0 p-4 sm:p-5 md:min-h-0 md:overflow-y-auto">
              <div className="space-y-5">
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
                    aria-describedby={
                      showTitleError ? "board-name-error" : undefined
                    }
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
                      <span
                        aria-hidden
                        className="size-2.5 shrink-0 rounded-sm"
                        style={{
                          backgroundColor:
                            selectedWorkspace?.color ??
                            "var(--muted-foreground)",
                        }}
                      />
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
                    size="lg"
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
                      <Workflow
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="KANBAN">
                        Kanban — continuous flow
                      </SelectItem>
                      <SelectItem value="SCRUM">
                        Scrum — sprints and backlog
                      </SelectItem>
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
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Opens in {viewLabel(profile.defaultView)} view ·{" "}
                    {profile.lists.length} lists ·{" "}
                    {profile.features.wipLimits
                      ? "WIP limits on"
                      : "WIP limits off"}
                  </p>
                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    <Workflow className="mt-0.5 size-3.5 shrink-0" />
                    After creating, open Board flow to add Done, Issue, Error,
                    or custom steps and connect the path.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-4 py-3 sm:px-5">
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1.5"
              onClick={() => setMode("import")}
              disabled={pending}
            >
              <Upload className="size-4" />
              Import from Trello
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                className="h-9"
                onClick={closeDialog}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={submit}
                disabled={!canCreate}
                className="h-9 min-w-28"
                aria-label="Create board"
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Create
              </Button>
            </div>
          </footer>
        </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

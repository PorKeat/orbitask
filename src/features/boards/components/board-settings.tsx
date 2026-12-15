"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import {
  Archive,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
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
import { Textarea } from "@/components/ui/textarea";
import {
  archiveBoard,
  deleteBoard,
  removeBoardLogo,
  updateBoard,
} from "@/features/boards/actions";
import { BoardLogo } from "@/features/boards/components/board-logo";
import { createLabel, deleteLabel, updateLabel } from "@/features/labels/actions";
import type { BoardLabel } from "@/features/boards/types";
import { BOARD_COVERS, LABEL_COLORS, readableOn } from "@/lib/covers";
import { methodologyProfile } from "@/lib/methodology";
import { cn } from "@/lib/utils";

export function BoardCoverDialog({
  boardId,
  coverPreset,
  open,
  onOpenChange,
}: {
  boardId: string;
  coverPreset: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);

  const dropzone = useDropzone({
    accept: { "image/*": [] },
    maxFiles: 1,
    maxSize: 15 * 1024 * 1024,
    disabled: uploading,
    onDrop: async (files) => {
      const file = files[0];
      if (!file) return;
      setUploading(true);
      try {
        const form = new FormData();
        form.append("file", file);
        form.append("boardId", boardId);
        form.append("kind", "cover");
        const response = await fetch("/api/upload", { method: "POST", body: form });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Upload failed");
        toast.success("Board background updated.");
        onOpenChange(false);
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Upload failed.");
      } finally {
        setUploading(false);
      }
    },
    onDropRejected: () => toast.error("Use an image under 15 MB."),
  });

  function choosePreset(preset: string) {
    startTransition(async () => {
      const result = await updateBoard({
        boardId,
        coverPreset: preset,
        useCoverBackground: true,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board background updated.");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Board background</DialogTitle>
          <DialogDescription>
            Pick a gradient or upload an image for the board background.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-3">
          {Object.entries(BOARD_COVERS).map(([key, cover]) => (
            <button
              key={key}
              type="button"
              onClick={() => choosePreset(key)}
              disabled={pending}
              aria-pressed={coverPreset === key}
              className={cn(
                "group overflow-hidden rounded-lg ring-offset-2 ring-offset-popover transition-all hover:scale-[1.02]",
                coverPreset === key ? "ring-2 ring-primary" : "ring-1 ring-border",
              )}
            >
              <span
                className="block h-16 w-full"
                style={{ backgroundImage: cover.css }}
              />
              <span className="block bg-muted/50 px-2 py-1.5 text-left text-[11px] font-medium">
                {cover.label}
              </span>
            </button>
          ))}
        </div>

        <div className="my-1 flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs font-medium text-muted-foreground">
            or upload
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <div
          {...dropzone.getRootProps()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 py-8 text-center transition-colors hover:border-primary/50 hover:bg-muted/30",
            dropzone.isDragActive && "border-primary bg-primary/10",
          )}
        >
          <input {...dropzone.getInputProps()} />
          {uploading ? (
            <Loader2 className="size-6 animate-spin text-primary" />
          ) : (
            <span className="grid size-10 place-items-center rounded-full bg-muted">
              <Upload className="size-4 text-muted-foreground" />
            </span>
          )}
          <p className="text-sm font-medium">
            {uploading ? "Uploading…" : "Drop an image or click to upload"}
          </p>
          <p className="text-xs text-muted-foreground">
            PNG, JPG, WebP or GIF · max 15 MB
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function BoardLogoDialog({
  boardId,
  boardName,
  coverPreset,
  logoImagePath,
  open,
  onOpenChange,
}: {
  boardId: string;
  boardName: string;
  coverPreset: string;
  logoImagePath: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [removing, startRemove] = useTransition();

  const dropzone = useDropzone({
    accept: { "image/*": [] },
    maxFiles: 1,
    maxSize: 15 * 1024 * 1024,
    disabled: uploading || removing,
    onDrop: async (files) => {
      const file = files[0];
      if (!file) return;
      setUploading(true);
      try {
        const form = new FormData();
        form.append("file", file);
        form.append("boardId", boardId);
        form.append("kind", "logo");
        const response = await fetch("/api/upload", {
          method: "POST",
          body: form,
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Upload failed");
        toast.success("Board logo updated.");
        onOpenChange(false);
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Upload failed.");
      } finally {
        setUploading(false);
      }
    },
    onDropRejected: () => toast.error("Use an image under 15 MB."),
  });

  function removeLogo() {
    startRemove(async () => {
      const result = await removeBoardLogo(boardId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board logo removed.");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Board logo</DialogTitle>
          <DialogDescription>
            A square avatar shown beside the board name. Without one, the board
            initial is used.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-4 rounded-lg border border-border/60 bg-muted/30 p-3">
          <BoardLogo
            board={{ id: boardId, name: boardName, coverPreset, logoImagePath }}
            className="size-16 rounded-xl"
            initialClassName="text-2xl"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{boardName}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              PNG, JPG, WebP or GIF · max 15 MB
            </p>
          </div>
        </div>

        <div
          {...dropzone.getRootProps()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 py-7 text-center transition-colors hover:border-primary/50 hover:bg-muted/30",
            dropzone.isDragActive && "border-primary bg-primary/10",
            (uploading || removing) && "pointer-events-none opacity-70",
          )}
        >
          <input {...dropzone.getInputProps()} />
          {uploading ? (
            <Loader2 className="size-6 animate-spin text-primary" />
          ) : (
            <span className="grid size-10 place-items-center rounded-full bg-muted">
              <Upload className="size-4 text-muted-foreground" />
            </span>
          )}
          <p className="text-sm font-medium">
            {uploading
              ? "Uploading…"
              : logoImagePath
                ? "Drop a new logo or click to replace"
                : "Drop a logo or click to upload"}
          </p>
          <p className="text-xs text-muted-foreground">
            Square images look best.
          </p>
        </div>

        {logoImagePath && (
          <Button
            variant="outline"
            className="gap-1.5"
            disabled={removing || uploading}
            onClick={removeLogo}
          >
            {removing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
            Remove logo
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ArchiveBoardDialog({
  boardId,
  boardName,
  workspaceId,
  open,
  onOpenChange,
}: {
  boardId: string;
  boardName: string;
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive “{boardName}”?</AlertDialogTitle>
          <AlertDialogDescription>
            The board disappears from the sidebar, Home, and search. You can
            restore it later from workspace settings.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              startTransition(async () => {
                const result = await archiveBoard(boardId);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Board archived.");
                onOpenChange(false);
                router.push(`/w/${workspaceId}`);
                router.refresh();
              });
            }}
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            Archive board
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeleteBoardDialog({
  boardId,
  boardName,
  workspaceId,
  open,
  onOpenChange,
}: {
  boardId: string;
  boardName: string;
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{boardName}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the board, its lists, cards, checklists,
            attachments, and labels. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              startTransition(async () => {
                const result = await deleteBoard(boardId);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Board deleted.");
                onOpenChange(false);
                router.push(`/w/${workspaceId}`);
                router.refresh();
              });
            }}
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            Delete board
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ManageLabelsDialog({
  boardId,
  labels,
  open,
  onOpenChange,
}: {
  boardId: string;
  labels: BoardLabel[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(LABEL_COLORS[0].value);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) {
      setName("");
      setEditingId(null);
      setColor(LABEL_COLORS[0].value);
    }
  }, [open]);

  function submit() {
    if (!name.trim()) {
      toast.error("Label name is required.");
      return;
    }
    startTransition(async () => {
      const result = editingId
        ? await updateLabel({ labelId: editingId, name, color })
        : await createLabel({ boardId, name, color });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editingId ? "Label updated." : "Label created.");
      setName("");
      setEditingId(null);
      router.refresh();
    });
  }

  function removeLabel(labelId: string) {
    startTransition(async () => {
      const result = await deleteLabel(labelId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Label deleted.");
      if (editingId === labelId) setEditingId(null);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Labels</DialogTitle>
          <DialogDescription>
            Create color-coded labels to organize cards on this board.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {labels.length === 0 && (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No labels yet. Create your first below.
            </p>
          )}
          {labels.map((label) => (
            <div
              key={label.id}
              className="flex items-center gap-2"
            >
              <span
                className="flex h-8 min-w-0 flex-1 items-center truncate rounded-md px-2.5 text-sm font-medium shadow-sm ring-1 ring-foreground/10"
                style={{
                  backgroundColor: label.color,
                  color: readableOn(label.color),
                }}
              >
                {label.name}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${label.name}`}
                onClick={() => {
                  setEditingId(label.id);
                  setName(label.name);
                  setColor(label.color);
                }}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${label.name}`}
                onClick={() => removeLabel(label.id)}
                disabled={pending}
              >
                <Trash2 className="size-3.5 text-destructive" />
              </Button>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="label-name">
              {editingId ? "Edit label" : "New label"}
            </Label>
            {editingId && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setEditingId(null);
                  setName("");
                }}
              >
                Cancel edit
              </Button>
            )}
          </div>
          <Input
            id="label-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Label name"
            maxLength={40}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
          />
          <ColorPicker
            value={color}
            onChange={setColor}
            presets={LABEL_COLORS}
          />
          <Button onClick={submit} disabled={pending} className="w-full">
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : editingId ? (
              <Pencil className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
            {editingId ? "Save label" : "Create label"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const METHODOLOGIES = [
  { value: "KANBAN", label: "Kanban — continuous flow" },
  { value: "SCRUM", label: "Scrum — time-boxed sprints" },
  { value: "SCRUMBAN", label: "Scrumban — sprints plus WIP limits" },
  { value: "AGILE", label: "Agile / XP — stories and iterations" },
  { value: "WATERFALL", label: "Waterfall — phases and milestones" },
  { value: "HYBRID", label: "Hybrid — board plus milestones" },
] as const;

export function BoardMethodologyDialog({
  boardId,
  methodology,
  definitionOfDone,
  open,
  onOpenChange,
}: {
  boardId: string;
  methodology: string;
  definitionOfDone: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(methodology);
  const [done, setDone] = useState(definitionOfDone ?? "");
  const [pending, startTransition] = useTransition();
  const profile = methodologyProfile(value);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Methodology & Definition of Done</DialogTitle>
          <DialogDescription>
            The preset controls recommended columns, WIP rules, available
            views, and the default view. Existing columns and cards are kept.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="board-methodology-setting">Methodology</Label>
            <Select value={value} onValueChange={setValue}>
              <SelectTrigger id="board-methodology-setting" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METHODOLOGIES.map((entry) => (
                  <SelectItem key={entry.value} value={entry.value}>
                    {entry.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium">Recommended columns</p>
                <span className="text-[10px] text-muted-foreground">
                  Opens {profile.defaultView}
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
              <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-muted-foreground">
                {profile.guidance.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="board-dod">Definition of Done</Label>
            <Textarea
              id="board-dod"
              value={done}
              onChange={(event) => setDone(event.target.value)}
              placeholder="e.g. Code reviewed, tests pass, deployed to staging."
              rows={4}
              maxLength={10000}
            />
            <p className="text-xs text-muted-foreground">
              Shown on every card detail so the team shares one finish line.
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await updateBoard({
                  boardId,
                  methodology: value as (typeof METHODOLOGIES)[number]["value"],
                  definitionOfDone: done.trim() || null,
                });
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Board methodology updated.");
                onOpenChange(false);
                router.refresh();
              });
            }}
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorPicker } from "@/components/ui/color-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createLabel,
  deleteLabel,
  updateLabel,
} from "@/features/labels/actions";
import { LABEL_COLORS, readableOn } from "@/lib/covers";
import type { BoardLabel } from "@/features/boards/types";
import { cn } from "@/lib/utils";

const VISIBLE_LABEL_COUNT = 8;
const COLORBLIND_STORAGE_KEY = "orbitask-label-colorblind";

type EditorMode = "create" | "edit";

function initialColorblindMode() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COLORBLIND_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function CardLabelPicker({
  boardId,
  labels,
  selectedLabelIds,
  onToggle,
  pending,
  canEdit,
  onClose,
}: {
  boardId: string;
  labels: BoardLabel[];
  selectedLabelIds: Set<string>;
  onToggle: (labelId: string) => void;
  pending: boolean;
  canEdit: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [colorblind, setColorblind] = useState(initialColorblindMode);
  const [mode, setMode] = useState<"list" | EditorMode>("list");
  const [editingLabel, setEditingLabel] = useState<BoardLabel | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(LABEL_COLORS[0].value);
  const [saving, startSaving] = useTransition();

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return labels;
    return labels.filter((label) =>
      label.name.toLowerCase().includes(query),
    );
  }, [labels, search]);

  const visibleLabels = showAll
    ? filtered
    : filtered.slice(0, VISIBLE_LABEL_COUNT);
  const hasMore = filtered.length > VISIBLE_LABEL_COUNT;

  function toggleColorblind() {
    setColorblind((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(COLORBLIND_STORAGE_KEY, String(next));
      } catch {
        // Storage may be disabled; the setting still applies for this session.
      }
      return next;
    });
  }

  function beginCreate() {
    setEditingLabel(null);
    setName("");
    setColor(LABEL_COLORS[0].value);
    setMode("create");
  }

  function beginEdit(label: BoardLabel) {
    setEditingLabel(label);
    setName(label.name);
    setColor(label.color);
    setMode("edit");
  }

  function cancelEditor() {
    setMode("list");
    setEditingLabel(null);
    setName("");
    setColor(LABEL_COLORS[0].value);
  }

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Label name is required.");
      return;
    }
    startSaving(async () => {
      const result = editingLabel
        ? await updateLabel({ labelId: editingLabel.id, name: trimmed, color })
        : await createLabel({ boardId, name: trimmed, color });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editingLabel ? "Label updated." : "Label created.");
      if (!editingLabel) {
        setSearch("");
        setShowAll(true);
      }
      cancelEditor();
      router.refresh();
    });
  }

  function removeEditingLabel() {
    if (!editingLabel) return;
    const labelId = editingLabel.id;
    startSaving(async () => {
      const result = await deleteLabel(labelId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Label deleted.");
      cancelEditor();
      router.refresh();
    });
  }

  if (mode !== "list") {
    const previewColor = color || LABEL_COLORS[0].value;
    const previewText = name.trim() || "Label preview";
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Back to labels"
            disabled={saving}
            onClick={cancelEditor}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <p className="flex-1 text-sm font-medium">
            {editingLabel ? "Edit label" : "Create label"}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Close labels"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div
          className={cn(
            "flex h-9 items-center overflow-hidden rounded-md px-3 text-sm font-medium shadow-sm ring-1 ring-foreground/10",
            colorblind &&
              (readableOn(previewColor) === "#FFFFFF"
                ? "label-pattern-light"
                : "label-pattern-dark"),
          )}
          style={{
            backgroundColor: previewColor,
            color: readableOn(previewColor),
          }}
        >
          <span className="truncate">{previewText}</span>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="card-label-name">Name</Label>
          <Input
            id="card-label-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Label name"
            maxLength={40}
            autoFocus
            disabled={saving}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submit();
              }
              if (event.key === "Escape") {
                event.stopPropagation();
                cancelEditor();
              }
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Color</Label>
          <ColorPicker
            value={color}
            onChange={setColor}
            presets={LABEL_COLORS}
            disabled={saving}
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
          {editingLabel && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={saving}
              onClick={removeEditingLabel}
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
          )}
          <div className="flex-1" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={cancelEditor}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={saving || !name.trim()}
            onClick={submit}
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : editingLabel ? (
              <Pencil className="size-3.5" />
            ) : (
              <Plus className="size-3.5" />
            )}
            {editingLabel ? "Save label" : "Create label"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <span aria-hidden />
        <p className="text-center text-sm font-semibold">Labels</p>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="justify-self-end"
          aria-label="Close labels"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search labels..."
          aria-label="Search labels"
          className="h-9 pl-8"
        />
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          Labels
        </p>
        {filtered.length === 0 ? (
          <p className="px-1 py-3 text-xs text-muted-foreground">
            {labels.length === 0
              ? "No labels yet."
              : "No labels match your search."}
          </p>
        ) : (
          <div className="max-h-[312px] space-y-1.5 overflow-y-auto pr-0.5 scrollbar-none">
            {visibleLabels.map((label) => {
              const active = selectedLabelIds.has(label.id);
              const textColor = readableOn(label.color);
              return (
                <div
                  key={label.id}
                  className="grid grid-cols-[18px_minmax(0,1fr)_28px] items-center gap-2"
                >
                  <Checkbox
                    checked={active}
                    disabled={!canEdit || pending}
                    aria-label={`Toggle ${label.name}`}
                    onCheckedChange={() => onToggle(label.id)}
                  />
                  <button
                    type="button"
                    disabled={!canEdit || pending}
                    aria-pressed={active}
                    onClick={() => onToggle(label.id)}
                    className={cn(
                      "flex h-8 min-w-0 items-center overflow-hidden rounded-md px-2.5 text-left text-sm font-medium shadow-sm ring-1 ring-foreground/10 transition-[filter,transform] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
                      colorblind &&
                        (textColor === "#FFFFFF"
                          ? "label-pattern-light"
                          : "label-pattern-dark"),
                    )}
                    style={{
                      backgroundColor: label.color,
                      color: textColor,
                    }}
                  >
                    <span className="truncate">{label.name}</span>
                  </button>
                  {canEdit ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="size-7 justify-self-center text-muted-foreground"
                      aria-label={`Edit ${label.name}`}
                      disabled={pending || saving}
                      onClick={() => beginEdit(label)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  ) : (
                    <span aria-hidden />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {canEdit && (
        <div className="space-y-2 border-t border-border/60 pt-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-center gap-1.5"
            onClick={beginCreate}
          >
            <Plus className="size-3.5" />
            Create a new label
          </Button>

          {hasMore && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-center"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll ? "Show fewer labels" : "Show more labels"}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-center"
            aria-pressed={colorblind}
            onClick={toggleColorblind}
          >
            {colorblind
              ? "Disable colorblind friendly mode"
              : "Enable colorblind friendly mode"}
          </Button>
        </div>
      )}
    </div>
  );
}

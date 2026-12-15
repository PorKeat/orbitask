"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { StepTypeIcon } from "@/components/step-type-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import type { BoardStepType } from "@/features/boards/types";
import {
  createStepType,
  deleteStepType,
  updateStepType,
} from "@/features/step-types/actions";
import { LABEL_COLORS } from "@/lib/covers";
import {
  BUILTIN_STEP_TYPES,
  STEP_TYPE_BEHAVIOR_OPTIONS,
  STEP_TYPE_ICON_OPTIONS,
  normalizeStepTypeBehaviors,
  normalizeStepTypeColor,
  normalizeStepTypeIcon,
  resolveStepTypeDefinition,
  toWorkflowStepType,
  type StepTypeBehaviors,
  type StepTypeIconId,
  type WorkflowStepType,
} from "@/lib/step-types";
import { cn } from "@/lib/utils";

type FormState = {
  name: string;
  description: string;
  icon: StepTypeIconId;
  color: string;
  behaviors: StepTypeBehaviors;
};

const DEFAULT_FORM: FormState = {
  name: "",
  description: "",
  icon: "circle-dot",
  color: LABEL_COLORS[2].value,
  behaviors: {
    completesCard: false,
    showBadge: true,
    lockCards: false,
  },
};

function formFromType(type: WorkflowStepType, duplicate = false): FormState {
  return {
    name: duplicate ? `${type.name} copy` : type.name,
    description: type.description,
    icon: type.icon,
    color: type.color,
    behaviors: { ...type.behaviors },
  };
}

function behaviorSummary(behaviors: StepTypeBehaviors) {
  const parts: string[] = [];
  if (behaviors.completesCard) parts.push("Completes card");
  if (behaviors.lockCards) parts.push("Locks cards");
  if (behaviors.showBadge) parts.push("Card badge");
  return parts;
}

const DIALOG_CONTENT_CLASS =
  "flex max-h-[min(92dvh,820px)] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]";

/**
 * Step type manager UI shared by the standalone dialog and the inline view
 * inside the board flow editor. Rendering it inline avoids nested modal dialogs.
 */
export function StepTypesManager({
  boardId,
  stepTypes,
  onClose,
  closeLabel = "Done",
}: {
  boardId: string;
  stepTypes: BoardStepType[];
  onClose: () => void;
  closeLabel?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<"list" | "create" | "edit">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);

  const customTypes = stepTypes.map(toWorkflowStepType);

  function resetForm() {
    setMode("list");
    setEditingId(null);
    setForm(DEFAULT_FORM);
  }

  function beginCreate() {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setMode("create");
  }

  function beginDuplicate(type: WorkflowStepType) {
    setEditingId(null);
    setForm(formFromType(type, true));
    setMode("create");
  }

  function beginEdit(type: BoardStepType) {
    const resolved = resolveStepTypeDefinition(
      { stepTypeId: type.id },
      stepTypes,
    );
    setEditingId(type.id);
    setForm(formFromType(resolved));
    setMode("edit");
  }

  function updateForm(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function submit() {
    const trimmed = form.name.trim();
    if (!trimmed) {
      toast.error("Step type name is required.");
      return;
    }
    startTransition(async () => {
      const payload = {
        name: trimmed,
        description: form.description.trim(),
        icon: form.icon,
        color: form.color,
        behaviors: form.behaviors,
      };
      const result =
        mode === "edit" && editingId
          ? await updateStepType({ stepTypeId: editingId, ...payload })
          : await createStepType({ boardId, ...payload });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        mode === "edit" ? "Step type updated." : "Step type created.",
      );
      resetForm();
      router.refresh();
    });
  }

  function remove(type: BoardStepType) {
    startTransition(async () => {
      const result = await deleteStepType(type.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Deleted “${type.name}”.`);
      if (editingId === type.id) resetForm();
      router.refresh();
    });
  }

  const preview: WorkflowStepType = {
    id: editingId ?? "preview",
    name: form.name.trim() || "Step type name",
    description: form.description.trim() || "Describe when to use this step.",
    icon: normalizeStepTypeIcon(form.icon),
    color: normalizeStepTypeColor(form.color),
    behaviors: normalizeStepTypeBehaviors(form.behaviors),
    builtIn: false,
  };

  if (mode === "list") {
    return (
      <>
        <DialogHeader className="shrink-0 border-b border-border/70 px-5 py-4 pr-12">
          <DialogTitle>Step types</DialogTitle>
          <DialogDescription>
            Reusable card behaviors for this board. Built-in presets are always
            available; add your own for states like Blocked or Shipped.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <section className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Built-in presets
            </p>
            <div className="space-y-2">
              {BUILTIN_STEP_TYPES.map((type) => (
                <div
                  key={type.id}
                  className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/40 p-3"
                >
                  <span
                    className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/60 bg-card"
                    style={{ color: type.color }}
                  >
                    <StepTypeIcon icon={type.icon} className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold">
                        {type.name}
                      </p>
                      <span className="rounded-full border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        Built-in
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {type.description}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {behaviorSummary(type.behaviors).join(" · ") ||
                        "No special behavior"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Duplicate ${type.name}`}
                    title="Duplicate and customize"
                    onClick={() => beginDuplicate(type)}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Custom step types
            </p>
            {stepTypes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
                No custom step types yet. Create one for your own workflow.
              </p>
            ) : (
              <div className="space-y-2">
                {stepTypes.map((record) => {
                  const type =
                    customTypes.find((entry) => entry.id === record.id) ??
                    toWorkflowStepType(record);
                  return (
                    <div
                      key={record.id}
                      className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/40 p-3"
                    >
                      <span
                        className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/60 bg-card"
                        style={{ color: type.color }}
                      >
                        <StepTypeIcon icon={type.icon} className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {type.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {type.description || "No description."}
                        </p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {behaviorSummary(type.behaviors).join(" · ") ||
                            "No special behavior"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${type.name}`}
                          disabled={pending}
                          onClick={() => beginEdit(record)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${type.name}`}
                          disabled={pending}
                          onClick={() => remove(record)}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
        <DialogFooter className="m-0 shrink-0 border-t border-border/70 px-5 py-3">
          <Button type="button" variant="outline" onClick={onClose}>
            {closeLabel}
          </Button>
          <Button type="button" onClick={beginCreate}>
            <Plus className="size-4" />
            New step type
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogHeader className="shrink-0 border-b border-border/70 px-5 py-4 pr-12">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Back to step types"
            disabled={pending}
            onClick={resetForm}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <DialogTitle>
              {mode === "edit" ? "Edit step type" : "New step type"}
            </DialogTitle>
            <DialogDescription className="mt-0.5">
              Choose how cards behave when they enter this step type.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <div
          className="flex items-start gap-3 rounded-xl border border-border/70 bg-card p-3"
          aria-live="polite"
        >
          <span
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-border/60 bg-background"
            style={{ color: preview.color }}
          >
            <StepTypeIcon icon={preview.icon} className="size-4.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{preview.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {preview.description}
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {behaviorSummary(preview.behaviors).join(" · ") ||
                "No special behavior"}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="step-type-name">Name</Label>
            <Input
              id="step-type-name"
              value={form.name}
              onChange={(event) => updateForm({ name: event.target.value })}
              placeholder="Blocked"
              maxLength={40}
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Color</Label>
            <ColorPicker
              value={form.color}
              onChange={(color) => updateForm({ color })}
              presets={LABEL_COLORS}
              disabled={pending}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="step-type-description">Description</Label>
          <Textarea
            id="step-type-description"
            value={form.description}
            onChange={(event) =>
              updateForm({ description: event.target.value })
            }
            placeholder="Describe when to use this step type."
            maxLength={200}
            rows={2}
            disabled={pending}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Icon</Label>
          <div className="grid grid-cols-8 gap-1.5">
            {STEP_TYPE_ICON_OPTIONS.map((option) => {
              const selected = form.icon === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={pending}
                  aria-label={option.label}
                  aria-pressed={selected}
                  title={option.label}
                  onClick={() => updateForm({ icon: option.id })}
                  className={cn(
                    "grid size-9 place-items-center rounded-lg border transition-colors",
                    selected
                      ? "border-foreground/40 bg-foreground/[0.06] text-foreground"
                      : "border-border/70 bg-background/40 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <StepTypeIcon icon={option.id} className="size-4" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Behaviors</Label>
          <div className="space-y-2">
            {STEP_TYPE_BEHAVIOR_OPTIONS.map((option) => (
              <label
                key={option.key}
                htmlFor={`step-type-behavior-${option.key}`}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border/70 bg-background/40 p-3"
              >
                <Checkbox
                  id={`step-type-behavior-${option.key}`}
                  checked={form.behaviors[option.key]}
                  disabled={pending}
                  onCheckedChange={(checked) =>
                    updateForm({
                      behaviors: {
                        ...form.behaviors,
                        [option.key]: checked === true,
                      },
                    })
                  }
                  aria-label={option.label}
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t border-border/70 px-5 py-3">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={resetForm}
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={pending || !form.name.trim()}
          onClick={submit}
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {mode === "edit" ? "Save step type" : "Create step type"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function BoardStepTypesDialog({
  boardId,
  stepTypes,
  open,
  onOpenChange,
}: {
  boardId: string;
  stepTypes: BoardStepType[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DIALOG_CONTENT_CLASS}>
        <StepTypesManager
          boardId={boardId}
          stepTypes={stepTypes}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

export { DIALOG_CONTENT_CLASS as STEP_TYPES_DIALOG_CLASS };

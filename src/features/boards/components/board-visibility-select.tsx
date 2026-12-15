"use client";

import type { BoardVisibility } from "@prisma/client";
import { Globe2, Lock, Users } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const BOARD_VISIBILITY_OPTIONS = [
  {
    value: "PRIVATE",
    label: "Private",
    icon: Lock,
    description:
      "Only you, workspace admins, and invited board collaborators can open this board.",
  },
  {
    value: "WORKSPACE",
    label: "Workspace",
    icon: Users,
    description:
      "All members of the {workspace} workspace can see and edit this board.",
  },
  {
    value: "PUBLIC",
    label: "Public",
    icon: Globe2,
    description:
      "Anyone with the link can view this board in read-only mode. Workspace members can edit.",
  },
] as const satisfies ReadonlyArray<{
  value: BoardVisibility;
  label: string;
  icon: typeof Lock;
  description: string;
}>;

export function visibilityMeta(value: BoardVisibility) {
  return (
    BOARD_VISIBILITY_OPTIONS.find((option) => option.value === value) ??
    BOARD_VISIBILITY_OPTIONS[1]
  );
}

export function BoardVisibilitySelect({
  value,
  onChange,
  workspaceName,
  disabled = false,
  labelId,
  size = "md",
  className,
}: {
  value: BoardVisibility;
  onChange: (value: BoardVisibility) => void;
  workspaceName: string;
  disabled?: boolean;
  labelId?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const selected = visibilityMeta(value);
  const SelectedIcon = selected.icon;
  const description = selected.description.replace(
    "{workspace}",
    workspaceName || "this",
  );

  return (
    <div className={cn("space-y-1.5", className)}>
      <Select
        value={value}
        onValueChange={(next) => onChange(next as BoardVisibility)}
        disabled={disabled}
      >
        <SelectTrigger
          size={size === "md" ? "default" : size}
          className="w-full"
          aria-labelledby={labelId}
          aria-label={labelId ? undefined : "Board visibility"}
        >
          <SelectedIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
          />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {BOARD_VISIBILITY_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

"use client";

import type { BoardVisibility } from "@prisma/client";
import { ChevronDown, Globe2, Lock, Users } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export const BOARD_VISIBILITY_OPTIONS = [
  {
    value: "PRIVATE",
    label: "Private",
    icon: Lock,
    description:
      "Only you and workspace admins can see this board.",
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
      "Anyone with the link can view this board. Only workspace members can edit.",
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
  className,
}: {
  value: BoardVisibility;
  onChange: (value: BoardVisibility) => void;
  workspaceName: string;
  disabled?: boolean;
  labelId?: string;
  className?: string;
}) {
  const selected = visibilityMeta(value);
  const SelectedIcon = selected.icon;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          aria-labelledby={labelId}
          aria-label={labelId ? undefined : "Board visibility"}
          className={cn(
            "flex h-10 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-left text-sm transition-colors outline-none",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <SelectedIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{selected.label}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-[min(360px,calc(100vw-2rem))] p-1.5"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as BoardVisibility)}
        >
          {BOARD_VISIBILITY_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                className="items-start gap-3 rounded-lg py-2.5 pr-9 pl-3 text-sm data-[state=checked]:bg-brand/10 data-[state=checked]:text-brand"
              >
                <Icon className="mt-0.5 size-4.5 shrink-0" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">{option.label}</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {option.description.replace(
                      "{workspace}",
                      workspaceName || "this",
                    )}
                  </span>
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

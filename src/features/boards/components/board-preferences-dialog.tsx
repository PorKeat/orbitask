"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { updateBoard } from "@/features/boards/actions";
import type { BoardViewMode } from "@/features/boards/types";
import { methodologyProfile } from "@/lib/methodology";

const VIEW_LABELS: Record<BoardViewMode, string> = {
  board: "Board",
  backlog: "Backlog",
  table: "Table",
  calendar: "Calendar",
  timeline: "Timeline",
  dashboard: "Dashboard",
  map: "Map",
};

export function BoardPreferencesDialog({
  boardId,
  methodology,
  defaultView,
  showCompletedByDefault,
  useCoverBackground,
  open,
  onOpenChange,
}: {
  boardId: string;
  methodology: string;
  defaultView: string | null;
  showCompletedByDefault: boolean;
  useCoverBackground: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [view, setView] = useState(defaultView ?? "__default");
  const [showCompleted, setShowCompleted] = useState(
    showCompletedByDefault,
  );
  const [coverBackground, setCoverBackground] = useState(useCoverBackground);
  const [pending, startTransition] = useTransition();
  const profile = methodologyProfile(methodology);

  useEffect(() => {
    if (!open) return;
    setView(defaultView ?? "__default");
    setShowCompleted(showCompletedByDefault);
    setCoverBackground(useCoverBackground);
  }, [open, defaultView, showCompletedByDefault, useCoverBackground]);

  function save() {
    startTransition(async () => {
      const result = await updateBoard({
        boardId,
        defaultView:
          view === "__default" ? null : (view as BoardViewMode),
        showCompletedByDefault: showCompleted,
        useCoverBackground: coverBackground,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board preferences updated.");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Board preferences</DialogTitle>
          <DialogDescription>
            Choose how this board opens and which cards are visible by default.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="board-default-view">Default view</Label>
            <Select value={view} onValueChange={setView}>
              <SelectTrigger id="board-default-view" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__default">
                  Methodology default
                </SelectItem>
                {profile.views.map((option) => (
                  <SelectItem key={option} value={option}>
                    {VIEW_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Methodology default is {VIEW_LABELS[profile.defaultView]} for{" "}
              {profile.label}.
            </p>
          </div>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-border/60 px-3 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                Use cover as board background
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                Add a soft gradient or image tint behind the board. Lists stay
                readable on top.
              </span>
            </span>
            <Switch
              checked={coverBackground}
              onCheckedChange={setCoverBackground}
              aria-label="Use cover as board background"
            />
          </label>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-border/60 px-3 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                Show completed cards by default
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                Turn off to open the board with completed cards filtered out.
              </span>
            </span>
            <Switch
              checked={showCompleted}
              onCheckedChange={setShowCompleted}
              aria-label="Show completed cards by default"
            />
          </label>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { FileJson, FileSpreadsheet } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function BoardExportDialog({
  boardId,
  boardName,
  open,
  onOpenChange,
}: {
  boardId: string;
  boardName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export board</DialogTitle>
          <DialogDescription>
            Download a point-in-time copy of “{boardName}”.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild variant="outline" className="h-auto justify-start gap-2 py-3">
            <a
              href={`/api/boards/${boardId}/export?format=json`}
              download
              onClick={() => onOpenChange(false)}
            >
              <FileJson className="size-4" />
              <span className="flex flex-col items-start">
                <span className="text-sm font-medium">JSON backup</span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  Lists, cards, comments, metadata
                </span>
              </span>
            </a>
          </Button>
          <Button asChild variant="outline" className="h-auto justify-start gap-2 py-3">
            <a
              href={`/api/boards/${boardId}/export?format=csv`}
              download
              onClick={() => onOpenChange(false)}
            >
              <FileSpreadsheet className="size-4" />
              <span className="flex flex-col items-start">
                <span className="text-sm font-medium">CSV spreadsheet</span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  One row per card
                </span>
              </span>
            </a>
          </Button>
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Uploaded files are listed by name but are not embedded. Full disaster
          recovery still needs database and object-storage backups.
        </p>
      </DialogContent>
    </Dialog>
  );
}

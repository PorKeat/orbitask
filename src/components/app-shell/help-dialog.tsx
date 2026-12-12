"use client";

import { ExternalLink, Keyboard, LifeBuoy } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SHORTCUTS = [
  { keys: ["⌘", "K"], label: "Search boards, cards, comments, and files" },
  { keys: ["?"], label: "Open help and shortcuts" },
  { keys: ["Esc"], label: "Close a dialog, menu, or card" },
];

export function HelpDialog({
  open,
  onOpenChange,
  accountUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountUrl?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LifeBuoy className="size-4 text-brand" />
            Help &amp; shortcuts
          </DialogTitle>
          <DialogDescription>
            A quick reference for getting around Orbitask.
          </DialogDescription>
        </DialogHeader>

        <section>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Keyboard className="size-4 text-muted-foreground" />
            Keyboard shortcuts
          </h3>
          <ul className="mt-3 divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
            {SHORTCUTS.map((shortcut) => (
              <li
                key={shortcut.label}
                className="flex items-center gap-3 px-3 py-2.5"
              >
                <span className="flex shrink-0 items-center gap-1">
                  {shortcut.keys.map((key) => (
                    <kbd
                      key={key}
                      className="rounded border border-border/80 bg-muted/50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground"
                    >
                      {key}
                    </kbd>
                  ))}
                </span>
                <span className="text-xs text-muted-foreground">
                  {shortcut.label}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <h3 className="text-sm font-semibold">Need more help?</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Ask your workspace admin for access, invites, or account changes.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href="mailto:hello@orbitask.app"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted"
            >
              Contact support
              <ExternalLink className="size-3" />
            </a>
            {accountUrl && (
              <a
                href={accountUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted"
              >
                Manage account
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}

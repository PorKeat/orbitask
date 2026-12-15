"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutGrid,
  Loader2,
  MessageSquare,
  Paperclip,
  Search,
  SquareKanban,
} from "lucide-react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";

type SearchResults = {
  boards: Array<{
    id: string;
    name: string;
    workspace: { id: string; name: string };
  }>;
  cards: Array<{
    id: string;
    title: string;
    board: { id: string; name: string };
  }>;
  comments: Array<{
    id: string;
    body: string;
    author: { name: string | null };
    card: {
      id: string;
      title: string;
      board: { id: string; name: string };
    };
  }>;
  files: Array<{
    id: string;
    fileName: string;
    card: {
      id: string;
      title: string;
      board: { id: string; name: string };
    };
  }>;
};

const EMPTY: SearchResults = {
  boards: [],
  cards: [],
  comments: [],
  files: [],
};

export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults(EMPTY);
      setLoading(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(EMPTY);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Search failed");
        setResults((await response.json()) as SearchResults);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setResults(EMPTY);
        }
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label="Search boards, cards, comments, and files"
        >
          <Search className="size-4.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex h-9 w-full items-center gap-2.5 rounded-lg border border-border/80 bg-card px-3 text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label="Search boards, cards, comments, and files"
        >
          <Search className="size-4 shrink-0 opacity-70" />
          <span className="truncate">Search boards, cards, comments, and files…</span>
          <kbd className="ml-auto hidden items-center gap-0.5 rounded border border-border/80 bg-background/70 px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground sm:inline-flex">
            <span className="text-xs">⌘</span>K
          </kbd>
        </button>
      )}

      {open && (
        <CommandDialog
          open
          onOpenChange={setOpen}
          title="Search Orbitask"
          description="Find boards, cards, comments, and files across your workspaces"
          className="sm:max-w-xl"
        >
          <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search boards, cards, comments, and files…"
          />
          <CommandList>
            <CommandEmpty>
              {loading ? (
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Searching…
                </span>
              ) : query.trim().length < 2 ? (
                "Type at least two characters to search."
              ) : (
                "No boards, cards, comments, or files found."
              )}
            </CommandEmpty>

            {results.boards.length > 0 && (
              <CommandGroup heading="Boards">
                {results.boards.map((board) => (
                  <CommandItem
                    key={board.id}
                    value={`board-${board.id}`}
                    onSelect={() => go(`/b/${board.id}`)}
                    className="gap-3"
                  >
                    <span className="grid size-7 place-items-center rounded-md bg-primary/15 text-primary">
                      <LayoutGrid className="size-3.5" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm">{board.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {board.workspace.name}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {results.cards.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Cards">
                  {results.cards.map((card) => (
                    <CommandItem
                      key={card.id}
                      value={`card-${card.id}`}
                      onSelect={() => go(`/b/${card.board.id}?card=${card.id}`)}
                      className="gap-3"
                    >
                      <span className="grid size-7 place-items-center rounded-md bg-muted text-muted-foreground">
                        <SquareKanban className="size-3.5" />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm">{card.title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {card.board.name}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {results.comments.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Comments">
                  {results.comments.map((comment) => (
                    <CommandItem
                      key={comment.id}
                      value={`comment-${comment.id}`}
                      onSelect={() =>
                        go(`/b/${comment.card.board.id}?card=${comment.card.id}`)
                      }
                      className="gap-3"
                    >
                      <span className="grid size-7 place-items-center rounded-md bg-muted text-muted-foreground">
                        <MessageSquare className="size-3.5" />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm">
                          {comment.body}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {comment.author.name ?? "Member"} · {comment.card.title}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {results.files.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Files">
                  {results.files.map((file) => (
                    <CommandItem
                      key={file.id}
                      value={`file-${file.id}`}
                      onSelect={() =>
                        go(`/b/${file.card.board.id}?card=${file.card.id}`)
                      }
                      className="gap-3"
                    >
                      <span className="grid size-7 place-items-center rounded-md bg-muted text-muted-foreground">
                        <Paperclip className="size-3.5" />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm">
                          {file.fileName}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {file.card.title} · {file.card.board.name}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
        </CommandDialog>
      )}
    </>
  );
}

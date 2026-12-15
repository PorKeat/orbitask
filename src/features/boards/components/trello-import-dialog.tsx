"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileJson,
  ImageIcon,
  Info,
  Link2,
  Loader2,
  ListTree,
  Sparkles,
  Upload,
  UserRound,
  X,
} from "lucide-react";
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
import { UserAvatar } from "@/components/user-avatar";
import {
  getWorkspaceImportKeycloakMembers,
  getWorkspaceImportMembers,
  importTrelloBoard,
} from "@/features/boards/actions";
import {
  fetchTrelloBoardImport,
  listTrelloBoards,
} from "@/features/trello/actions";
import { formatBytes, initials } from "@/lib/format";
import {
  parseTrelloBoard,
  TRELLO_APP_KEY,
  trelloAuthorizeUrl,
  type TrelloAccountSummary,
  type TrelloBoardSummary,
  type TrelloImportData,
  type TrelloImportMember,
} from "@/lib/trello-import";
import type { WorkspaceMemberOption } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const UNASSIGNED = "__unassigned";

function memberLabel(member: WorkspaceMemberOption) {
  return member.name?.trim() || member.email || "Workspace member";
}

function normalizedName(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function nameWords(value: string | null | undefined) {
  return normalizedName(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function TrelloImportDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <TrelloImportPanel
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        onClose={() => onOpenChange(false)}
      />
    </Dialog>
  );
}

/**
 * The import surface. It renders its own DialogContent so the create-board
 * dialog can swap it in as a mode without stacking a second modal.
 */
export function TrelloImportPanel({
  workspaceId,
  workspaceName,
  onClose,
  onBack,
}: {
  workspaceId: string;
  workspaceName: string;
  onClose: () => void;
  onBack?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState(0);
  const [data, setData] = useState<TrelloImportData | null>(null);
  const [boardName, setBoardName] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<WorkspaceMemberOption[] | null>(null);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [imagesOpen, setImagesOpen] = useState(false);
  const [trelloToken, setTrelloToken] = useState("");
  const [trelloAccount, setTrelloAccount] =
    useState<TrelloAccountSummary | null>(null);
  const [trelloBoards, setTrelloBoards] = useState<TrelloBoardSummary[]>([]);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState<string | null>(null);
  const [boardsRetry, setBoardsRetry] = useState(0);
  const [source, setSource] = useState<"trello" | "json" | null>(null);
  const [jsonFallbackOpen, setJsonFallbackOpen] = useState(false);
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [manualTokenOpen, setManualTokenOpen] = useState(false);
  const [manualToken, setManualToken] = useState("");

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string; token?: string } | null;
      if (payload?.type !== "orbitask:trello-token") return;
      const token =
        typeof payload.token === "string" ? payload.token.trim() : "";
      if (!token) return;
      startTrelloSession(token);
      setManualTokenOpen(false);
      toast.success("Trello connected.");
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function startTrelloSession(token: string) {
    setTrelloToken(token);
    setTrelloAccount(null);
    setTrelloBoards([]);
    setBoardsError(null);
    setBoardsLoading(true);
  }

  function retryTrelloBoards() {
    setTrelloAccount(null);
    setTrelloBoards([]);
    setBoardsError(null);
    setBoardsLoading(true);
    setBoardsRetry((current) => current + 1);
  }

  useEffect(() => {
    const token = trelloToken.trim();
    if (!token) return;
    let cancelled = false;
    void listTrelloBoards(token)
      .then((result) => {
        if (cancelled) return;
        setBoardsLoading(false);
        if (!result.ok) {
          setBoardsError(result.error);
          return;
        }
        setTrelloAccount(result.data.account);
        setTrelloBoards(result.data.boards);
      })
      .catch(() => {
        if (cancelled) return;
        setBoardsLoading(false);
        setBoardsError("Could not load Trello boards. Try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [trelloToken, boardsRetry]);

  useEffect(() => {
    let active = true;

    async function loadMembers() {
      const keycloakPromise = getWorkspaceImportKeycloakMembers(
        workspaceId,
      ).catch(() => null);
      try {
        const result = await getWorkspaceImportMembers(workspaceId);
        if (!active) return;
        if (!result.ok) {
          setMembers([]);
          setMembersError(result.error);
          return;
        }
        setMembers(result.data.members);
        setMembersError(null);

        try {
          const keycloak = await keycloakPromise;
          if (!active || !keycloak || !keycloak.ok) return;
          setMembers((current) => {
            const existing = new Set((current ?? []).map((entry) => entry.id));
            const emails = new Set(
              (current ?? [])
                .map((entry) => entry.email?.trim().toLowerCase())
                .filter((email): email is string => Boolean(email)),
            );
            const extra = keycloak.data.filter(
              (entry) =>
                !existing.has(entry.id) &&
                !(entry.email && emails.has(entry.email.toLowerCase())),
            );
            if (extra.length === 0) return current;
            return [...(current ?? []), ...extra].sort((a, b) => {
              if (a.isMember !== b.isMember) return a.isMember ? -1 : 1;
              return (a.name ?? a.email ?? "").localeCompare(
                b.name ?? b.email ?? "",
                undefined,
                { sensitivity: "base" },
              );
            });
          });
        } catch {
          // The live Keycloak directory is optional; local members stay usable.
        }
      } catch {
        if (!active) return;
        setMembers([]);
        setMembersError(
          "Could not load workspace members. Refresh the page and try again.",
        );
      }
    }

    void loadMembers();
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const dropzone = useDropzone({
    accept: {
      "application/json": [".json"],
      "text/plain": [".json"],
    },
    maxFiles: 1,
    maxSize: MAX_FILE_BYTES,
    disabled: pending || reading,
    noClick: true,
    noKeyboard: true,
    onDrop: (files) => {
      const file = files[0];
      if (file) void readFile(file);
    },
    onDropRejected: (rejections) => {
      const tooLarge = rejections.some((rejection) =>
        rejection.errors.some((error) => error.code === "file-too-large"),
      );
      setFileError(
        tooLarge
          ? "That export is larger than 20 MB."
          : "Use a Trello JSON export (.json).",
      );
    },
  });

  async function readFile(file: File) {
    setFileError(null);
    if (file.size > MAX_FILE_BYTES) {
      setFileError("That export is larger than 20 MB.");
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        throw new Error("That file isn’t valid JSON.");
      }
      const parsed = parseTrelloBoard(raw);
      setSource("json");
      setJsonFallbackOpen(true);
      setData(parsed);
      setBoardName(parsed.name);
      setFileName(file.name);
      setFileSize(file.size);
      setMapping({});
      setImagesOpen(
        parsed.counts.attachments > 0 && !trelloToken.trim(),
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not read that Trello export.";
      setFileError(message);
      toast.error(message);
    } finally {
      setReading(false);
    }
  }

  function clearFile() {
    setData(null);
    setSource(null);
    setSelectedBoardId("");
    setBoardError(null);
    setBoardName("");
    setFileName(null);
    setFileSize(0);
    setMapping({});
    setFileError(null);
    setImagesOpen(false);
  }

  function changeBoard() {
    setData(null);
    setSource(null);
    setSelectedBoardId("");
    setBoardName("");
    setFileName(null);
    setFileSize(0);
    setMapping({});
    setBoardError(null);
    setImagesOpen(false);
  }

  function disconnectTrello() {
    if (source === "trello") {
      setData(null);
      setSource(null);
      setBoardName("");
      setFileName(null);
      setFileSize(0);
      setMapping({});
      setImagesOpen(false);
    }
    setTrelloToken("");
    setTrelloAccount(null);
    setTrelloBoards([]);
    setBoardsError(null);
    setBoardsLoading(false);
    setManualToken("");
    setManualTokenOpen(false);
    setSelectedBoardId("");
    setBoardError(null);
  }

  async function chooseTrelloBoard(boardId: string) {
    const token = trelloToken.trim();
    setSelectedBoardId(boardId);
    setBoardError(null);
    if (!token || !boardId) return;
    setBoardLoading(true);
    try {
      const result = await fetchTrelloBoardImport({ token, boardId });
      if (!result.ok) {
        setData(null);
        setSelectedBoardId("");
        setBoardError(result.error);
        return;
      }
      setSource("trello");
      setData(result.data);
      setBoardName(result.data.name);
      setMapping({});
      setImagesOpen(false);
      setFileName(result.data.name);
      setFileSize(0);
    } catch {
      setData(null);
      setSelectedBoardId("");
      setBoardError("Could not read that Trello board. Try again.");
    } finally {
      setBoardLoading(false);
    }
  }

  function assign(member: TrelloImportMember, userId: string) {
    setMapping((current) => {
      const next = { ...current };
      if (!userId || userId === UNASSIGNED) delete next[member.id];
      else next[member.id] = userId;
      return next;
    });
  }

  function matchNames() {
    if (!data || !members || members.length === 0) return;
    const candidates = members.map((member) => {
      const label = memberLabel(member);
      const words = nameWords(label);
      return {
        id: member.id,
        name: normalizedName(label),
        words,
        compact: words.join(""),
        emailPrefix: member.email?.split("@")[0]?.trim().toLowerCase() ?? "",
      };
    });

    const next = { ...mapping };
    const used = new Set(Object.values(next).filter(Boolean));
    let matched = 0;
    for (const trelloMember of data.members) {
      if (next[trelloMember.id]) continue;
      const targetName = normalizedName(trelloMember.name);
      const targetWords = nameWords(trelloMember.name);
      const targetCompact = targetWords.join("");
      const username = trelloMember.username.toLowerCase();

      const exact = candidates.filter((entry) => entry.name === targetName);
      const byEmail = candidates.filter(
        (entry) => entry.emailPrefix && entry.emailPrefix === username,
      );
      const contains = candidates.filter((entry) => {
        if (
          targetCompact.length >= 4 &&
          entry.compact.length >= 4 &&
          (entry.compact.includes(targetCompact) ||
            targetCompact.includes(entry.compact))
        ) {
          return true;
        }
        if (
          targetWords.length > 1 &&
          targetWords.every((word) => entry.words.includes(word))
        ) {
          return true;
        }
        return (
          entry.words.length > 1 &&
          entry.words.every((word) => targetWords.includes(word))
        );
      });

      const match = [exact, byEmail, contains].find(
        (list) => list.length === 1,
      )?.[0];
      if (match && !used.has(match.id)) {
        next[trelloMember.id] = match.id;
        used.add(match.id);
        matched += 1;
      }
    }
    setMapping(next);
    if (matched === 0) {
      toast.info("No matching names or usernames found.");
    } else {
      toast.success(
        `Matched ${matched} ${matched === 1 ? "member" : "members"} by name.`,
      );
    }
  }

  const mappedMembers = data
    ? data.members.filter((member) => mapping[member.id]).length
    : 0;
  const mappedCards = data
    ? data.cards.filter((card) =>
        card.memberIds.some((memberId) => mapping[memberId]),
      ).length
    : 0;
  const canImport = Boolean(
    data &&
      boardName.trim() &&
      !reading &&
      !boardLoading &&
      !pending &&
      members !== null &&
      (source !== "trello" || trelloToken.trim().length > 0),
  );
  const trelloConnected = trelloToken.trim().length > 0;
  const manualAuthorizeUrl = trelloAuthorizeUrl({ key: TRELLO_APP_KEY });

  function connectTrello() {
    const returnUrl = `${window.location.origin}/trello/token`;
    const popup = window.open(
      trelloAuthorizeUrl({ key: TRELLO_APP_KEY, returnUrl }),
      "orbitask-trello",
      "popup=yes,width=520,height=760",
    );
    if (!popup) {
      toast.info("Allow popups for Orbitask, or enter a token manually.");
      setManualTokenOpen(true);
      return;
    }
    popup.focus();
  }

  function connectManualToken() {
    const token = manualToken.trim();
    if (!token) {
      toast.error("Paste a Trello token first.");
      return;
    }
    startTrelloSession(token);
    setManualToken("");
    setManualTokenOpen(false);
  }

  function submit() {
    if (!data || !canImport) return;
    const name = boardName.trim();
    const token = trelloToken.trim();
    startTransition(async () => {
      const result = await importTrelloBoard({
        workspaceId,
        name,
        lists: data.lists,
        labels: data.labels,
        cards: data.cards,
        memberMap: Object.fromEntries(
          data.members.map((member) => [member.id, mapping[member.id] ?? null]),
        ),
        trelloAuth: token ? { key: TRELLO_APP_KEY, token } : undefined,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const added =
        result.data.addedMembers > 0
          ? ` Added ${result.data.addedMembers} ${result.data.addedMembers === 1 ? "person" : "people"} to the workspace.`
          : "";
      const images =
        result.data.imagesImported > 0
          ? ` Copied ${result.data.imagesImported} ${result.data.imagesImported === 1 ? "image" : "images"}.`
          : "";
      toast.success(
        `Imported “${name}” with ${result.data.lists} ${result.data.lists === 1 ? "list" : "lists"} and ${result.data.cards} ${result.data.cards === 1 ? "card" : "cards"}.${added}${images}`,
      );
      if (result.data.imagesNeedAuth) {
        toast.warning(
          "Card images were not copied. Connect Trello in the import dialog to bring them over.",
          { duration: 8000 },
        );
      } else if (result.data.imagesSkipped > 0) {
        toast.warning(
          result.data.imagesImported === 0
            ? "Card images could not be copied. Reconnect Trello and try again."
            : `${result.data.imagesSkipped} ${result.data.imagesSkipped === 1 ? "image was" : "images were"} skipped.`,
        );
      }
      onClose();
      router.push(`/b/${result.data.boardId}`);
      router.refresh();
    });
  }

  return (
    <DialogContent className="h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:h-[min(92dvh,720px)] sm:max-w-[900px]">
      <div className="flex h-full min-h-0 flex-col">
        <DialogHeader className="shrink-0 gap-1 border-b border-border/70 px-5 py-4 pr-14">
          <DialogTitle>Import from Trello</DialogTitle>
          <DialogDescription className="text-xs">
            Bring a Trello board into {workspaceName}. Trello accounts are never
            created — map each person to someone already in this workspace.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-5 p-4 sm:p-5">
            {fileError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed text-destructive"
              >
                {fileError}
              </div>
            )}

            {!data && !jsonFallbackOpen && (
              <section className="rounded-xl border border-border/70 bg-muted/10 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-border/70 bg-background shadow-sm">
                    <Link2 className="size-5 text-muted-foreground" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold">Connect Trello</h3>
                    <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted-foreground">
                      Sign in to Trello to pick a board and import its lists,
                      cards, labels, checklists, due dates, and images directly.
                      Orbitask only requests read access.
                    </p>
                  </div>
                </div>

                {boardsLoading ||
                (trelloToken && !trelloAccount && !boardsError) ? (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2.5 text-xs text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    Loading your Trello boards…
                  </div>
                ) : trelloToken && boardsError ? (
                  <div className="mt-4 space-y-2">
                    <div
                      role="alert"
                      className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed text-destructive"
                    >
                      {boardsError}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={retryTrelloBoards}
                      >
                        Try again
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={disconnectTrello}
                      >
                        Disconnect
                      </Button>
                    </div>
                  </div>
                ) : trelloToken && trelloAccount ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600 text-[10px] font-semibold text-white"
                        >
                          {initials(
                            trelloAccount.fullName ||
                              trelloAccount.username ||
                              "Trello",
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-emerald-800 dark:text-emerald-200">
                            {trelloAccount.fullName ||
                              trelloAccount.username ||
                              "Trello account"}
                          </p>
                          {trelloAccount.username && (
                            <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-300">
                              @{trelloAccount.username}
                            </p>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="shrink-0 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-emerald-300"
                        onClick={disconnectTrello}
                      >
                        Disconnect
                      </Button>
                    </div>

                    {trelloBoards.length === 0 ? (
                      <p className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
                        No open Trello boards were found on this account.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        <Label htmlFor="trello-connect-board">
                          Choose a Trello board
                        </Label>
                        <Select
                          value={selectedBoardId}
                          onValueChange={(value) => {
                            void chooseTrelloBoard(value);
                          }}
                          disabled={boardLoading}
                          searchable
                          searchPlaceholder="Search Trello boards…"
                        >
                          <SelectTrigger
                            id="trello-connect-board"
                            className="w-full"
                            aria-label="Choose a Trello board"
                          >
                            <SelectValue placeholder="Choose a Trello board…" />
                          </SelectTrigger>
                          <SelectContent>
                            {trelloBoards.map((board) => (
                              <SelectItem key={board.id} value={board.id}>
                                {board.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {boardLoading && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Reading board from Trello…
                      </div>
                    )}
                    {boardError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed text-destructive"
                      >
                        {boardError}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        className="h-9 gap-1.5"
                        onClick={connectTrello}
                        disabled={reading || pending}
                      >
                        <Link2 className="size-4" />
                        Connect Trello
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8"
                        onClick={() =>
                          setManualTokenOpen((current) => !current)
                        }
                      >
                        {manualTokenOpen
                          ? "Hide token field"
                          : "Enter token manually"}
                      </Button>
                    </div>

                    {manualTokenOpen && (
                      <div className="mt-3 space-y-2 rounded-lg border border-border/70 bg-background/50 p-3">
                        <Label htmlFor="trello-connect-token">
                          Read-only Trello token
                        </Label>
                        <Input
                          id="trello-connect-token"
                          value={manualToken}
                          onChange={(event) =>
                            setManualToken(event.target.value)
                          }
                          type="password"
                          placeholder="Trello token"
                          aria-label="Trello connection token"
                          autoComplete="off"
                          spellCheck={false}
                          className="h-9 font-mono text-xs"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={manualAuthorizeUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="text-[11px] font-medium text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand"
                          >
                            Authorize in a new tab
                          </a>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8"
                            disabled={!manualToken.trim()}
                            onClick={connectManualToken}
                          >
                            Connect
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="my-4 flex items-center gap-3">
                      <span className="h-px flex-1 bg-border" />
                      <span className="text-[11px] font-medium text-muted-foreground">
                        or
                      </span>
                      <span className="h-px flex-1 bg-border" />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 w-full gap-1.5"
                      onClick={() => setJsonFallbackOpen(true)}
                    >
                      <FileJson className="size-4" />
                      Upload JSON export instead
                    </Button>
                  </>
                )}
              </section>
            )}

            {jsonFallbackOpen && !data && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Upload a Trello JSON export
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="gap-1"
                  onClick={() => setJsonFallbackOpen(false)}
                >
                  <ArrowLeft className="size-3.5" />
                  Connect Trello instead
                </Button>
              </div>
            )}

            {(jsonFallbackOpen || source === "json") && (
              <div
                {...dropzone.getRootProps({
                  tabIndex: -1,
                  "aria-hidden": data ? true : undefined,
                })}
                className={cn(
                  "relative rounded-xl border border-dashed border-border/80 bg-muted/20 transition-colors",
                  dropzone.isDragActive &&
                    "border-foreground/40 bg-muted/40 ring-2 ring-ring/30",
                  data && "hidden",
                )}
              >
                <input {...dropzone.getInputProps()} />
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <span className="grid size-12 place-items-center rounded-xl border border-border/70 bg-background shadow-sm">
                    {reading ? (
                      <Loader2 className="size-5 animate-spin text-muted-foreground" />
                    ) : (
                      <Upload className="size-5 text-muted-foreground" />
                    )}
                  </span>
                  <p className="mt-4 text-sm font-medium">
                    Drop your Trello export here
                  </p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    In Trello, open Menu → Print, export and share → Export as
                    JSON. The file stays in your browser until you import.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4 h-9 gap-1.5"
                    onClick={() => dropzone.open()}
                    disabled={reading || pending}
                  >
                    {reading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <FileJson className="size-4" />
                    )}
                    Choose JSON file
                  </Button>
                </div>
              </div>
            )}

            {data && (
              <>
                {source === "trello" ? (
                  <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border/60 bg-background">
                      <ListTree className="size-5 text-muted-foreground" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {data.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Imported from Trello
                        {trelloAccount?.username
                          ? ` · @${trelloAccount.username}`
                          : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 shrink-0"
                      onClick={changeBoard}
                      disabled={pending}
                    >
                      Change board
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border/60 bg-background">
                      <FileJson className="size-5 text-muted-foreground" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {fileName ?? "Trello export"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatBytes(fileSize)} · Trello board export
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 shrink-0"
                      onClick={() => dropzone.open()}
                      disabled={reading || pending}
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0 text-muted-foreground"
                      onClick={clearFile}
                      disabled={pending}
                      aria-label="Remove selected file"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_230px]">
                  <div className="space-y-1.5">
                    <Label htmlFor="trello-import-name">Board title</Label>
                    <Input
                      id="trello-import-name"
                      value={boardName}
                      onChange={(event) => setBoardName(event.target.value)}
                      maxLength={80}
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Workspace</Label>
                    <div className="flex h-10 items-center gap-2 rounded-md border border-input bg-muted/30 px-3">
                      <ListTree
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="truncate text-sm">{workspaceName}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {data.counts.lists}{" "}
                    {data.counts.lists === 1 ? "list" : "lists"} ·{" "}
                    {data.counts.cards}{" "}
                    {data.counts.cards === 1 ? "card" : "cards"} ·{" "}
                    {data.counts.labels}{" "}
                    {data.counts.labels === 1 ? "label" : "labels"} ·{" "}
                    {data.counts.members}{" "}
                    {data.counts.members === 1
                      ? "Trello member"
                      : "Trello members"}
                    {data.counts.checklists > 0
                      ? ` · ${data.counts.checklists} ${data.counts.checklists === 1 ? "checklist" : "checklists"}`
                      : ""}
                  </p>
                  {(data.counts.archivedLists > 0 ||
                    data.counts.archivedCards > 0) && (
                    <p className="text-[11px] text-muted-foreground">
                      {data.counts.archivedLists > 0
                        ? `${data.counts.archivedLists} archived ${data.counts.archivedLists === 1 ? "list" : "lists"}`
                        : ""}
                      {data.counts.archivedLists > 0 &&
                      data.counts.archivedCards > 0
                        ? " and "
                        : ""}
                      {data.counts.archivedCards > 0
                        ? `${data.counts.archivedCards} archived ${data.counts.archivedCards === 1 ? "card" : "cards"}`
                        : ""}{" "}
                      come along in the archive.
                    </p>
                  )}
                  {data.counts.skippedCards > 0 && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      {data.counts.skippedCards}{" "}
                      {data.counts.skippedCards === 1 ? "card was" : "cards were"}{" "}
                      skipped because the list is missing from the export.
                    </p>
                  )}
                </div>

                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold">Member mapping</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {members?.some((member) => !member.isMember)
                          ? "Search everyone in Keycloak. People outside this workspace are added when you import."
                          : "Cards keep their assignees only where you choose a person. Everyone else stays unassigned."}
                      </p>
                    </div>
                    {data.members.length > 0 && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="gap-1"
                          onClick={matchNames}
                          disabled={!members || members.length === 0 || pending}
                        >
                          <Sparkles className="size-3" />
                          Match names
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setMapping({})}
                          disabled={pending || mappedMembers === 0}
                        >
                          Clear
                        </Button>
                      </div>
                    )}
                  </div>

                  {membersError && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
                      <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                        {membersError}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="shrink-0 text-amber-700 hover:bg-amber-500/10 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200"
                        onClick={() => window.location.reload()}
                      >
                        Reload
                      </Button>
                    </div>
                  )}

                  {data.members.length === 0 ? (
                    <p className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
                      No Trello members are on this board, so every card will
                      start unassigned.
                    </p>
                  ) : members === null ? (
                    <div className="space-y-2 rounded-xl border border-border/60 bg-muted/10 p-3">
                      {[0, 1, 2].map((row) => (
                        <div
                          key={row}
                          className="flex animate-pulse items-center gap-3"
                        >
                          <span className="size-8 rounded-full bg-muted" />
                          <span className="h-3 w-36 rounded bg-muted" />
                          <span className="ml-auto h-8 w-44 rounded-md bg-muted" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-border/70">
                      <div className="hidden items-center gap-2 border-b border-border/60 bg-muted/30 px-3 py-1.5 text-[10px] font-medium text-muted-foreground sm:grid sm:grid-cols-[minmax(0,1fr)_1.5rem_15rem]">
                        <span>From Trello</span>
                        <span />
                        <span>Orbitask member</span>
                      </div>
                      <div className="divide-y divide-border/60">
                        {data.members.map((member) => {
                          const assigned = mapping[member.id] ?? UNASSIGNED;
                          return (
                            <div
                              key={member.id}
                              className="grid items-center gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_1.5rem_15rem]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  aria-hidden
                                  className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground"
                                >
                                  {initials(member.name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">
                                    {member.name}
                                  </p>
                                  <p className="truncate text-[11px] text-muted-foreground">
                                    {member.username
                                      ? `@${member.username}`
                                      : "Trello member"}
                                    {member.cardCount > 0
                                      ? ` · ${member.cardCount} ${member.cardCount === 1 ? "card" : "cards"}`
                                      : " · no assigned cards"}
                                  </p>
                                </div>
                              </div>
                              <ArrowRight
                                aria-hidden
                                className="hidden size-3.5 text-muted-foreground/60 sm:block"
                              />
                              <Select
                                value={assigned}
                                onValueChange={(value) =>
                                  assign(member, value)
                                }
                                searchable
                                searchPlaceholder="Search people…"
                              >
                                <SelectTrigger
                                  aria-label={`Assign ${member.name} to an Orbitask member`}
                                  className="w-full"
                                >
                                  <SelectValue placeholder="Unassigned" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={UNASSIGNED}>
                                    <span className="flex items-center gap-2">
                                      <UserRound
                                        aria-hidden
                                        className="size-3.5 text-muted-foreground"
                                      />
                                      Unassigned
                                    </span>
                                  </SelectItem>
                                  {members.map((option) => (
                                    <SelectItem key={option.id} value={option.id}>
                                      <span className="flex min-w-0 items-center gap-2">
                                        <UserAvatar
                                          name={memberLabel(option)}
                                          image={option.image}
                                          size="xs"
                                        />
                                        <span className="truncate">
                                          {memberLabel(option)}
                                        </span>
                                        {!option.isMember && (
                                          <span className="ml-auto shrink-0 text-[10px] font-medium text-brand">
                                            Add
                                          </span>
                                        )}
                                      </span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {data.members.length > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      {mappedMembers} of {data.members.length} mapped ·{" "}
                      {mappedCards === 0
                        ? "cards stay unassigned"
                        : `${mappedCards} ${mappedCards === 1 ? "card keeps its" : "cards keep their"} assignee`}
                    </p>
                  )}
                </section>

                {source === "trello" ? (
                  <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/10 p-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        Card images will be copied
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {data.counts.attachments > 0
                          ? `${data.counts.attachments} ${data.counts.attachments === 1 ? "image attachment will be copied" : "image attachments will be copied"} automatically from Trello during import.`
                          : "This Trello board has no image attachments to copy."}
                      </p>
                    </div>
                  </div>
                ) : (
                <section className="rounded-xl border border-border/70 bg-muted/10">
                  <button
                    type="button"
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                    onClick={() => setImagesOpen((current) => !current)}
                    aria-expanded={imagesOpen}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/60 bg-background">
                      <ImageIcon className="size-4 text-muted-foreground" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        Copy card images
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {data.counts.attachments > 0
                          ? `${data.counts.attachments} ${data.counts.attachments === 1 ? "image attachment" : "image attachments"} · connect Trello to copy`
                          : "Optional · connect Trello to copy"}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                        imagesOpen && "rotate-180",
                      )}
                    />
                  </button>
                  {imagesOpen && (
                    <div className="space-y-3 border-t border-border/60 px-3 py-3">
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Trello protects image files. Connect Trello to copy
                        them with a read-only token that expires after one day.
                        The token is used once for this import and is never
                        stored.
                      </p>
                      {trelloConnected ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="size-3.5 shrink-0" />
                            Trello connected. Images will be copied on import.
                          </span>
                          <button
                            type="button"
                            className="text-[11px] font-medium text-emerald-700 underline underline-offset-2 hover:no-underline dark:text-emerald-300"
                            onClick={disconnectTrello}
                          >
                            Disconnect
                          </button>
                        </div>
                      ) : (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-9 w-full gap-1.5"
                            onClick={connectTrello}
                          >
                            <ImageIcon className="size-4" />
                            Connect Trello
                          </Button>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-muted-foreground">
                              or paste a read-only token
                            </span>
                            <a
                              href={manualAuthorizeUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="shrink-0 text-[11px] font-medium text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand"
                            >
                              Authorize in a new tab
                            </a>
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              value={manualToken}
                              onChange={(event) =>
                                setManualToken(event.target.value)
                              }
                              type="password"
                              placeholder="Trello token"
                              aria-label="Trello token"
                              autoComplete="off"
                              spellCheck={false}
                              className="h-9 font-mono text-xs"
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              className="h-9 shrink-0"
                              disabled={!manualToken.trim()}
                              onClick={connectManualToken}
                            >
                              Use token
                            </Button>
                          </div>
                        </>
                      )}
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Without Trello access the board still imports; only
                        images are skipped.
                      </p>
                    </div>
                  )}
                </section>
                )}

                <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" />
                  Lists, cards, labels, checklists, due dates, and workflow
                  steps are imported. Comments and custom fields stay in
                  Trello. Connected Trello boards copy images automatically;
                  JSON uploads can connect Trello separately to copy images.
                </p>
              </>
            )}
          </div>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-4 py-3 sm:px-5">
          <div>
            {onBack && (
              <Button
                type="button"
                variant="ghost"
                className="h-9 gap-1.5"
                onClick={onBack}
                disabled={pending}
              >
                <ArrowLeft className="size-4" />
                Back to new board
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-9"
              onClick={onClose}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-9 min-w-32 gap-1.5"
              onClick={submit}
              disabled={!canImport}
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Import board
            </Button>
          </div>
        </footer>
      </div>
    </DialogContent>
  );
}

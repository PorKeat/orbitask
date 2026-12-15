"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LockKeyhole,
  Plus,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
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
import { useTheme } from "@/components/theme-provider";
import { DateField } from "@/features/boards/components/date-field";
import { cn } from "@/lib/utils";
import {
  applyTelegramDescriptionPattern,
  applyTelegramTitlePattern,
  telegramPriorityLabel,
} from "@/lib/telegram-shared";

type TelegramWebApp = {
  initData: string;
  colorScheme?: string;
  ready: () => void;
  expand: () => void;
  openLink?: (url: string) => void;
  HapticFeedback?: {
    notificationOccurred?: (type: "error" | "success" | "warning") => void;
  };
  MainButton?: {
    setText: (text: string) => void;
    show: () => void;
    hide: () => void;
    showProgress?: (leaveActive?: boolean) => void;
    hideProgress?: () => void;
    enable: () => void;
    disable: () => void;
    onClick: (handler: () => void) => void;
    offClick: (handler: () => void) => void;
  };
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

type BootstrapBoard = {
  id: string;
  name: string;
  workspaceId: string;
  workspaceName: string;
  lists: Array<{ id: string; title: string }>;
  members: Array<{ id: string; name: string }>;
};

type BootstrapTemplate = {
  id: string;
  name: string;
  boardId: string;
  listId: string;
  titlePattern: string;
  descriptionPattern: string | null;
  defaultPriority: string;
};

type BootstrapData = {
  session: {
    userId: string;
    name: string | null;
    telegramUsername: string | null;
  };
  boards: BootstrapBoard[];
  templates: BootstrapTemplate[];
  botUsername: string | null;
};

type CardResult = {
  cardId: string;
  boardId: string;
  url: string;
  title?: string;
  listName?: string;
  priority?: string;
};

type ViewState =
  | { kind: "loading" }
  | { kind: "no-telegram" }
  | { kind: "error"; message: string }
  | { kind: "link"; message: string }
  | { kind: "form"; data: BootstrapData }
  | { kind: "success"; data: BootstrapData; card: CardResult };

function MiniAppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div
        aria-hidden
        className="app-ambient pointer-events-none absolute inset-0"
      />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col">
        <header className="flex items-center gap-2.5 border-b border-border/50 bg-background/65 px-4 py-3 backdrop-blur-xl">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-border/60 bg-card/80 shadow-sm">
            <Image
              src="/brand/orbitask-mark.svg"
              alt=""
              width={20}
              height={20}
              className="size-5"
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-none font-semibold">Orbitask</p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Telegram Mini App
            </p>
          </div>
          <span className="flex items-center gap-1 rounded-full border border-border/60 bg-card/70 px-2 py-1 text-[10px] font-medium text-muted-foreground">
            <LockKeyhole className="size-2.5" />
            Secure
          </span>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

export function TelegramMiniApp() {
  const { setTheme } = useTheme();
  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const [initData, setInitData] = useState("");
  const [linkCode, setLinkCode] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const webAppRef = useRef<TelegramWebApp | null>(null);
  const submitRef = useRef<(() => void) | null>(null);

  const loadBootstrap = useCallback(async (data: string) => {
    setView({ kind: "loading" });
    try {
      const response = await fetch("/api/telegram/mini-app/bootstrap", {
        method: "POST",
        headers: { "x-telegram-init-data": data },
      });
      const payload = (await response.json()) as
        | BootstrapData
        | { error?: string; code?: string };
      if (!response.ok) {
        if (
          response.status === 409 &&
          "code" in payload &&
          payload.code === "link_required"
        ) {
          setView({
            kind: "link",
            message:
              payload.error ??
              "Link your Telegram account to Orbitask first.",
          });
          return;
        }
        setView({
          kind: "error",
          message:
            ("error" in payload && payload.error) ||
            "Could not open the Orbitask app.",
        });
        return;
      }
      setView({ kind: "form", data: payload as BootstrapData });
    } catch {
      setView({
        kind: "error",
        message: "Could not reach Orbitask. Check your connection and try again.",
      });
    }
  }, []);

  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    if (!webApp || !webApp.initData) {
      setView({ kind: "no-telegram" });
      return;
    }
    webAppRef.current = webApp;
    webApp.ready();
    webApp.expand();
    if (webApp.colorScheme === "dark" || webApp.colorScheme === "light") {
      setTheme(webApp.colorScheme);
    }
    setInitData(webApp.initData);
    void loadBootstrap(webApp.initData);
  }, [loadBootstrap, setTheme]);

  useEffect(() => {
    const mainButton = webAppRef.current?.MainButton;
    if (!mainButton) return;
    if (view.kind !== "form") {
      mainButton.hide();
      return;
    }
    const handler = () => submitRef.current?.();
    mainButton.setText("Create card");
    mainButton.show();
    mainButton.onClick(handler);
    return () => {
      mainButton.offClick(handler);
      mainButton.hide();
    };
  }, [view.kind]);

  async function linkAccount() {
    if (!linkCode.trim()) {
      setLinkError("Enter the code from Orbitask settings.");
      return;
    }
    setLinking(true);
    setLinkError(null);
    try {
      const response = await fetch("/api/telegram/mini-app/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-init-data": initData,
        },
        body: JSON.stringify({ code: linkCode.trim() }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setLinkError(payload.error ?? "Could not link the account.");
        return;
      }
      await loadBootstrap(initData);
    } catch {
      setLinkError("Could not link the account. Try again.");
    } finally {
      setLinking(false);
    }
  }

  if (view.kind === "loading") {
    return (
      <MiniAppShell>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="grid size-14 place-items-center rounded-2xl border border-border/60 bg-card shadow-sm">
            <Image
              src="/brand/orbitask-mark.svg"
              alt=""
              width={28}
              height={28}
              className="size-7 motion-safe:animate-pulse"
            />
          </span>
          <p className="text-sm font-medium">Opening Orbitask…</p>
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        </div>
      </MiniAppShell>
    );
  }

  if (view.kind === "no-telegram") {
    return (
      <MiniAppShell>
        <div className="flex flex-1 items-center px-4 py-10">
          <div className="w-full rounded-3xl border border-border/60 bg-card p-6 text-center shadow-[0_24px_60px_-40px_rgba(15,23,42,0.4)]">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted">
              <LockKeyhole className="size-5 text-muted-foreground" />
            </span>
            <h1 className="mt-4 text-xl font-semibold tracking-tight">
              Open from Telegram
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This is the Orbitask Telegram Mini App. Open it from the Orbitask
              bot’s “New card” button.
            </p>
          </div>
        </div>
      </MiniAppShell>
    );
  }

  if (view.kind === "error") {
    return (
      <MiniAppShell>
        <div className="flex flex-1 items-center px-4 py-10">
          <div className="w-full rounded-3xl border border-border/60 bg-card p-6 text-center shadow-[0_24px_60px_-40px_rgba(15,23,42,0.4)]">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </span>
            <h1 className="mt-4 text-lg font-semibold">
              Could not open Orbitask
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{view.message}</p>
            <Button className="mt-5 w-full" onClick={() => loadBootstrap(initData)}>
              Try again
            </Button>
          </div>
        </div>
      </MiniAppShell>
    );
  }

  if (view.kind === "link") {
    return (
      <MiniAppShell>
        <div className="flex flex-1 items-center px-4 py-8">
          <div className="w-full rounded-3xl border border-border/60 bg-card p-5 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.4)]">
            <span className="grid size-11 place-items-center rounded-2xl bg-muted">
              <LockKeyhole className="size-5 text-muted-foreground" />
            </span>
            <h1 className="mt-4 text-xl font-semibold tracking-tight">
              Link your Orbitask account
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {view.message}
            </p>

            <ol className="mt-5 space-y-3">
              {[
                "Open Orbitask in your browser.",
                "Go to Workspace Settings → Telegram and click Link Telegram account.",
                "Paste the code below.",
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border/60 bg-background text-[11px] font-semibold">
                    {index + 1}
                  </span>
                  <span className="text-sm leading-relaxed text-muted-foreground">
                    {step}
                  </span>
                </li>
              ))}
            </ol>

            <div className="mt-5 space-y-2">
              <Label htmlFor="telegram-link-code">Link code</Label>
              <Input
                id="telegram-link-code"
                value={linkCode}
                onChange={(event) => setLinkCode(event.target.value)}
                placeholder="Paste your link code"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 rounded-xl"
              />
              {linkError && (
                <p className="text-xs text-destructive">{linkError}</p>
              )}
              <Button
                className="h-11 w-full rounded-xl"
                size="lg"
                disabled={linking || !linkCode.trim()}
                onClick={linkAccount}
              >
                {linking && <Loader2 className="size-4 animate-spin" />}
                Link account
              </Button>
            </div>
          </div>
        </div>
      </MiniAppShell>
    );
  }

  if (view.kind === "success") {
    const openCard = () => {
      const webApp = webAppRef.current;
      if (webApp?.openLink) webApp.openLink(view.card.url);
      else window.open(view.card.url, "_blank", "noopener,noreferrer");
    };
    return (
      <MiniAppShell>
        <div className="flex flex-1 items-center px-4 py-8">
          <div className="w-full rounded-3xl border border-border/60 bg-card p-6 text-center shadow-[0_28px_70px_-42px_rgba(15,23,42,0.45)] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 motion-safe:duration-300">
            <span className="relative mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <span className="absolute inset-0 rounded-full ring-1 ring-emerald-500/20" />
              <CheckCircle2 className="size-8" />
            </span>
            <h1 className="mt-5 text-xl font-semibold tracking-tight">
              Card created
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              It’s ready in Orbitask.
            </p>

            <div className="mt-5 rounded-2xl border border-border/60 bg-muted/30 p-4 text-left">
              <p className="text-sm font-semibold">
                {view.card.title ?? "New card"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span>{view.card.listName ?? "Board"}</span>
                <span aria-hidden>·</span>
                <span>{telegramPriorityLabel(view.card.priority)}</span>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <Button
                className="h-11 w-full gap-1.5 rounded-xl"
                size="lg"
                onClick={openCard}
              >
                Open card
                <ExternalLink className="size-4" />
              </Button>
              <Button
                variant="outline"
                className="h-11 w-full gap-1.5 rounded-xl"
                size="lg"
                onClick={() => setView({ kind: "form", data: view.data })}
              >
                <Plus className="size-4" />
                Create another
              </Button>
            </div>
          </div>
        </div>
      </MiniAppShell>
    );
  }

  return (
    <CardForm
      data={view.data}
      initData={initData}
      submitRef={submitRef}
      webAppRef={webAppRef}
      onLinkedRequired={(message) => setView({ kind: "link", message })}
      onCreated={(card) => setView({ kind: "success", data: view.data, card })}
      onError={(message) => setView({ kind: "error", message })}
    />
  );
}

function CardForm({
  data,
  initData,
  submitRef,
  webAppRef,
  onLinkedRequired,
  onCreated,
  onError,
}: {
  data: BootstrapData;
  initData: string;
  submitRef: MutableRefObject<(() => void) | null>;
  webAppRef: MutableRefObject<TelegramWebApp | null>;
  onLinkedRequired: (message: string) => void;
  onCreated: (card: CardResult) => void;
  onError: (message: string) => void;
}) {
  const firstBoard = data.boards[0];
  const [boardId, setBoardId] = useState(firstBoard?.id ?? "");
  const [listId, setListId] = useState(firstBoard?.lists[0]?.id ?? "");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("NONE");
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [assigneeId, setAssigneeId] = useState("none");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasNativeButton, setHasNativeButton] = useState<boolean | null>(null);

  const board = data.boards.find((entry) => entry.id === boardId);
  const templates = data.templates.filter(
    (template) => template.boardId === boardId,
  );

  function applyTemplate(template: BootstrapTemplate) {
    setSelectedTemplateId(template.id);
    setBoardId(template.boardId);
    setListId(template.listId);
    setPriority(template.defaultPriority);
    setTitle((current) =>
      applyTelegramTitlePattern(template.titlePattern, current),
    );
    setDescription((current) =>
      applyTelegramDescriptionPattern(template.descriptionPattern, current),
    );
  }

  const submit = useCallback(async () => {
    if (submitting) return;
    if (!title.trim()) {
      setError("Add a title for the card.");
      return;
    }
    if (!listId) {
      setError("Choose a list for the card.");
      return;
    }
    setError(null);
    setSubmitting(true);
    webAppRef.current?.MainButton?.showProgress?.(true);
    try {
      const response = await fetch("/api/telegram/mini-app/cards", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-init-data": initData,
        },
        body: JSON.stringify({
          listId,
          title: title.trim(),
          description: description.trim(),
          priority,
          dueAt: dueDate
            ? new Date(
                dueDate.getFullYear(),
                dueDate.getMonth(),
                dueDate.getDate(),
                17,
                0,
                0,
              ).toISOString()
            : null,
          assigneeId: assigneeId === "none" ? null : assigneeId,
        }),
      });
      const payload = (await response.json()) as
        | ({ ok: true } & CardResult)
        | { error?: string; code?: string };
      if (!response.ok) {
        if ("code" in payload && payload.code === "link_required") {
          onLinkedRequired(
            payload.error ?? "Link your Telegram account first.",
          );
          return;
        }
        setError(
          ("error" in payload && payload.error) || "Could not create the card.",
        );
        webAppRef.current?.HapticFeedback?.notificationOccurred?.("error");
        return;
      }
      webAppRef.current?.HapticFeedback?.notificationOccurred?.("success");
      const result = payload as CardResult;
      onCreated({
        cardId: result.cardId,
        boardId: result.boardId,
        url: result.url,
        title: result.title,
        listName: result.listName,
        priority: result.priority,
      });
    } catch {
      setError("Could not reach Orbitask. Try again.");
    } finally {
      setSubmitting(false);
      webAppRef.current?.MainButton?.hideProgress?.();
    }
  }, [
    assigneeId,
    description,
    dueDate,
    initData,
    listId,
    onCreated,
    onLinkedRequired,
    priority,
    submitting,
    title,
    webAppRef,
  ]);

  useEffect(() => {
    submitRef.current = () => {
      void submit();
    };
    return () => {
      submitRef.current = null;
    };
  }, [submit, submitRef]);

  useEffect(() => {
    setHasNativeButton(Boolean(webAppRef.current?.MainButton));
  }, [webAppRef]);

  if (data.boards.length === 0) {
    return (
      <MiniAppShell>
        <div className="flex flex-1 items-center px-4 py-10">
          <div className="w-full rounded-3xl border border-border/60 bg-card p-6 text-center shadow-[0_24px_60px_-40px_rgba(15,23,42,0.4)]">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted">
              <AlertCircle className="size-5 text-muted-foreground" />
            </span>
            <h1 className="mt-4 text-lg font-semibold">No editable boards</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Ask a workspace admin to give you edit access to a board, then
              reopen this app.
            </p>
          </div>
        </div>
      </MiniAppShell>
    );
  }

  return (
    <MiniAppShell>
      <div className="flex flex-1 flex-col">
        <div className="flex-1 px-4 pt-5 pb-6">
          <div className="mb-5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <Sparkles className="size-3.5" />
              Quick capture
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              New card
            </h1>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {board?.workspaceName} · {board?.name}
            </p>
          </div>

          {templates.length > 0 && (
            <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex w-max gap-2">
                {templates.map((template) => {
                  const selected = selectedTemplateId === template.id;
                  return (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => applyTemplate(template)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:outline-none",
                        selected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border/70 bg-card/85 text-foreground hover:bg-muted",
                      )}
                    >
                      <Sparkles className="size-3.5" />
                      {template.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-4 rounded-3xl border border-border/60 bg-card p-4 shadow-[0_24px_70px_-46px_rgba(15,23,42,0.5)]">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Board</Label>
                <Select
                  value={boardId}
                  onValueChange={(value) => {
                    setBoardId(value);
                    const nextBoard = data.boards.find(
                      (entry) => entry.id === value,
                    );
                    setListId(nextBoard?.lists[0]?.id ?? "");
                    setSelectedTemplateId(null);
                    setAssigneeId("none");
                  }}
                >
                  <SelectTrigger aria-label="Board" className="h-10 w-full rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data.boards.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>
                        {entry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>List</Label>
                <Select value={listId} onValueChange={setListId}>
                  <SelectTrigger aria-label="List" className="h-10 w-full rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(board?.lists ?? []).map((list) => (
                      <SelectItem key={list.id} value={list.id}>
                        {list.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mini-card-title">Title</Label>
              <Input
                id="mini-card-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="What needs to be done?"
                maxLength={250}
                autoFocus={!templates.length}
                className="h-12 rounded-xl text-base"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mini-card-description">Description</Label>
              <Textarea
                id="mini-card-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Add context, links, or acceptance notes…"
                rows={4}
                maxLength={5000}
                className="min-h-24 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger aria-label="Priority" className="h-10 w-full rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"] as const).map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {telegramPriorityLabel(value)}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Due date</Label>
                <DateField
                  value={dueDate}
                  onChange={setDueDate}
                  placeholder="No due date"
                  ariaLabel="Due date"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Assignee</Label>
              <Select value={assigneeId} onValueChange={setAssigneeId}>
                <SelectTrigger aria-label="Assignee" className="h-10 w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {(board?.members ?? []).map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && (
              <p className="flex items-start gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                {error}
              </p>
            )}
          </div>
        </div>

        {hasNativeButton === false && (
          <div className="sticky bottom-0 z-10 border-t border-border/50 bg-background/80 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-xl">
            <Button
              size="lg"
              className="h-11 w-full rounded-xl"
              disabled={submitting || !title.trim()}
              onClick={() => void submit()}
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              Create card
            </Button>
          </div>
        )}
      </div>
    </MiniAppShell>
  );
}

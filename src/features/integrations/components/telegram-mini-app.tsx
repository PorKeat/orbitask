"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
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
import { DateField } from "@/features/boards/components/date-field";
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
};

type ViewState =
  | { kind: "loading" }
  | { kind: "no-telegram" }
  | { kind: "error"; message: string }
  | { kind: "link"; message: string }
  | { kind: "form"; data: BootstrapData }
  | { kind: "success"; data: BootstrapData; card: CardResult };

export function TelegramMiniApp() {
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
    if (webApp.colorScheme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.style.colorScheme = "dark";
    } else if (webApp.colorScheme === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.style.colorScheme = "light";
    }
    setInitData(webApp.initData);
    void loadBootstrap(webApp.initData);
  }, [loadBootstrap]);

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
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Opening Orbitask…
        </div>
      </main>
    );
  }

  if (view.kind === "no-telegram") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-5 text-center">
        <h1 className="text-xl font-semibold">Open from Telegram</h1>
        <p className="text-sm text-muted-foreground">
          This page is the Orbitask Telegram Mini App. Open it from the Orbitask
          bot&apos;s “New card” button.
        </p>
      </main>
    );
  }

  if (view.kind === "error") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-5 text-center">
        <AlertCircle className="size-6 text-destructive" />
        <h1 className="text-lg font-semibold">Could not open Orbitask</h1>
        <p className="text-sm text-muted-foreground">{view.message}</p>
        <Button onClick={() => loadBootstrap(initData)}>Try again</Button>
      </main>
    );
  }

  if (view.kind === "link") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
        <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
          <h1 className="text-lg font-semibold">Link your Orbitask account</h1>
          <p className="mt-1 text-sm text-muted-foreground">{view.message}</p>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Open Orbitask in your browser.</li>
            <li>
              Go to <b>Workspace Settings → Telegram</b> and click{" "}
              <b>Link Telegram account</b>.
            </li>
            <li>Paste the code below.</li>
          </ol>
          <div className="mt-4 space-y-2">
            <Label htmlFor="telegram-link-code">Link code</Label>
            <Input
              id="telegram-link-code"
              value={linkCode}
              onChange={(event) => setLinkCode(event.target.value)}
              placeholder="Paste your link code"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            {linkError && (
              <p className="text-xs text-destructive">{linkError}</p>
            )}
            <Button
              className="w-full"
              size="lg"
              disabled={linking || !linkCode.trim()}
              onClick={linkAccount}
            >
              {linking && <Loader2 className="size-4 animate-spin" />}
              Link account
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (view.kind === "success") {
    const openCard = () => {
      const webApp = webAppRef.current;
      if (webApp?.openLink) webApp.openLink(view.card.url);
      else window.open(view.card.url, "_blank", "noopener,noreferrer");
    };
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
        <div className="rounded-2xl border border-border/70 bg-card p-6 text-center shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
            <CheckCircle2 className="size-6" />
          </span>
          <h1 className="mt-4 text-lg font-semibold">Card created</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your card is ready on the board.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button className="w-full gap-1.5" size="lg" onClick={openCard}>
              Open card
              <ExternalLink className="size-4" />
            </Button>
            <Button
              variant="outline"
              className="w-full gap-1.5"
              size="lg"
              onClick={() => setView({ kind: "form", data: view.data })}
            >
              <Plus className="size-4" />
              Create another
            </Button>
          </div>
        </div>
      </main>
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
      onCreated({
        cardId: (payload as CardResult).cardId,
        boardId: (payload as CardResult).boardId,
        url: (payload as CardResult).url,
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

  if (data.boards.length === 0) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-5 text-center">
        <AlertCircle className="size-6 text-muted-foreground" />
        <h1 className="text-lg font-semibold">No editable boards</h1>
        <p className="text-sm text-muted-foreground">
          Ask a workspace admin to give you edit access to a board, then reopen
          this app.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-5 pb-24">
      <header className="mb-4">
        <p className="text-[11px] font-medium text-muted-foreground">
          Orbitask · Telegram
        </p>
        <h1 className="mt-0.5 text-xl font-semibold tracking-tight">
          New card
        </h1>
      </header>

      <div className="space-y-4 rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
        {templates.length > 0 && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Templates
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className={
                    selectedTemplateId === template.id
                      ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                      : "rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  }
                >
                  {template.name}
                </button>
              ))}
            </div>
          </div>
        )}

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
              <SelectTrigger aria-label="Board">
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
              <SelectTrigger aria-label="List">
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
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="mini-card-description">Description</Label>
          <Textarea
            id="mini-card-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Add details…"
            rows={4}
            maxLength={5000}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Priority</Label>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger aria-label="Priority">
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
            <SelectTrigger aria-label="Assignee">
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
          <p className="flex items-start gap-1.5 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            {error}
          </p>
        )}

        <Button
          size="lg"
          className="w-full"
          disabled={submitting || !title.trim()}
          onClick={() => void submit()}
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          Create card
        </Button>
      </div>
    </main>
  );
}

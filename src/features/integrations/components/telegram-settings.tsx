"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  createTelegramConnectToken,
  createTelegramLinkToken,
  createTelegramTemplate,
  deleteTelegramConnection,
  deleteTelegramTemplate,
  getBoardTelegramSettings,
  testTelegramConnection,
  unlinkTelegramAccount,
  updateTelegramConnection,
  updateTelegramTemplate,
  type BoardTelegramSettingsData,
} from "@/features/integrations/actions";
import {
  applyTelegramDescriptionPattern,
  applyTelegramTitlePattern,
  TELEGRAM_EVENT_OPTIONS,
  telegramPriorityLabel,
} from "@/lib/telegram-shared";

type Connection = {
  id: string;
  chatTitle: string | null;
  topicName: string | null;
  chatType: string;
  messageThreadId: number | null;
  events: string[];
  isActive: boolean;
};

type TemplateItem = {
  id: string;
  name: string;
  command: string | null;
  boardId: string;
  listId: string;
  titlePattern: string;
  descriptionPattern: string | null;
  defaultPriority: string;
  boardName: string;
  listName: string;
};

type BoardOption = {
  id: string;
  name: string;
  lists: Array<{ id: string; title: string }>;
};

type LinkInfo = {
  telegramUserId: string;
  username: string | null;
  firstName: string | null;
} | null;

type ConnectInfo = {
  token: string;
  deepLink: string;
  botUsername: string;
};

function connectionLabel(connection: Connection) {
  const chat = connection.chatTitle || "Telegram chat";
  return connection.topicName ? `${chat} · ${connection.topicName}` : chat;
}

function ConnectionRow({
  connection,
  canManage,
  onChanged,
  onRequestDelete,
}: {
  connection: Connection;
  canManage: boolean;
  onChanged: () => void;
  onRequestDelete: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [testing, startTest] = useTransition();

  function setEvents(next: string[]) {
    startTransition(async () => {
      const result = await updateTelegramConnection({
        connectionId: connection.id,
        events: next,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onChanged();
    });
  }

  function toggleEvent(event: string, checked: boolean) {
    const next = checked
      ? Array.from(new Set([...connection.events, event]))
      : connection.events.filter((entry) => entry !== event);
    setEvents(next);
  }

  function toggleActive(checked: boolean) {
    startTransition(async () => {
      const result = await updateTelegramConnection({
        connectionId: connection.id,
        isActive: checked,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onChanged();
    });
  }

  function sendTest() {
    startTest(async () => {
      const result = await testTelegramConnection(connection.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Test message sent.");
    });
  }

  return (
    <div className="rounded-lg border border-border/70 bg-background/60 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium">
              {connectionLabel(connection)}
            </p>
            <Badge variant="secondary" className="text-[10px]">
              {connection.messageThreadId
                ? "Topic"
                : connection.chatType === "channel"
                  ? "Channel"
                  : "Group"}
            </Badge>
            {!connection.isActive && (
              <Badge variant="outline" className="text-[10px]">
                Paused
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {connection.events.length} event
            {connection.events.length === 1 ? "" : "s"} enabled
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Switch
            aria-label={`Alerts active for ${connectionLabel(connection)}`}
            checked={connection.isActive}
            disabled={!canManage || pending}
            onCheckedChange={toggleActive}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Send test message"
            title="Send test message"
            disabled={!canManage || testing}
            onClick={sendTest}
          >
            {testing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Remove Telegram destination"
            title="Remove destination"
            disabled={!canManage || pending}
            onClick={() => onRequestDelete(connection.id)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {TELEGRAM_EVENT_OPTIONS.map((option) => {
          const checked = connection.events.includes(option.value);
          return (
            <label
              key={option.value}
              className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 text-xs transition-colors hover:bg-muted/40"
            >
              <Checkbox
                checked={checked}
                disabled={!canManage || pending}
                onCheckedChange={(value) =>
                  toggleEvent(option.value, Boolean(value))
                }
                aria-label={option.label}
                className="mt-0.5"
              />
              <span>
                <span className="block font-medium">{option.label}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function ConnectDialog({
  open,
  onOpenChange,
  info,
  onRefresh,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  info: ConnectInfo | null;
  onRefresh: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.token);
      setCopied(true);
      toast.success("Code copied.");
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy the code.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Connect Telegram alerts</DialogTitle>
          <DialogDescription>
            Connect a group topic or channel to send board activity there.
          </DialogDescription>
        </DialogHeader>

        {info && (
          <div className="space-y-4">
            <ol className="space-y-3 text-sm">
              <li className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold">
                  1
                </span>
                <span className="min-w-0">
                  Open the Orbitask bot in Telegram.
                  <Button asChild size="sm" variant="outline" className="ml-2 h-7 gap-1.5">
                    <a
                      href={info.deepLink}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open Telegram
                      <ExternalLink className="size-3" />
                    </a>
                  </Button>
                </span>
              </li>
              <li className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold">
                  2
                </span>
                <span>
                  Add <b>@{info.botUsername}</b> to your target group or
                  channel as an admin.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold">
                  3
                </span>
                <span>
                  Send <code className="rounded bg-muted px-1">/connect</code>{" "}
                  inside the topic you want alerts in. For a channel, post{" "}
                  <code className="rounded bg-muted px-1">
                    /connect {info.token}
                  </code>{" "}
                  instead.
                </span>
              </li>
            </ol>

            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2">
              <code className="min-w-0 flex-1 truncate text-xs">
                {info.token}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Copy connection code"
                onClick={copyCode}
              >
                {copied ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              This link expires in 15 minutes. After connecting in Telegram,
              refresh to see the destination here.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            className="gap-1.5"
            onClick={() => {
              onRefresh();
              onOpenChange(false);
            }}
          >
            <RefreshCw className="size-3.5" />
            I&apos;ve connected it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  boards,
  template,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  boards: BoardOption[];
  template: TemplateItem | null;
  onSaved: () => void;
}) {
  const [name, setName] = useState(template?.name ?? "");
  const [command, setCommand] = useState(template?.command ?? "");
  const [boardId, setBoardId] = useState(
    template?.boardId ?? boards[0]?.id ?? "",
  );
  const [listId, setListId] = useState(
    template?.listId ?? boards[0]?.lists[0]?.id ?? "",
  );
  const [titlePattern, setTitlePattern] = useState(
    template?.titlePattern ?? "{title}",
  );
  const [descriptionPattern, setDescriptionPattern] = useState(
    template?.descriptionPattern ?? "",
  );
  const [priority, setPriority] = useState(
    template?.defaultPriority ?? "NONE",
  );
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setName(template?.name ?? "");
    setCommand(template?.command ?? "");
    const initialBoard = template?.boardId ?? boards[0]?.id ?? "";
    const board = boards.find((entry) => entry.id === initialBoard);
    setBoardId(initialBoard);
    setListId(
      template?.listId ?? board?.lists[0]?.id ?? "",
    );
    setTitlePattern(template?.titlePattern ?? "{title}");
    setDescriptionPattern(template?.descriptionPattern ?? "");
    setPriority(template?.defaultPriority ?? "NONE");
  }, [open, template, boards]);

  const selectedBoard = boards.find((board) => board.id === boardId);

  function save() {
    startTransition(async () => {
      const payload = {
        name,
        command,
        boardId,
        listId,
        titlePattern,
        descriptionPattern: descriptionPattern || null,
        defaultPriority: priority as
          | "NONE"
          | "LOW"
          | "MEDIUM"
          | "HIGH"
          | "URGENT",
      };
      const result = template
        ? await updateTelegramTemplate({ templateId: template.id, ...payload })
        : await createTelegramTemplate({ workspaceId, ...payload });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(template ? "Template updated." : "Template created.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{template ? "Edit template" : "New card template"}</DialogTitle>
          <DialogDescription>
            Presets appear as chips in the Telegram Mini App and prefill the
            card form.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="telegram-template-name">Name</Label>
              <Input
                id="telegram-template-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Bug report"
                maxLength={80}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="telegram-template-command">Command (optional)</Label>
              <Input
                id="telegram-template-command"
                value={command}
                onChange={(event) =>
                  setCommand(event.target.value.replace(/^\//, "").toLowerCase())
                }
                placeholder="bug"
                maxLength={32}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Board</Label>
              <Select
                value={boardId}
                onValueChange={(value) => {
                  setBoardId(value);
                  const nextBoard = boards.find((board) => board.id === value);
                  setListId(nextBoard?.lists[0]?.id ?? "");
                }}
              >
                <SelectTrigger aria-label="Template board">
                  <SelectValue placeholder="Select a board" />
                </SelectTrigger>
                <SelectContent>
                  {boards.map((board) => (
                    <SelectItem key={board.id} value={board.id}>
                      {board.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>List</Label>
              <Select value={listId} onValueChange={setListId}>
                <SelectTrigger aria-label="Template list">
                  <SelectValue placeholder="Select a list" />
                </SelectTrigger>
                <SelectContent>
                  {(selectedBoard?.lists ?? []).map((list) => (
                    <SelectItem key={list.id} value={list.id}>
                      {list.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="telegram-template-title">Title pattern</Label>
            <Input
              id="telegram-template-title"
              value={titlePattern}
              onChange={(event) => setTitlePattern(event.target.value)}
              placeholder="[Bug] {title}"
              maxLength={250}
            />
            <p className="text-[11px] text-muted-foreground">
              Must include <code>{"{title}"}</code>. Example:{" "}
              <code>[Bug] {"{title}"}</code>
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="telegram-template-description">
              Description pattern (optional)
            </Label>
            <Textarea
              id="telegram-template-description"
              value={descriptionPattern}
              onChange={(event) => setDescriptionPattern(event.target.value)}
              placeholder={"Reported via Telegram\n\n{description}"}
              rows={3}
              maxLength={4000}
            />
            <p className="text-[11px] text-muted-foreground">
              Use <code>{"{description}"}</code> where the typed description
              should go.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Default priority</Label>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger aria-label="Template priority">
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

          <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs">
            <p className="font-medium">Mini App preview</p>
            <p className="mt-1 font-semibold">
              {applyTelegramTitlePattern(titlePattern, "")}
              <span className="text-muted-foreground">Card title</span>
            </p>
            {descriptionPattern && (
              <p className="mt-1 whitespace-pre-line text-muted-foreground">
                {applyTelegramDescriptionPattern(descriptionPattern, "Details…")}
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={pending || !name.trim() || !boardId || !listId}
            onClick={save}
            className="gap-1.5"
          >
            {pending && <Loader2 className="size-3.5 animate-spin" />}
            {template ? "Save template" : "Create template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function WorkspaceTelegramPanel({
  workspaceId,
  canManage,
  telegramConfigured,
  connections,
  templates,
  boards,
  link,
}: {
  workspaceId: string;
  canManage: boolean;
  telegramConfigured: boolean;
  connections: Connection[];
  templates: TemplateItem[];
  boards: BoardOption[];
  link: LinkInfo;
}) {
  const router = useRouter();
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectInfo, setConnectInfo] = useState<ConnectInfo | null>(null);
  const [connecting, startConnect] = useTransition();
  const [linkInfo, setLinkInfo] = useState<ConnectInfo | null>(null);
  const [linking, startLink] = useTransition();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<TemplateItem | null>(
    null,
  );
  const [deleteTemplateId, setDeleteTemplateId] = useState<string | null>(null);
  const [deleteConnectionId, setDeleteConnectionId] = useState<string | null>(
    null,
  );
  const [deleting, startDelete] = useTransition();

  function refresh() {
    router.refresh();
  }

  function beginConnect() {
    startConnect(async () => {
      const result = await createTelegramConnectToken({ workspaceId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConnectInfo({
        token: result.data.token,
        deepLink: result.data.deepLink,
        botUsername: result.data.botUsername,
      });
      setConnectOpen(true);
      refresh();
    });
  }

  function beginLink() {
    startLink(async () => {
      const result = await createTelegramLinkToken();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setLinkInfo({
        token: result.data.token,
        deepLink: result.data.deepLink,
        botUsername: result.data.botUsername,
      });
    });
  }

  function unlink() {
    startLink(async () => {
      const result = await unlinkTelegramAccount();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setLinkInfo(null);
      toast.success("Telegram account unlinked.");
      refresh();
    });
  }

  function confirmDeleteConnection() {
    if (!deleteConnectionId) return;
    const id = deleteConnectionId;
    startDelete(async () => {
      const result = await deleteTelegramConnection(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDeleteConnectionId(null);
      toast.success("Telegram destination removed.");
      refresh();
    });
  }

  function confirmDeleteTemplate() {
    if (!deleteTemplateId) return;
    const id = deleteTemplateId;
    startDelete(async () => {
      const result = await deleteTelegramTemplate(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDeleteTemplateId(null);
      toast.success("Template deleted.");
      refresh();
    });
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border/70 bg-card/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Telegram</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Publish board activity to a Telegram channel or forum topic, and
              let teammates create cards from the Telegram Mini App.
            </p>
          </div>
          {telegramConfigured ? (
            <Badge variant="secondary">Bot ready</Badge>
          ) : (
            <Badge variant="outline">Not configured</Badge>
          )}
        </div>

        {!telegramConfigured && (
          <div className="mt-4 rounded-lg border border-border/70 bg-muted/40 p-3 text-sm">
            Telegram is not configured on this server yet. Add{" "}
            <code className="rounded bg-muted px-1">TELEGRAM_BOT_TOKEN</code> and{" "}
            <code className="rounded bg-muted px-1">
              TELEGRAM_WEBHOOK_SECRET
            </code>{" "}
            to the deployment secrets, then reload this page.
          </div>
        )}

        <div className="mt-5 space-y-2">
          <h3 className="text-sm font-medium">Your Telegram account</h3>
          {link ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
              <p className="text-sm">
                Linked as{" "}
                <span className="font-medium">
                  {link.username ? `@${link.username}` : link.firstName ?? "Telegram user"}
                </span>
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={linking}
                onClick={unlink}
              >
                Unlink
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
              <p className="text-sm text-muted-foreground">
                Link your account to create cards from the Telegram Mini App.
              </p>
              {linkInfo ? (
                <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild size="sm" className="gap-1.5">
                      <a
                        href={linkInfo.deepLink}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open Telegram
                        <ExternalLink className="size-3" />
                      </a>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={refresh}
                      className="gap-1.5"
                    >
                      <RefreshCw className="size-3" />
                      Refresh status
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Or paste this code into the Mini App link screen:{" "}
                    <code className="rounded bg-muted px-1">
                      {linkInfo.token}
                    </code>
                  </p>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  disabled={!telegramConfigured || linking}
                  onClick={beginLink}
                >
                  {linking && <Loader2 className="size-3.5 animate-spin" />}
                  Link Telegram account
                </Button>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border/70 bg-card/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Workspace alerts</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Default destination for every board. A board can override this
              from its board menu.
            </p>
          </div>
          {canManage && (
            <Button
              size="sm"
              className="gap-1.5"
              disabled={!telegramConfigured || connecting}
              onClick={beginConnect}
            >
              {connecting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
              Connect destination
            </Button>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {connections.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/70 px-4 py-6 text-center">
              <p className="text-sm font-medium">No workspace destination</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Connect a group topic or channel to receive board alerts.
              </p>
            </div>
          ) : (
            connections.map((connection) => (
              <ConnectionRow
                key={connection.id}
                connection={connection}
                canManage={canManage}
                onChanged={refresh}
                onRequestDelete={setDeleteConnectionId}
              />
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border/70 bg-card/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Card templates</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Presets shown as chips in the Telegram Mini App. They prefill the
              board, list, title, description, and priority.
            </p>
          </div>
          {canManage && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={boards.length === 0}
              onClick={() => {
                setEditingTemplate(null);
                setTemplateOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              New template
            </Button>
          )}
        </div>

        <div className="mt-4 space-y-2">
          {templates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/70 px-4 py-6 text-center">
              <p className="text-sm font-medium">No templates yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add a template like “Bug report” to give teammates a one-tap
                starting point in the Mini App.
              </p>
            </div>
          ) : (
            templates.map((template) => (
              <div
                key={template.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/60 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{template.name}</p>
                    {template.command && (
                      <Badge variant="secondary" className="text-[10px]">
                        /{template.command}
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px]">
                      {telegramPriorityLabel(template.defaultPriority)}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {template.boardName} · {template.listName} ·{" "}
                    {template.titlePattern}
                  </p>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingTemplate(template);
                        setTemplateOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${template.name}`}
                      onClick={() => setDeleteTemplateId(template.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <ConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        info={connectInfo}
        onRefresh={refresh}
      />

      <TemplateDialog
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        workspaceId={workspaceId}
        boards={boards}
        template={editingTemplate}
        onSaved={refresh}
      />

      <AlertDialog
        open={Boolean(deleteConnectionId)}
        onOpenChange={(open) => {
          if (!open) setDeleteConnectionId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Telegram destination?</AlertDialogTitle>
            <AlertDialogDescription>
              Alerts will stop being sent to this chat. You can connect it
              again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteConnection}
              disabled={deleting}
            >
              Remove destination
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTemplateId)}
        onOpenChange={(open) => {
          if (!open) setDeleteTemplateId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              It will disappear from the Telegram Mini App. Existing cards are
              not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteTemplate}
              disabled={deleting}
            >
              Delete template
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function BoardTelegramDialog({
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
  const router = useRouter();
  const [data, setData] = useState<BoardTelegramSettingsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectInfo, setConnectInfo] = useState<ConnectInfo | null>(null);
  const [connecting, startConnect] = useTransition();
  const [deleteConnectionId, setDeleteConnectionId] = useState<string | null>(
    null,
  );
  const [deleting, startDelete] = useTransition();

  function load() {
    setLoading(true);
    getBoardTelegramSettings(boardId)
      .then((result) => {
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setData(result.data);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (!open) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, boardId]);

  function beginConnect() {
    if (!data) return;
    startConnect(async () => {
      const result = await createTelegramConnectToken({
        workspaceId: data.workspaceId,
        boardId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConnectInfo({
        token: result.data.token,
        deepLink: result.data.deepLink,
        botUsername: result.data.botUsername,
      });
      setConnectOpen(true);
    });
  }

  function confirmDeleteConnection() {
    if (!deleteConnectionId) return;
    const id = deleteConnectionId;
    startDelete(async () => {
      const result = await deleteTelegramConnection(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDeleteConnectionId(null);
      toast.success("Board Telegram destination removed.");
      load();
      router.refresh();
    });
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (connectOpen) return;
          onOpenChange(next);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Telegram alerts</DialogTitle>
            <DialogDescription>
              Choose where activity from <b>{boardName}</b> is posted. A board
              destination overrides the workspace default.
            </DialogDescription>
          </DialogHeader>

          {loading && !data ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : data ? (
            <div className="space-y-4">
              {!data.telegramConfigured && (
                <div className="rounded-lg border border-border/70 bg-muted/40 p-3 text-sm">
                  Telegram is not configured on this server yet.
                </div>
              )}

              {data.connections.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/70 px-4 py-5 text-center">
                  <p className="text-sm font-medium">
                    No board destination
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {data.workspaceDefaultConnections > 0
                      ? `Using the workspace destination (${data.workspaceDefaultConnections} connected).`
                      : "No workspace destination is connected either, so this board will not post to Telegram."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.connections.map((connection) => (
                    <ConnectionRow
                      key={connection.id}
                      connection={connection}
                      canManage={data.canManage}
                      onChanged={() => {
                        load();
                        router.refresh();
                      }}
                      onRequestDelete={setDeleteConnectionId}
                    />
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {data.connections.length > 0
                    ? "Board alerts use these destinations instead of the workspace default."
                    : data.workspaceDefaultConnections === 0
                      ? "Connect a destination here or from workspace settings."
                      : "Connect a board destination to override the workspace default."}
                </p>
                {data.canManage && (
                  <Button
                    size="sm"
                    className="gap-1.5"
                    disabled={!data.telegramConfigured || connecting}
                    onClick={beginConnect}
                  >
                    {connecting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    Connect board destination
                  </Button>
                )}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        info={connectInfo}
        onRefresh={() => {
          load();
          router.refresh();
        }}
      />

      <AlertDialog
        open={Boolean(deleteConnectionId)}
        onOpenChange={(open) => {
          if (!open) setDeleteConnectionId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove board destination?</AlertDialogTitle>
            <AlertDialogDescription>
              This board will fall back to the workspace destination (if one is
              connected).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteConnection}
              disabled={deleting}
            >
              Remove destination
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ExternalLink,
  Loader2,
  MessageSquare,
  MoreHorizontal,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  clearTelegramBoardDestination,
  createTelegramAddLinks,
  createTelegramLinkToken,
  createTelegramTemplate,
  deleteTelegramConnection,
  deleteTelegramTemplate,
  getBoardTelegramSettings,
  getTelegramTopicPicker,
  saveTelegramBoardTopic,
  setTelegramBoardEnabled,
  setTelegramDestinationTopic,
  testTelegramConnection,
  unlinkTelegramAccount,
  updateTelegramConnection,
  updateTelegramTemplate,
  type BoardTelegramSettingsData,
  type TelegramTopicPickerData,
  type TelegramTopicSelection,
} from "@/features/integrations/actions";
import {
  applyTelegramDescriptionPattern,
  applyTelegramTitlePattern,
  TELEGRAM_EVENT_OPTIONS,
  telegramPriorityLabel,
  telegramTopicLabel,
} from "@/lib/telegram-shared";

type Connection = {
  id: string;
  boardId?: string | null;
  chatId: string;
  chatTitle: string | null;
  topicName: string | null;
  chatType: string;
  isForum: boolean | null;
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
  groupUrl: string;
  channelUrl: string;
  botUsername: string;
};

type LinkTokenInfo = {
  token: string;
  deepLink: string;
  botUsername: string;
};

type ChatOption = {
  chatId: string;
  chatTitle: string | null;
  chatType: string;
};

type TopicTarget = {
  workspaceId: string;
  boardId?: string | null;
  contextLabel?: string;
  connection?: Connection;
  chatOptions?: ChatOption[];
};

async function attempt<T>(
  run: () => Promise<T>,
  options?: { silent?: boolean },
): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    if (!options?.silent) {
      const message = error instanceof Error ? error.message : "";
      toast.error(
        /unexpected response|failed to fetch|network|load failed|502|503/i.test(
          message,
        )
          ? "The server was briefly unavailable. Please try again."
          : "Something went wrong. Please try again.",
      );
    }
    return null;
  }
}

function chatKindLabel(chatType: string) {
  if (chatType === "channel") return "Channel";
  if (chatType === "supergroup" || chatType === "group") return "Group";
  return "Chat";
}

function connectionTitle(connection: {
  chatTitle: string | null;
}) {
  return connection.chatTitle || "Telegram chat";
}

function connectionTopicLabel(connection: {
  chatType: string;
  topicName: string | null;
  messageThreadId: number | null;
}) {
  if (connection.chatType === "channel") return null;
  return telegramTopicLabel(connection.topicName, connection.messageThreadId);
}

function connectionLabel(connection: {
  chatTitle: string | null;
  chatType: string;
  topicName: string | null;
  messageThreadId: number | null;
}) {
  const title = connectionTitle(connection);
  const topic = connectionTopicLabel(connection);
  return topic ? `${title} · ${topic}` : title;
}

function connectionSubtitle(connection: {
  chatType: string;
  topicName: string | null;
  messageThreadId: number | null;
  events: string[];
}) {
  const parts = [chatKindLabel(connection.chatType)];
  const topic = connectionTopicLabel(connection);
  if (topic) parts.push(topic);
  parts.push(
    `${connection.events.length} alert${connection.events.length === 1 ? "" : "s"}`,
  );
  return parts.join(" · ");
}

function uniqueSupergroupChats(
  connections: Array<{
    chatId: string;
    chatTitle: string | null;
    chatType: string;
  }>,
): ChatOption[] {
  const seen = new Map<string, ChatOption>();
  for (const connection of connections) {
    if (connection.chatType !== "supergroup") continue;
    if (!seen.has(connection.chatId)) {
      seen.set(connection.chatId, {
        chatId: connection.chatId,
        chatTitle: connection.chatTitle,
        chatType: connection.chatType,
      });
    }
  }
  return Array.from(seen.values());
}

function DestinationRow({
  connection,
  canManage,
  onChanged,
  onChangeTopic,
  onEditEvents,
  onRequestDelete,
}: {
  connection: Connection;
  canManage: boolean;
  onChanged: () => void;
  onChangeTopic: () => void;
  onEditEvents: () => void;
  onRequestDelete: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [testing, startTest] = useTransition();

  function toggleActive(checked: boolean) {
    startTransition(async () => {
      const result = await attempt(() =>
        updateTelegramConnection({
          connectionId: connection.id,
          isActive: checked,
        }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onChanged();
    });
  }

  function sendTest() {
    startTest(async () => {
      const result = await attempt(() => testTelegramConnection(connection.id));
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Test message sent.");
    });
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/60 px-3 py-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium">
            {connectionTitle(connection)}
          </p>
          {!connection.isActive && (
            <Badge variant="outline" className="text-[10px]">
              Paused
            </Badge>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {connectionSubtitle(connection)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Switch
          aria-label={`Alerts active for ${connectionLabel(connection)}`}
          checked={connection.isActive}
          disabled={!canManage || pending}
          onCheckedChange={toggleActive}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`More options for ${connectionTitle(connection)}`}
              title="More options"
              disabled={!canManage || pending}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {connection.chatType === "supergroup" && (
              <DropdownMenuItem
                disabled={pending}
                onSelect={onChangeTopic}
              >
                <MessageSquare className="size-4" />
                Change topic
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled={pending} onSelect={onEditEvents}>
              <Bell className="size-4" />
              Alert types
            </DropdownMenuItem>
            <DropdownMenuItem disabled={testing} onSelect={sendTest}>
              {testing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              {testing ? "Sending…" : "Send test"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={pending}
              onSelect={onRequestDelete}
            >
              <Trash2 className="size-4" />
              Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function AlertTypesDialog({
  connection,
  open,
  onOpenChange,
  onChanged,
}: {
  connection: Connection | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [events, setEvents] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const eventKey = connection?.events.join(",") ?? "";

  useEffect(() => {
    if (connection) setEvents(connection.events);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection?.id, eventKey]);

  function toggleEvent(event: string, checked: boolean) {
    if (!connection) return;
    const previous = events;
    const next = checked
      ? Array.from(new Set([...events, event]))
      : events.filter((entry) => entry !== event);
    setEvents(next);
    startTransition(async () => {
      const result = await attempt(() =>
        updateTelegramConnection({
          connectionId: connection.id,
          events: next,
        }),
      );
      if (!result) {
        setEvents(previous);
        return;
      }
      if (!result.ok) {
        setEvents(previous);
        toast.error(result.error);
        return;
      }
      onChanged();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Alert types</DialogTitle>
          <DialogDescription>
            Choose which activity is sent to{" "}
            {connection ? connectionLabel(connection) : "Telegram"}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          {TELEGRAM_EVENT_OPTIONS.map((option) => {
            const checked = events.includes(option.value);
            return (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/40"
              >
                <Checkbox
                  checked={checked}
                  disabled={pending}
                  onCheckedChange={(value) =>
                    toggleEvent(option.value, Boolean(value))
                  }
                  aria-label={option.label}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-medium">{option.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConnectDialog({
  open,
  onOpenChange,
  info,
  connections,
  baselineIds,
  onRefresh,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  info: ConnectInfo | null;
  connections: Connection[];
  baselineIds: string[];
  onRefresh: () => void;
  onConnected: (connection: Connection) => void;
}) {
  const seenFreshRef = useRef<string | null>(null);
  const refreshRef = useRef(onRefresh);
  const connectedRef = useRef(onConnected);

  useEffect(() => {
    refreshRef.current = onRefresh;
    connectedRef.current = onConnected;
  }, [onRefresh, onConnected]);

  useEffect(() => {
    if (!open) seenFreshRef.current = null;
  }, [open]);

  useEffect(() => {
    if (!open || !info) return;
    const fresh = connections.find(
      (connection) => !baselineIds.includes(connection.id),
    );
    if (fresh && seenFreshRef.current !== fresh.id) {
      seenFreshRef.current = fresh.id;
      connectedRef.current(fresh);
    }
  }, [open, info, connections, baselineIds]);

  useEffect(() => {
    if (!open || !info) return;
    const timer = window.setInterval(() => refreshRef.current(), 2000);
    return () => window.clearInterval(timer);
  }, [open, info]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Connect Telegram</DialogTitle>
          <DialogDescription>
            Add the Orbitask bot as an admin to a group or channel. This dialog
            finishes automatically.
          </DialogDescription>
        </DialogHeader>

        {info && (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Button asChild size="lg" className="gap-1.5">
                <a href={info.groupUrl} target="_blank" rel="noreferrer">
                  Add to group
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="gap-1.5">
                <a href={info.channelUrl} target="_blank" rel="noreferrer">
                  Add to channel
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 shrink-0 animate-spin" />
              Waiting for you to add the bot in Telegram…
            </div>

            <p className="text-xs text-muted-foreground">
              Pick a group where you can add admins. In forum groups, you can
              choose the topic or paste a topic link next.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TopicPickerDialog({
  open,
  onOpenChange,
  target,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: TopicTarget | null;
  onSaved: () => void;
}) {
  const [selectedChatId, setSelectedChatId] = useState("");
  const [info, setInfo] = useState<TelegramTopicPickerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [selection, setSelection] = useState("general");
  const [newName, setNewName] = useState("");
  const [link, setLink] = useState("");
  const [pending, startTransition] = useTransition();

  const chatOptions = target?.chatOptions ?? [];
  const chatKey = chatOptions.map((chat) => chat.chatId).join(",");
  const connection = target?.connection;
  const resolvedChatId = connection?.chatId ?? selectedChatId;

  useEffect(() => {
    if (!open) return;
    setSelectedChatId(connection?.chatId ?? chatOptions[0]?.chatId ?? "");
    setNewName("");
    setLink("");
    setInfo(null);
    setReloadTick(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, connection?.id, chatKey]);

  useEffect(() => {
    if (!open || !target) return;
    if (!connection && !resolvedChatId) return;
    let cancelled = false;
    setLoading(true);
    attempt(() =>
      getTelegramTopicPicker({
        workspaceId: target.workspaceId,
        boardId: target.boardId ?? undefined,
        connectionId: connection?.id ?? undefined,
        chatId: connection ? undefined : resolvedChatId,
      }),
    )
      .then((result) => {
        if (cancelled || !result) return;
        if (!result.ok) {
          toast.error(result.error);
          setInfo(null);
          return;
        }
        setInfo(result.data);
        const current = result.data.current;
        if (current?.messageThreadId) {
          setSelection(`topic:${current.messageThreadId}`);
        } else if (
          result.data.isForum &&
          result.data.topics.length === 0
        ) {
          setSelection("__link");
        } else {
          setSelection("general");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    target?.workspaceId,
    target?.boardId,
    connection?.id,
    resolvedChatId,
    reloadTick,
  ]);

  function buildSelection(forceGeneral: boolean): TelegramTopicSelection | null {
    if (forceGeneral || selection === "general") {
      return { mode: "general" };
    }
    if (selection.startsWith("topic:")) {
      const threadId = Number(selection.slice("topic:".length));
      if (!Number.isInteger(threadId) || threadId <= 0) {
        toast.error("Choose a topic.");
        return null;
      }
      return { mode: "existing", threadId };
    }
    if (selection === "__new") {
      const name = newName.trim();
      if (!name) {
        toast.error("Enter a topic name.");
        return null;
      }
      return { mode: "new", name };
    }
    if (selection === "__link") {
      const value = link.trim();
      if (!value) {
        toast.error("Paste a Telegram topic link or topic ID.");
        return null;
      }
      return { mode: "link", link: value };
    }
    return null;
  }

  function save(forceGeneral = false) {
    if (!target || !info) return;
    const payload = buildSelection(forceGeneral);
    if (!payload) return;
    startTransition(async () => {
      const run = connection
        ? () =>
            setTelegramDestinationTopic({
              connectionId: connection.id,
              selection: payload,
            })
        : target.boardId
          ? () =>
              saveTelegramBoardTopic({
                workspaceId: target.workspaceId,
                boardId: target.boardId!,
                chatId: info.chatId,
                selection: payload,
              })
          : null;
      if (!run) return;
      const result = await attempt(run);
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Telegram topic updated.");
      onOpenChange(false);
      onSaved();
    });
  }

  const isChannel = info?.chatType === "channel";
  const canUseGeneral = Boolean(info && !isChannel);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Choose Telegram topic</DialogTitle>
          <DialogDescription>
            {target?.contextLabel
              ? `Where alerts for ${target.contextLabel} should be posted.`
              : "Where alerts for this Telegram destination should be posted."}
          </DialogDescription>
        </DialogHeader>

        {loading && !info ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : info ? (
          <div className="space-y-4">
            {chatOptions.length > 1 && !connection && (
              <div className="space-y-1.5">
                <Label>Group</Label>
                <Select
                  value={selectedChatId}
                  onValueChange={setSelectedChatId}
                  disabled={pending || loading}
                >
                  <SelectTrigger aria-label="Telegram group">
                    <SelectValue placeholder="Select a group" />
                  </SelectTrigger>
                  <SelectContent>
                    {chatOptions.map((chat) => (
                      <SelectItem key={chat.chatId} value={chat.chatId}>
                        {chat.chatTitle || "Telegram group"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
              <p className="truncate text-sm font-medium">
                {info.chatTitle || "Telegram chat"}
              </p>
              <p className="text-xs text-muted-foreground">
                {chatKindLabel(info.chatType)}
              </p>
            </div>

            {info.isForum ? (
              <>
                {!info.canManageTopics && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                    <p className="font-medium">
                      @{info.botUsername ?? "orbitask_app_bot"} needs admin
                      access to create topics
                    </p>
                    <p className="mt-1 opacity-90">
                      In Telegram, open this group → Administrators → Add
                      Admin, select @{info.botUsername ?? "orbitask_app_bot"}{" "}
                      and turn on <span className="font-medium">Manage Topics</span>.
                      You can still paste an existing topic link below without
                      creating a new topic.
                    </p>
                    <div className="mt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5"
                        disabled={pending || loading}
                        onClick={() => setReloadTick((value) => value + 1)}
                      >
                        <RefreshCw className="size-3.5" />
                        Check again
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Topic</Label>
                  <Select
                    value={selection}
                    onValueChange={setSelection}
                    disabled={pending || loading}
                  >
                    <SelectTrigger aria-label="Telegram topic">
                      <SelectValue placeholder="Select a topic" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general">General topic</SelectItem>
                      {info.topics.map((topic) => (
                        <SelectItem
                          key={topic.threadId}
                          value={`topic:${topic.threadId}`}
                        >
                          {telegramTopicLabel(topic.name, topic.threadId)}
                        </SelectItem>
                      ))}
                      <SelectItem value="__link">
                        Paste a topic link…
                      </SelectItem>
                      {info.canManageTopics && (
                        <SelectItem value="__new">
                          Create a new topic…
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {selection === "__new" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="telegram-new-topic">Topic name</Label>
                    <Input
                      id="telegram-new-topic"
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                      placeholder="Orbitask"
                      maxLength={128}
                      disabled={pending}
                    />
                    <p className="text-xs text-muted-foreground">
                      A new topic will be created in this group.
                    </p>
                  </div>
                )}

                {selection === "__link" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="telegram-topic-link">
                      Topic link or ID
                    </Label>
                    <Input
                      id="telegram-topic-link"
                      value={link}
                      onChange={(event) => setLink(event.target.value)}
                      placeholder="https://t.me/c/…"
                      disabled={pending}
                    />
                    <p className="text-xs text-muted-foreground">
                      In Telegram, open the topic you want, tap its name (or a
                      message) → Copy Link, then paste it here. Orbitask reads
                      the thread ID automatically. Topics the bot has seen
                      also appear in the list above.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground">
                {isChannel
                  ? "Channels post to a single feed and don't use topics."
                  : "Topics are off for this group. In Telegram, open the group settings and turn on Topics, then check again."}
                {!isChannel && (
                  <div className="mt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={loading}
                      onClick={() => setReloadTick((value) => value + 1)}
                    >
                      <RefreshCw className="size-3.5" />
                      Check again
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          {info?.isForum ? (
            <Button
              onClick={() => save(false)}
              disabled={pending || loading}
              className="gap-1.5"
            >
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              Save topic
            </Button>
          ) : canUseGeneral ? (
            <Button
              onClick={() => save(true)}
              disabled={pending || loading}
              className="gap-1.5"
            >
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              Use general topic
            </Button>
          ) : null}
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
    setListId(template?.listId ?? board?.lists[0]?.id ?? "");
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
        ? await attempt(() =>
            updateTelegramTemplate({ templateId: template.id, ...payload }),
          )
        : await attempt(() =>
            createTelegramTemplate({ workspaceId, ...payload }),
          );
      if (!result) return;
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
          <DialogTitle>
            {template ? "Edit template" : "New card template"}
          </DialogTitle>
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
              <Label htmlFor="telegram-template-command">
                Command (optional)
              </Label>
              <Input
                id="telegram-template-command"
                value={command}
                onChange={(event) =>
                  setCommand(
                    event.target.value.replace(/^\//, "").toLowerCase(),
                  )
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
                {applyTelegramDescriptionPattern(
                  descriptionPattern,
                  "Details…",
                )}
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

function BoardRow({
  board,
  workspaceId,
  enabled,
  boardConnection,
  workspaceGroups,
  canManage,
  onChanged,
  onConfigureTopic,
}: {
  board: BoardOption;
  workspaceId: string;
  enabled: boolean;
  boardConnection?: Connection;
  workspaceGroups: ChatOption[];
  canManage: boolean;
  onChanged: () => void;
  onConfigureTopic: (target: TopicTarget) => void;
}) {
  const [pending, startTransition] = useTransition();

  function toggleEnabled(value: boolean) {
    startTransition(async () => {
      const result = await attempt(() =>
        setTelegramBoardEnabled({
          workspaceId,
          boardId: board.id,
          enabled: value,
        }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onChanged();
    });
  }

  function useWorkspaceDestination() {
    startTransition(async () => {
      const result = await attempt(() =>
        clearTelegramBoardDestination({
          workspaceId,
          boardId: board.id,
        }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board uses the workspace destination.");
      onChanged();
    });
  }

  const canChangeTopic =
    enabled &&
    ((boardConnection &&
      boardConnection.chatType === "supergroup") ||
      (!boardConnection && workspaceGroups.length > 0));

  const hasMenu = Boolean(boardConnection) || canChangeTopic;

  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{board.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {!enabled
            ? "Muted"
            : boardConnection
              ? `Custom: ${connectionLabel(boardConnection)}`
              : "Workspace destination"}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Switch
          aria-label={`Telegram alerts for ${board.name}`}
          checked={enabled}
          disabled={!canManage || pending}
          onCheckedChange={toggleEnabled}
        />
        {canManage && hasMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Telegram options for ${board.name}`}
                title="Telegram options"
                disabled={pending}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {canChangeTopic && boardConnection && (
                <DropdownMenuItem
                  onSelect={() =>
                    onConfigureTopic({
                      workspaceId,
                      boardId: board.id,
                      contextLabel: board.name,
                      connection: boardConnection,
                    })
                  }
                >
                  <MessageSquare className="size-4" />
                  Change topic
                </DropdownMenuItem>
              )}
              {canChangeTopic && !boardConnection && (
                <DropdownMenuItem
                  onSelect={() =>
                    onConfigureTopic({
                      workspaceId,
                      boardId: board.id,
                      contextLabel: board.name,
                      chatOptions: workspaceGroups,
                    })
                  }
                >
                  <MessageSquare className="size-4" />
                  Choose topic
                </DropdownMenuItem>
              )}
              {boardConnection && (
                <>
                  {canChangeTopic && <DropdownMenuSeparator />}
                  <DropdownMenuItem onSelect={useWorkspaceDestination}>
                    Use workspace destination
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  );
}

export function WorkspaceTelegramPanel({
  workspaceId,
  canManage,
  telegramConfigured,
  connections,
  boardConnections,
  boardRoutes,
  templates,
  boards,
  link,
}: {
  workspaceId: string;
  canManage: boolean;
  telegramConfigured: boolean;
  connections: Connection[];
  boardConnections: Connection[];
  boardRoutes: Array<{ boardId: string; enabled: boolean }>;
  templates: TemplateItem[];
  boards: BoardOption[];
  link: LinkInfo;
}) {
  const router = useRouter();
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectInfo, setConnectInfo] = useState<ConnectInfo | null>(null);
  const [connectBaselineIds, setConnectBaselineIds] = useState<string[]>([]);
  const [connecting, startConnect] = useTransition();
  const [linkInfo, setLinkInfo] = useState<LinkTokenInfo | null>(null);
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
  const [alertConnectionId, setAlertConnectionId] = useState<string | null>(
    null,
  );
  const [topicTarget, setTopicTarget] = useState<TopicTarget | null>(null);

  const workspaceGroups = uniqueSupergroupChats(connections);
  const alertConnection =
    connections.find((connection) => connection.id === alertConnectionId) ??
    null;
  const deletingConnection =
    connections.find((connection) => connection.id === deleteConnectionId) ??
    null;

  function refresh() {
    router.refresh();
  }

  function beginConnect() {
    setConnectBaselineIds(connections.map((connection) => connection.id));
    startConnect(async () => {
      const result = await attempt(() =>
        createTelegramAddLinks({ workspaceId }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConnectInfo({
        groupUrl: result.data.groupUrl,
        channelUrl: result.data.channelUrl,
        botUsername: result.data.botUsername,
      });
      setConnectOpen(true);
    });
  }

  function handleConnected(connection: Connection) {
    setConnectOpen(false);
    toast.success("Telegram connected.");
    refresh();
    if (connection.chatType === "supergroup" && connection.isForum) {
      setTopicTarget({
        workspaceId,
        contextLabel: "this workspace",
        connection,
      });
    }
  }

  function beginLink() {
    startLink(async () => {
      const result = await attempt(() => createTelegramLinkToken());
      if (!result) return;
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
      const result = await attempt(() => unlinkTelegramAccount());
      if (!result) return;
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
      const result = await attempt(() => deleteTelegramConnection(id));
      if (!result) return;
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
      const result = await attempt(() => deleteTelegramTemplate(id));
      if (!result) return;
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
      <section
        id="telegram"
        className="scroll-mt-24 rounded-xl border border-border/70 bg-card/80 p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Telegram</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Publish board activity to Telegram and create cards from the
              Telegram Mini App.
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
            <code className="rounded bg-muted px-1">TELEGRAM_BOT_TOKEN</code>{" "}
            to the deployment secrets, then reload this page.
          </div>
        )}

        <div className="mt-4 border-t border-border/60 pt-4">
          {link ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Linked as{" "}
                <span className="font-medium text-foreground">
                  {link.username
                    ? `@${link.username}`
                    : link.firstName ?? "Telegram user"}
                </span>
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                disabled={linking}
                onClick={unlink}
              >
                Unlink
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium">Link your Telegram account</p>
                <p className="text-xs text-muted-foreground">
                  Needed to add destinations and create cards from the Mini App.
                </p>
                {linkInfo && (
                  <div className="mt-2 space-y-1.5">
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
                        Refresh
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Or paste this code into the Mini App link screen:{" "}
                      <code className="rounded bg-muted px-1">
                        {linkInfo.token}
                      </code>
                    </p>
                  </div>
                )}
              </div>
              {!linkInfo && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!telegramConfigured || linking}
                  onClick={beginLink}
                >
                  {linking && <Loader2 className="size-3.5 animate-spin" />}
                  Link account
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 border-t border-border/60 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Destinations</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Workspace alerts use these destinations by default.
              </p>
            </div>
            {canManage && (
              <Button
                size="sm"
                className="gap-1.5"
                disabled={!telegramConfigured || connecting || !link}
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

          <div className="mt-3 space-y-2">
            {connections.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-center">
                <p className="text-sm font-medium">No destination yet</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Add a Telegram group or channel to start receiving board
                  alerts.
                </p>
              </div>
            ) : (
              connections.map((connection) => (
                <DestinationRow
                  key={connection.id}
                  connection={connection}
                  canManage={canManage}
                  onChanged={refresh}
                  onChangeTopic={() =>
                    setTopicTarget({
                      workspaceId,
                      contextLabel: "this workspace",
                      connection,
                    })
                  }
                  onEditEvents={() => setAlertConnectionId(connection.id)}
                  onRequestDelete={() => setDeleteConnectionId(connection.id)}
                />
              ))
            )}
          </div>
        </div>

        {connections.length > 0 && (
          <div className="mt-5 border-t border-border/60 pt-5">
            <h3 className="text-sm font-semibold">Boards</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Use the workspace destination for every board, or give a board its
              own topic.
            </p>
            <div className="mt-3 divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 bg-background/50">
              {boards.map((board) => {
                const route = boardRoutes.find(
                  (entry) => entry.boardId === board.id,
                );
                const boardConnection = boardConnections.find(
                  (connection) => connection.boardId === board.id,
                );
                return (
                  <BoardRow
                    key={board.id}
                    board={board}
                    workspaceId={workspaceId}
                    enabled={route?.enabled ?? true}
                    boardConnection={boardConnection}
                    workspaceGroups={workspaceGroups}
                    canManage={canManage}
                    onChanged={refresh}
                    onConfigureTopic={setTopicTarget}
                  />
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5 border-t border-border/60 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Card templates</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Quick presets for creating cards in the Telegram Mini App.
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

          <div className="mt-3">
            {templates.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No templates yet. Add one like “Bug report” to prefill cards in
                the Mini App.
              </p>
            ) : (
              <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 bg-background/50">
                {templates.map((template) => (
                  <div
                    key={template.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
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
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <ConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        info={connectInfo}
        connections={connections}
        baselineIds={connectBaselineIds}
        onRefresh={refresh}
        onConnected={handleConnected}
      />

      <TopicPickerDialog
        open={Boolean(topicTarget)}
        onOpenChange={(open) => {
          if (!open) setTopicTarget(null);
        }}
        target={topicTarget}
        onSaved={refresh}
      />

      <AlertTypesDialog
        open={Boolean(alertConnection)}
        onOpenChange={(open) => {
          if (!open) setAlertConnectionId(null);
        }}
        connection={alertConnection}
        onChanged={refresh}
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
              {deletingConnection
                ? `Alerts will stop being sent to ${connectionLabel(deletingConnection)}.`
                : "Alerts will stop being sent to this chat."}{" "}
              You can connect it again later.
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
  const [connectBaselineIds, setConnectBaselineIds] = useState<string[]>([]);
  const [connecting, startConnect] = useTransition();
  const [deleteConnectionId, setDeleteConnectionId] = useState<string | null>(
    null,
  );
  const [deleting, startDelete] = useTransition();
  const [alertConnectionId, setAlertConnectionId] = useState<string | null>(
    null,
  );
  const [topicTarget, setTopicTarget] = useState<TopicTarget | null>(null);

  function load() {
    setLoading(true);
    attempt(() => getBoardTelegramSettings(boardId), { silent: true })
      .then((result) => {
        if (!result) return;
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

  const connections = (data?.connections ?? []) as Connection[];
  const workspaceGroups = uniqueSupergroupChats(data?.workspaceConnections ?? []);
  const alertConnection =
    connections.find((connection) => connection.id === alertConnectionId) ??
    null;
  const deletingConnection =
    connections.find((connection) => connection.id === deleteConnectionId) ??
    null;

  function beginConnect() {
    if (!data) return;
    setConnectBaselineIds(data.connections.map((connection) => connection.id));
    startConnect(async () => {
      const result = await attempt(() =>
        createTelegramAddLinks({
          workspaceId: data.workspaceId,
          boardId,
        }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConnectInfo({
        groupUrl: result.data.groupUrl,
        channelUrl: result.data.channelUrl,
        botUsername: result.data.botUsername,
      });
      setConnectOpen(true);
    });
  }

  function handleConnected(connection: Connection) {
    setConnectOpen(false);
    toast.success("Telegram connected.");
    load();
    router.refresh();
    if (connection.chatType === "supergroup" && connection.isForum) {
      setTopicTarget({
        workspaceId: data?.workspaceId ?? "",
        boardId,
        contextLabel: boardName,
        connection,
      });
    }
  }

  function refreshAll() {
    load();
    router.refresh();
  }

  function confirmDeleteConnection() {
    if (!deleteConnectionId) return;
    const id = deleteConnectionId;
    startDelete(async () => {
      const result = await attempt(() => deleteTelegramConnection(id));
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDeleteConnectionId(null);
      toast.success("Board Telegram destination removed.");
      refreshAll();
    });
  }

  const workspaceSummary =
    data && data.workspaceConnections.length > 0
      ? data.workspaceConnections
          .map((connection) => connectionLabel(connection))
          .join(", ")
      : null;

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
              Post activity from <b>{boardName}</b> to Telegram. A board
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

              {connections.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium">Board destinations</h3>
                  {connections.map((connection) => (
                    <DestinationRow
                      key={connection.id}
                      connection={connection}
                      canManage={data.canManage}
                      onChanged={refreshAll}
                      onChangeTopic={() =>
                        setTopicTarget({
                          workspaceId: data.workspaceId,
                          boardId,
                          contextLabel: boardName,
                          connection,
                        })
                      }
                      onEditEvents={() =>
                        setAlertConnectionId(connection.id)
                      }
                      onRequestDelete={() =>
                        setDeleteConnectionId(connection.id)
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border/70 px-3 py-4">
                  <p className="text-sm font-medium">
                    Using workspace destination
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {workspaceSummary ??
                      "No workspace destination is connected yet, so this board will not post to Telegram."}
                  </p>
                </div>
              )}

              {!data.telegramLinked && (
                <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  Link your Telegram account in Workspace Settings → Telegram
                  before adding a board destination.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {connections.length > 0
                    ? "Board alerts use these destinations instead of the workspace default."
                    : workspaceSummary
                      ? "Choose a workspace topic to override the default for this board."
                      : "Add a destination here or from workspace settings."}
                </p>
                {data.canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    {workspaceGroups.length > 0 && connections.length === 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        disabled={connecting}
                        onClick={() =>
                          setTopicTarget({
                            workspaceId: data.workspaceId,
                            boardId,
                            contextLabel: boardName,
                            chatOptions: workspaceGroups,
                          })
                        }
                      >
                        <MessageSquare className="size-3.5" />
                        Choose workspace topic
                      </Button>
                    )}
                    <Button
                      size="sm"
                      className="gap-1.5"
                      disabled={
                        !data.telegramConfigured ||
                        !data.telegramLinked ||
                        connecting
                      }
                      onClick={beginConnect}
                    >
                      {connecting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Plus className="size-3.5" />
                      )}
                      Add destination
                    </Button>
                  </div>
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
        connections={connections}
        baselineIds={connectBaselineIds}
        onRefresh={refreshAll}
        onConnected={handleConnected}
      />

      <TopicPickerDialog
        open={Boolean(topicTarget)}
        onOpenChange={(next) => {
          if (!next) setTopicTarget(null);
        }}
        target={topicTarget}
        onSaved={refreshAll}
      />

      <AlertTypesDialog
        open={Boolean(alertConnection)}
        onOpenChange={(next) => {
          if (!next) setAlertConnectionId(null);
        }}
        connection={alertConnection}
        onChanged={refreshAll}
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
              {deletingConnection
                ? `This board will stop posting to ${connectionLabel(deletingConnection)} and fall back to the workspace destination (if one is connected).`
                : "This board will fall back to the workspace destination (if one is connected)."}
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

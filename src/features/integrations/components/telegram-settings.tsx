"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  clearTelegramBoardDestination,
  createTelegramAddLinks,
  deleteTelegramConnection,
  getBoardTelegramSettings,
  getTelegramTopicPicker,
  saveTelegramBoardTopic,
  setTelegramBoardEnabled,
  setTelegramDestinationTopic,
  testTelegramAlertSettings,
  testTelegramConnection,
  updateTelegramConnection,
  type BoardTelegramSettingsData,
  type TelegramTopicPickerData,
  type TelegramTopicSelection,
} from "@/features/integrations/actions";
import {
  DEFAULT_TELEGRAM_ALERT_CONFIG,
  DEFAULT_TELEGRAM_EVENTS,
  isValidTelegramTimeZone,
  normalizeTelegramAlertConfig,
  TELEGRAM_ALERT_PRIORITY_OPTIONS,
  TELEGRAM_ESSENTIAL_EVENTS,
  TELEGRAM_EVENT_OPTIONS,
  TELEGRAM_EVENT_VALUES,
  telegramAlertPreset,
  telegramTopicLabel,
  type TelegramAlertBoardOption,
  type TelegramAlertConfig,
} from "@/lib/telegram-shared";
import { cn } from "@/lib/utils";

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
  alertConfig?: unknown;
  isActive: boolean;
};

type BoardOption = TelegramAlertBoardOption;

type ConnectInfo = {
  groupUrl: string;
  channelUrl: string;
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
              Alert settings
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

const QUIET_TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2)
    .toString()
    .padStart(2, "0");
  const minutes = index % 2 === 0 ? "00" : "30";
  return `${hours}:${minutes}`;
});

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Phnom_Penh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Ho_Chi_Minh",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
];

function deviceTimeZone() {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return timeZone && isValidTelegramTimeZone(timeZone) ? timeZone : "UTC";
  } catch {
    return "UTC";
  }
}

function EventChecklist({
  events,
  onToggle,
  disabled,
}: {
  events: string[];
  onToggle: (value: string, checked: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-0.5">
      {TELEGRAM_EVENT_OPTIONS.map((option) => {
        const checked = events.includes(option.value);
        return (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/40"
          >
            <Checkbox
              checked={checked}
              disabled={disabled}
              onCheckedChange={(value) => onToggle(option.value, Boolean(value))}
              aria-label={option.label}
              className="mt-0.5"
            />
            <span className="min-w-0">
              <span className="block font-medium">{option.label}</span>
              <span className="block text-xs text-muted-foreground">
                {option.description}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}


function MoveAlertTargetsPanel({
  boards,
  config,
  onChange,
  disabled,
}: {
  boards: BoardOption[];
  config: TelegramAlertConfig;
  onChange: (patch: Partial<TelegramAlertConfig>) => void;
  disabled: boolean;
}) {
  const boardsWithTargets = boards.filter((board) => board.targets.length > 0);
  if (boardsWithTargets.length === 0) return null;
  const allTargetIds = boardsWithTargets.flatMap((board) =>
    board.targets.map((target) => target.id),
  );

  function changeMode(mode: "ALL" | "SELECTED") {
    if (mode === "SELECTED" && config.moveAlertTargets.length === 0) {
      onChange({ moveAlertMode: "SELECTED", moveAlertTargets: allTargetIds });
      return;
    }
    onChange({ moveAlertMode: mode });
  }

  function toggleTarget(targetId: string, checked: boolean) {
    onChange({
      moveAlertTargets: checked
        ? Array.from(new Set([...config.moveAlertTargets, targetId]))
        : config.moveAlertTargets.filter((id) => id !== targetId),
    });
  }

  return (
    <div className="mt-3 space-y-3 rounded-lg border border-border/60 bg-background/60 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium">Card move alerts</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            Alert on every move, or choose specific lists and flow statuses.
          </p>
        </div>
        <Select
          value={config.moveAlertMode}
          onValueChange={(value) => changeMode(value as "ALL" | "SELECTED")}
          disabled={disabled}
        >
          <SelectTrigger
            size="sm"
            className="h-8 w-44 shrink-0"
            aria-label="Card move alert scope"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All moves</SelectItem>
            <SelectItem value="SELECTED">Selected destinations</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {config.moveAlertMode === "SELECTED" && (
        <div className="space-y-3">
          {boardsWithTargets.map((board) => (
            <div key={board.id} className="space-y-1.5">
              {boardsWithTargets.length > 1 && (
                <p className="text-[11px] font-medium text-muted-foreground">
                  {board.name}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {board.targets.map((target) => {
                  const checked = config.moveAlertTargets.includes(target.id);
                  return (
                    <label
                      key={target.id}
                      title={`${board.name} · ${target.kind === "status" ? "Flow status" : "List"}${target.role !== "normal" ? ` · ${target.role}` : ""}`}
                      className={cn(
                        "flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition-colors",
                        checked
                          ? "border-foreground/30 bg-foreground/[0.06] text-foreground"
                          : "border-border/70 bg-background text-muted-foreground hover:bg-muted/50",
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={(value) =>
                          toggleTarget(target.id, Boolean(value))
                        }
                        aria-label={`${board.name}: ${target.label}`}
                        className="size-3.5"
                      />
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: target.color }}
                        aria-hidden="true"
                      />
                      <span className="max-w-32 truncate">{target.label}</span>
                      {target.kind === "status" && (
                        <span className="text-[10px] text-muted-foreground">
                          status
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
          {config.moveAlertTargets.length === 0 && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Choose at least one destination, or switch back to All moves.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AlertTypesDialog({
  connection,
  boards = [],
  open,
  onOpenChange,
  onChanged,
}: {
  connection: Connection | null;
  boards?: BoardOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState("normal");
  const [events, setEvents] = useState<string[]>([]);
  const [config, setConfig] = useState<TelegramAlertConfig>(() =>
    normalizeTelegramAlertConfig(null),
  );
  const [pending, startTransition] = useTransition();
  const [testing, startTest] = useTransition();
  const connectionKey = connection
    ? `${connection.id}:${connection.events.join(",")}:${JSON.stringify(connection.alertConfig ?? null)}`
    : "";

  useEffect(() => {
    if (!connection) return;
    setEvents(connection.events);
    const normalized = normalizeTelegramAlertConfig(connection.alertConfig);
    setConfig({
      ...normalized,
      quietHours: {
        ...normalized.quietHours,
        timezone:
          connection.alertConfig && normalized.quietHours.timezone
            ? normalized.quietHours.timezone
            : deviceTimeZone(),
      },
    });
    setTab("normal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionKey]);

  const timezoneOptions = useMemo(() => {
    const current = config.quietHours.timezone;
    const detected = deviceTimeZone();
    return Array.from(
      new Set([current, detected, ...COMMON_TIMEZONES]),
    ).filter(Boolean);
  }, [config.quietHours.timezone]);

  function toggleEvent(value: string, checked: boolean) {
    setEvents((current) =>
      checked
        ? Array.from(new Set([...current, value]))
        : current.filter((entry) => entry !== value),
    );
  }

  function applyPreset(preset: "all" | "essentials") {
    setEvents(
      preset === "all"
        ? [...TELEGRAM_EVENT_VALUES]
        : [...TELEGRAM_ESSENTIAL_EVENTS],
    );
  }

  function updateConfig(patch: Partial<TelegramAlertConfig>) {
    setConfig((current) => ({ ...current, ...patch }));
  }

  function updateQuietHours(
    patch: Partial<TelegramAlertConfig["quietHours"]>,
  ) {
    setConfig((current) => ({
      ...current,
      quietHours: { ...current.quietHours, ...patch },
    }));
  }

  function toggleBoard(boardId: string, include: boolean) {
    setConfig((current) => ({
      ...current,
      excludedBoardIds: include
        ? current.excludedBoardIds.filter((id) => id !== boardId)
        : Array.from(new Set([...current.excludedBoardIds, boardId])),
    }));
  }

  function resetDefaults() {
    setEvents([...DEFAULT_TELEGRAM_EVENTS]);
    setConfig({
      ...DEFAULT_TELEGRAM_ALERT_CONFIG,
      quietHours: {
        ...DEFAULT_TELEGRAM_ALERT_CONFIG.quietHours,
        timezone: deviceTimeZone(),
      },
    });
  }

  function save() {
    if (!connection) return;
    startTransition(async () => {
      const result = await attempt(() =>
        updateTelegramConnection({
          connectionId: connection.id,
          events,
          alertConfig: config,
        }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Alert settings saved.");
      onOpenChange(false);
      onChanged();
    });
  }

  function sendTest() {
    if (!connection) return;
    startTest(async () => {
      const result = await attempt(() =>
        testTelegramAlertSettings({
          connectionId: connection.id,
          events,
          alertConfig: config,
        }),
      );
      if (!result) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Test alert sent.");
    });
  }

  const preset = telegramAlertPreset(events);
  const busy = pending || testing;
  const priorityOption = TELEGRAM_ALERT_PRIORITY_OPTIONS.find(
    (option) => option.value === config.minPriority,
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[min(94dvh,920px)] w-[calc(100vw-1.5rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <div className="shrink-0 border-b border-border/60 px-6 py-4 pr-12">
          <DialogHeader className="gap-1.5 text-left">
            <DialogTitle className="text-lg">Alert settings</DialogTitle>
            <DialogDescription>
              Control which activity is sent to{" "}
              {connection ? connectionLabel(connection) : "Telegram"}.
            </DialogDescription>
          </DialogHeader>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 gap-0">
          <div className="shrink-0 px-6 pt-4">
            <TabsList className="grid w-full max-w-sm grid-cols-2">
              <TabsTrigger value="normal">Normal</TabsTrigger>
              <TabsTrigger value="advanced">Advanced</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent
            value="normal"
            className="mt-4 min-h-0 flex-1 overflow-y-auto px-6 pb-5 scrollbar-none"
          >
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
              <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Quick presets</h3>
                  <span className="text-xs text-muted-foreground">
                    {preset === "all"
                      ? "All activity"
                      : preset === "essentials"
                        ? "Essentials"
                        : "Custom"}
                  </span>
                </div>
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant={preset === "all" ? "secondary" : "outline"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => applyPreset("all")}
                    disabled={busy}
                  >
                    All activity
                  </Button>
                  <Button
                    type="button"
                    variant={
                      preset === "essentials" ? "secondary" : "outline"
                    }
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => applyPreset("essentials")}
                    disabled={busy}
                  >
                    Essentials
                  </Button>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {events.length} of {TELEGRAM_EVENT_VALUES.length} alert types
                  enabled.
                </p>
              </div>

              <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
                <h3 className="text-sm font-medium">Events</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Choose which board activity triggers a Telegram alert.
                </p>
                <div className="mt-2">
                  <EventChecklist
                    events={events}
                    onToggle={toggleEvent}
                    disabled={busy}
                  />
                </div>
                {events.includes("card.moved") && (
                  <MoveAlertTargetsPanel
                    boards={boards}
                    config={config}
                    onChange={updateConfig}
                    disabled={busy}
                  />
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent
            value="advanced"
            className="mt-4 min-h-0 flex-1 overflow-y-auto px-6 pb-5 scrollbar-none"
          >
            <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
              <div className="space-y-4">
                <section className="space-y-2 rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div>
                    <h3 className="text-sm font-medium">Events</h3>
                    <p className="text-xs text-muted-foreground">
                      Include extra activity types.
                    </p>
                  </div>
                  <EventChecklist
                    events={events}
                    onToggle={toggleEvent}
                    disabled={busy}
                  />
                  {events.includes("card.moved") && (
                    <MoveAlertTargetsPanel
                      boards={boards}
                      config={config}
                      onChange={updateConfig}
                      disabled={busy}
                    />
                  )}
                </section>

                <section className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div>
                    <h3 className="text-sm font-medium">Filters</h3>
                    <p className="text-xs text-muted-foreground">
                      Narrow down which cards trigger alerts.
                    </p>
                  </div>

                  {!connection?.boardId && boards.length > 0 && (
                    <div className="space-y-1.5">
                      <Label>Boards to include</Label>
                      <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-border/60 bg-background/60 p-1.5 scrollbar-none">
                        {boards.map((board) => {
                          const included = !config.excludedBoardIds.includes(
                            board.id,
                          );
                          return (
                            <label
                              key={board.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted/50"
                            >
                              <Checkbox
                                checked={included}
                                disabled={busy}
                                onCheckedChange={(value) =>
                                  toggleBoard(board.id, Boolean(value))
                                }
                                aria-label={`Send alerts for ${board.name}`}
                              />
                              <span className="truncate">{board.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label>Minimum priority</Label>
                    <Select
                      value={config.minPriority}
                      onValueChange={(value) =>
                        updateConfig({
                          minPriority: value as TelegramAlertConfig["minPriority"],
                        })
                      }
                      disabled={busy}
                    >
                      <SelectTrigger
                        className="w-full"
                        aria-label="Minimum priority"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TELEGRAM_ALERT_PRIORITY_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {priorityOption && (
                      <p className="text-xs text-muted-foreground">
                        {priorityOption.description}
                      </p>
                    )}
                  </div>
                </section>
              </div>

              <div className="space-y-4">
                <section className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div>
                    <h3 className="text-sm font-medium">Message content</h3>
                    <p className="text-xs text-muted-foreground">
                      Choose how much detail each alert includes.
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    {[
                      {
                        key: "includeActor" as const,
                        label: "Show who made the change",
                        description: "Include the teammate name in alerts.",
                      },
                      {
                        key: "includeMeta" as const,
                        label: "Priority and due date",
                        description: "Show card priority and due date.",
                      },
                      {
                        key: "includeComment" as const,
                        label: "Comment preview",
                        description: "Include a short excerpt of new comments.",
                      },
                      {
                        key: "includeLinks" as const,
                        label: "Action buttons",
                        description: "Add Open card and Open board buttons.",
                      },
                    ].map((option) => (
                      <label
                        key={option.key}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40"
                      >
                        <Checkbox
                          checked={config[option.key]}
                          disabled={busy}
                          onCheckedChange={(value) =>
                            updateConfig({ [option.key]: Boolean(value) })
                          }
                          aria-label={option.label}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="block font-medium">
                            {option.label}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {option.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Message style</Label>
                    <Select
                      value={config.format}
                      onValueChange={(value) =>
                        updateConfig({
                          format: value as TelegramAlertConfig["format"],
                        })
                      }
                      disabled={busy}
                    >
                      <SelectTrigger className="w-full" aria-label="Message style">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DETAILED">Detailed</SelectItem>
                        <SelectItem value="COMPACT">Compact</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </section>

                <section className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div>
                    <h3 className="text-sm font-medium">Quiet hours</h3>
                    <p className="text-xs text-muted-foreground">
                      Hold alerts during a time window and send them when it
                      ends.
                    </p>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                    <Checkbox
                      checked={config.quietHours.enabled}
                      disabled={busy}
                      onCheckedChange={(value) =>
                        updateQuietHours({ enabled: Boolean(value) })
                      }
                      aria-label="Enable quiet hours"
                    />
                    Pause alerts during quiet hours
                  </label>
                  {config.quietHours.enabled && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Start</Label>
                        <Select
                          value={config.quietHours.start}
                          onValueChange={(value) =>
                            updateQuietHours({ start: value })
                          }
                          disabled={busy}
                        >
                          <SelectTrigger
                            className="w-full"
                            aria-label="Quiet hours start"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {QUIET_TIME_OPTIONS.map((time) => (
                              <SelectItem key={time} value={time}>
                                {time}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>End</Label>
                        <Select
                          value={config.quietHours.end}
                          onValueChange={(value) =>
                            updateQuietHours({ end: value })
                          }
                          disabled={busy}
                        >
                          <SelectTrigger
                            className="w-full"
                            aria-label="Quiet hours end"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {QUIET_TIME_OPTIONS.map((time) => (
                              <SelectItem key={time} value={time}>
                                {time}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-2 space-y-1.5">
                        <Label>Time zone</Label>
                        <Select
                          value={config.quietHours.timezone}
                          onValueChange={(value) =>
                            updateQuietHours({ timezone: value })
                          }
                          disabled={busy}
                        >
                          <SelectTrigger
                            className="w-full"
                            aria-label="Quiet hours time zone"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {timezoneOptions.map((timeZone) => (
                              <SelectItem key={timeZone} value={timeZone}>
                                {timeZone}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="mx-0 mb-0 mt-0 shrink-0 gap-2 rounded-none px-6 py-3.5 sm:justify-between">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetDefaults}
              disabled={busy}
            >
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={sendTest}
              disabled={busy || !connection}
            >
              {testing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Send test
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={save}
              disabled={busy}
              className="gap-1.5"
            >
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              Save changes
            </Button>
          </div>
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
        } else if (result.data.isForum && result.data.canManageTopics) {
          setSelection("__new");
          setNewName("Orbitask");
        } else if (result.data.isForum && result.data.topics.length === 0) {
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
                    onValueChange={(value) => {
                      setSelection(value);
                      if (value === "__new" && !newName.trim()) {
                        setNewName("Orbitask");
                      }
                    }}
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
                        Use existing topic link…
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
                      Creates a new topic with this name and uses it for alerts.
                      Keep “Orbitask” or enter your own name.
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
              disabled={
                pending ||
                loading ||
                (selection === "__new" && !newName.trim())
              }
              className="gap-1.5"
            >
              {pending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : selection === "__new" ? (
                <Plus className="size-3.5" />
              ) : null}
              {selection === "__new" ? "Add topic" : "Save topic"}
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
  boards,
}: {
  workspaceId: string;
  canManage: boolean;
  telegramConfigured: boolean;
  connections: Connection[];
  boardConnections: Connection[];
  boardRoutes: Array<{ boardId: string; enabled: boolean }>;
  boards: BoardOption[];
}) {
  const router = useRouter();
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
              Publish board activity to Telegram groups and channels.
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
        boards={boards}
        onChanged={refresh}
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
                      disabled={!data.telegramConfigured || connecting}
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
        boards={data?.boards ?? []}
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

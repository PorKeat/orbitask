"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import {
  AtSign,
  Bell,
  CheckCheck,
  Loader2,
  MessageSquare,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/actions";
import type { AppNotification } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPE_ICON = {
  MENTION: AtSign,
  ASSIGNED: UserPlus,
  COMMENT: MessageSquare,
} as const;

export function NotificationBell({
  notifications,
  unreadCount,
}: {
  notifications: AppNotification[];
  unreadCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function markAllRead() {
    if (unreadCount === 0) return;
    startTransition(async () => {
      const result = await markAllNotificationsRead();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : "Notifications"
              }
            >
              <Bell className="size-4.5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 grid min-w-3.5 place-items-center rounded-full bg-brand px-0.5 text-[9px] font-bold tabular-nums text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          {unreadCount > 0
            ? `Notifications · ${unreadCount} unread`
            : "Notifications"}
        </TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5">
          <Bell className="size-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-brand/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand">
              {unreadCount} unread
            </span>
          )}
          <Button
            variant="ghost"
            size="xs"
            className="ml-auto gap-1 text-[11px] text-muted-foreground"
            disabled={pending || unreadCount === 0}
            onClick={markAllRead}
          >
            {pending ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <CheckCheck className="size-3" />
            )}
            Mark all read
          </Button>
        </div>

        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <CheckCheck className="mx-auto size-5 text-muted-foreground" />
            <p className="mt-2 text-sm font-medium">You&apos;re all caught up</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Mentions, assignments, and watched-card comments appear here.
            </p>
          </div>
        ) : (
          <div className="max-h-[22rem] overflow-y-auto">
            {notifications.map((notification) => {
              const Icon = TYPE_ICON[notification.type];
              return (
                <Link
                  key={notification.id}
                  href={notification.url}
                  onClick={(event) => {
                    if (notification.readAt) {
                      setOpen(false);
                      return;
                    }
                    event.preventDefault();
                    startTransition(async () => {
                      const result = await markNotificationRead(
                        notification.id,
                      );
                      if (!result.ok) toast.error(result.error);
                      setOpen(false);
                      // A full navigation guarantees the server renders the
                      // updated unread count; push + refresh can race and
                      // leave the bell showing the old count.
                      window.location.assign(notification.url);
                    });
                  }}
                  className={cn(
                    "flex gap-2.5 border-b border-border/60 px-3 py-3 transition-colors last:border-b-0 hover:bg-muted/40",
                    !notification.readAt && "bg-brand/5",
                  )}
                >
                  <span className="relative mt-0.5 shrink-0">
                    {notification.actor ? (
                      <UserAvatar
                        name={notification.actor.name}
                        image={notification.actor.image}
                        className="size-7 rounded-full text-[10px]"
                      />
                    ) : (
                      <span className="grid size-7 place-items-center rounded-full bg-muted">
                        <Bell className="size-3.5 text-muted-foreground" />
                      </span>
                    )}
                    <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border">
                      <Icon className="size-2.5" />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs leading-relaxed font-medium">
                      {notification.title}
                    </span>
                    {notification.body && (
                      <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted-foreground">
                        {notification.body}
                      </span>
                    )}
                    <span className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      {!notification.readAt && (
                        <span className="size-1.5 rounded-full bg-brand" />
                      )}
                      {formatDistanceToNow(new Date(notification.createdAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}

        <div className="border-t border-border/60 px-3 py-2">
          <Link
            href="/settings/notifications"
            onClick={() => setOpen(false)}
            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Notification settings
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

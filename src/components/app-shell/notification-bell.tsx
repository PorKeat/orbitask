"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Bell, CheckCheck, MessageSquare } from "lucide-react";

import { usePreferences } from "@/components/preferences-provider";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { MentionNotification } from "@/lib/types";

const READ_KEY = "orbitask-read-mentions";

export function NotificationBell({
  notifications,
}: {
  notifications: MentionNotification[];
}) {
  const { mentionNotifications } = usePreferences();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(READ_KEY);
      if (stored) setReadIds(JSON.parse(stored) as string[]);
    } catch {
      setReadIds([]);
    }
  }, []);

  if (!mentionNotifications) return null;

  const unread = notifications.filter(
    (notification) => !readIds.includes(notification.id),
  );

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    const nextRead = [...new Set([...readIds, ...notifications.map((item) => item.id)])];
    setReadIds(nextRead);
    try {
      window.localStorage.setItem(READ_KEY, JSON.stringify(nextRead));
    } catch {
      // Storage can be unavailable in private mode.
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={
            unread.length > 0
              ? `Notifications, ${unread.length} unread`
              : "Notifications"
          }
        >
          <Bell className="size-4.5" />
          {unread.length > 0 && (
            <span className="absolute top-1 right-1 grid min-w-3.5 place-items-center rounded-full bg-brand px-0.5 text-[9px] font-bold tabular-nums text-white">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5">
          <Bell className="size-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Notifications</span>
          {notifications.length > 0 && (
            <span className="ml-auto text-[11px] text-muted-foreground">
              {notifications.length} mention
              {notifications.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <CheckCheck className="mx-auto size-5 text-muted-foreground" />
            <p className="mt-2 text-sm font-medium">You&apos;re all caught up</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Mentions and updates will appear here.
            </p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {notifications.map((notification) => (
              <Link
                key={notification.id}
                href={`/b/${notification.card.board.id}?card=${notification.card.id}`}
                className="flex gap-2.5 border-b border-border/60 px-3 py-3 transition-colors last:border-b-0 hover:bg-muted/40"
              >
                <UserAvatar
                  name={notification.author.name}
                  image={notification.author.image}
                  className="mt-0.5 size-7 shrink-0 rounded-full text-[10px]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs leading-relaxed">
                    <span className="font-medium">
                      {notification.author.name ?? "A teammate"}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      mentioned you on
                    </span>{" "}
                    <span className="font-medium">{notification.card.title}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted-foreground">
                    {notification.body}
                  </span>
                  <span className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                    <MessageSquare className="size-2.5" />
                    {notification.card.board.name} ·{" "}
                    {formatDistanceToNow(new Date(notification.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

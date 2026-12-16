"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  HelpCircle,
  Keyboard,
  ListChecks,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Rows3,
  Settings,
  Sun,
  UserRound,
} from "lucide-react";

import { CreateWorkspaceDialog } from "@/features/workspaces/components/create-workspace-dialog";
import { useDensity } from "@/components/density-provider";
import { useTheme } from "@/components/theme-provider";
import { setThemeWithTransition } from "@/lib/theme";

import { signOutAction } from "@/app/actions/auth";
import { UserAvatar } from "@/components/user-avatar";
import { clearOfflineQueue } from "@/lib/offline-queue";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CurrentUser } from "@/lib/types";

export function UserMenu({
  user,
  activeWorkspaceId,
  onOpenHelp,
}: {
  user: CurrentUser;
  activeWorkspaceId?: string;
  onOpenHelp: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { density, toggleDensity } = useDensity();
  const [mounted, setMounted] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = !mounted || resolvedTheme !== "light";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Open account menu"
        >
          <UserAvatar name={user.name} image={user.image} className="size-8" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            <UserAvatar name={user.name} image={user.image} className="size-9" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">
                {user.name ?? "Your account"}
              </span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {user.email}
              </span>
            </span>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/profile">
              <UserRound className="size-4" />
              Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/my-work">
              <ListChecks className="size-4" />
              My work
            </Link>
          </DropdownMenuItem>
          {activeWorkspaceId && (
            <>
              <DropdownMenuItem asChild>
                <Link href={`/w/${activeWorkspaceId}/activity`}>
                  <Activity className="size-4" />
                  Activity
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/w/${activeWorkspaceId}/settings`}>
                  <Settings className="size-4" />
                  Workspace settings
                </Link>
              </DropdownMenuItem>
            </>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Create workspace
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onOpenHelp}>
            <HelpCircle className="size-4" />
            Help
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onOpenHelp}>
            <Keyboard className="size-4" />
            Shortcuts
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="flex items-center gap-2 pb-1 text-xs font-medium text-muted-foreground">
            {mounted && !isDark ? (
              <Moon className="size-3.5" />
            ) : (
              <Sun className="size-3.5" />
            )}
            Theme
          </DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => setThemeWithTransition(setTheme, "light")}
          >
            <Sun className="size-4" />
            Light
            {mounted && theme === "light" && (
              <Check className="ml-auto size-3.5 text-muted-foreground" />
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => setThemeWithTransition(setTheme, "dark")}
          >
            <Moon className="size-4" />
            Dark
            {mounted && theme === "dark" && (
              <Check className="ml-auto size-3.5 text-muted-foreground" />
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTheme("system")}>
            <Monitor className="size-4" />
            System
            {mounted && theme === "system" && (
              <Check className="ml-auto size-3.5 text-muted-foreground" />
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={toggleDensity}>
            <Rows3 className="size-4" />
            <span className="flex-1">
              {density === "compact" ? "Comfortable density" : "Compact density"}
            </span>
            {mounted && density === "compact" && (
              <Check className="size-3.5 text-muted-foreground" />
            )}
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/settings">
              <Settings className="size-4" />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={pending}
            onSelect={() => {
              if (pending) return;
              startTransition(async () => {
                try {
                  navigator.serviceWorker?.controller?.postMessage({
                    type: "clear",
                  });
                  const cleanup = (async () => {
                    if ("caches" in window) {
                      const keys = await caches.keys();
                      await Promise.all(keys.map((key) => caches.delete(key)));
                    }
                    await clearOfflineQueue(user.id);
                  })();
                  // Never let a blocked IndexedDB/cache operation prevent the
                  // actual sign-out.
                  await Promise.race([
                    cleanup.catch(() => undefined),
                    new Promise((resolve) => setTimeout(resolve, 2000)),
                  ]);
                  const { logoutUrl } = await signOutAction();
                  window.location.replace(logoutUrl || "/login");
                } catch (error) {
                  console.error("Sign-out failed", error);
                  window.location.replace("/login");
                }
              });
            }}
          >
            <LogOut className="size-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {createOpen && (
        <CreateWorkspaceDialog open onOpenChange={setCreateOpen} />
      )}
    </>
  );
}

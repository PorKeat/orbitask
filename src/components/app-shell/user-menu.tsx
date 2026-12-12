"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, LogOut, Monitor, Moon, Rows3, Sun } from "lucide-react";
import { useDensity } from "@/components/density-provider";
import { useTheme } from "@/components/theme-provider";

import { setThemeWithTransition } from "@/lib/theme";

import { signOutAction } from "@/app/actions/auth";
import { UserAvatar } from "@/components/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CurrentUser } from "@/lib/types";

export function UserMenu({ user }: { user: CurrentUser }) {
  const [pending, startTransition] = useTransition();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { density, toggleDensity } = useDensity();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = !mounted || resolvedTheme !== "light";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Open account menu"
      >
        <UserAvatar name={user.name} image={user.image} className="size-8" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex items-center gap-3 py-2">
          <UserAvatar name={user.name} image={user.image} className="size-9" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() =>
            setThemeWithTransition(setTheme, isDark ? "light" : "dark")
          }
        >
          {mounted && !isDark ? (
            <Moon className="size-4" />
          ) : (
            <Sun className="size-4" />
          )}
          {mounted
            ? isDark
              ? "Switch to light mode"
              : "Switch to dark mode"
            : "Toggle theme"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme("system")}>
          <Monitor className="size-4" />
          <span className="flex-1">Use system theme</span>
          {mounted && theme === "system" && (
            <Check className="size-3.5 text-muted-foreground" />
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
        <DropdownMenuItem
          disabled={pending}
          onSelect={() => {
            navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
            startTransition(async () => {
              await signOutAction();
            });
          }}
        >
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

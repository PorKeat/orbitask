"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  navIndicatorTransition,
  useActiveNavIndicator,
} from "@/components/ui/use-active-nav-indicator";
import { cn } from "@/lib/utils";

export function WorkspaceTabs({ workspaceId }: { workspaceId: string }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement | null>(null);
  const { rect, ready } = useActiveNavIndicator(navRef, pathname);
  const tabs = [
    { label: "Boards", href: `/w/${workspaceId}` },
    { label: "Members", href: `/w/${workspaceId}/members` },
    { label: "Activity", href: `/w/${workspaceId}/activity` },
    { label: "Settings", href: `/w/${workspaceId}/settings` },
  ];

  return (
    <nav
      ref={navRef}
      className="relative flex items-center gap-1 border-b border-border/70"
    >
      {rect && (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute bottom-[-1px] left-0 h-0.5 rounded-full bg-brand",
            ready && navIndicatorTransition,
          )}
          style={{
            width: Math.max(0, rect.width - 16),
            opacity: ready ? 1 : 0,
            transform: `translate3d(${rect.x + 8}px, 0, 0)`,
          }}
        />
      )}
      {tabs.map((tab) => {
        const active =
          tab.href === `/w/${workspaceId}`
            ? pathname === tab.href
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            data-nav-active={active ? "true" : undefined}
            className={cn(
              "relative px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

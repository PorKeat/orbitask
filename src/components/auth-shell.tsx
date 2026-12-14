import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";

import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { AuthOrbBackground } from "@/components/auth-orb-background";
import { Logo } from "@/components/brand/logo";

export function AuthShell({
  children,
  showIcon = true,
}: {
  children: ReactNode;
  showIcon?: boolean;
}) {
  return (
    <main className="relative h-dvh overflow-hidden bg-background px-4 text-foreground sm:px-6">
      <AuthOrbBackground />

      <div className="relative z-10 flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 px-1 pt-5 sm:px-2">
          <Logo href="/" size="md" />
          <div className="flex items-center gap-3">
            <Link
              href="mailto:hello@orbitask.app"
              className="hidden items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:flex"
            >
              Need help? Get help
              <ArrowUpRight className="size-3.5" />
            </Link>
            <ThemeToggle className="text-muted-foreground" />
          </div>
        </header>

        <div className="flex min-h-0 flex-1 items-center justify-center py-6">
          <section className="w-full max-w-[430px]">
            <div className="liquid-panel max-h-[calc(100dvh-9.5rem)] overflow-y-auto rounded-[26px] border p-6 sm:p-8">
              {showIcon && (
                <div className="glass-control mb-6 grid size-10 place-items-center rounded-xl">
                  <Sparkles className="size-4 text-brand" />
                </div>
              )}
              {children}
            </div>
            <p className="mt-4 text-center text-[11px] text-muted-foreground">
              Orbitask · Secure team boards
            </p>
          </section>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 px-1 pb-4 text-[11px] text-muted-foreground sm:px-2">
          <span>© 2026 Orbitask. A calmer space for work.</span>
          <span className="flex items-center gap-4">
            <span className="hidden sm:inline">Private by design</span>
            <span>English</span>
          </span>
        </footer>
      </div>
    </main>
  );
}

import type { ReactNode } from "react";

import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { Logo } from "@/components/brand/logo";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-12">
      <ThemeToggle className="absolute top-4 right-4 text-muted-foreground" />

      <div className="w-full max-w-md">
        <div className="mb-7 flex justify-center">
          <Logo href="/" size="lg" />
        </div>

        <div className="rounded-lg border border-border bg-card p-6 sm:p-7">
          {children}
        </div>

        <p className="mt-5 text-center text-[11px] text-muted-foreground">
          TaskFlow · Secure team boards
        </p>
      </div>
    </main>
  );
}

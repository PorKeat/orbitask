import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";

import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { Logo } from "@/components/brand/logo";

function GlassOrb() {
  return (
    <div
      aria-hidden
      className="relative mx-auto aspect-square w-full max-w-[390px] [perspective:900px]"
    >
      <div className="absolute inset-[18%] rounded-full bg-brand/30 blur-[90px]" />
      <div className="absolute inset-[8%] rounded-full border-[18px] border-white/10 [transform:rotateX(62deg)_rotateZ(-26deg)] shadow-[inset_0_0_70px_rgba(255,255,255,.18),0_30px_90px_-30px_rgba(167,139,250,.75)]" />
      <div className="absolute inset-[18%] rounded-full border-[10px] border-white/25 [transform:rotateX(54deg)_rotateZ(34deg)] shadow-[inset_0_0_30px_rgba(255,255,255,.25)]" />
      <div className="absolute inset-[5%] rounded-full border-[7px] border-white/12 opacity-60 [transform:rotateX(70deg)_rotateZ(66deg)] blur-[0.5px]" />
      <div className="absolute inset-[28%] rounded-full bg-gradient-to-tr from-white/20 via-transparent to-brand-pink/25 blur-2xl" />
      <div className="absolute inset-[32%] rounded-full border border-white/30 [transform:rotateX(60deg)_rotateZ(8deg)]" />
      <div className="absolute top-[16%] left-[18%] size-2 rounded-full bg-white/70 blur-[2px]" />
      <div className="absolute right-[20%] bottom-[24%] size-1.5 rounded-full bg-white/60 blur-[1px]" />
    </div>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-background px-4 py-5 sm:px-6 lg:px-10">
      <div aria-hidden className="app-ambient pointer-events-none absolute inset-0" />
      <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-2.5rem)] w-full max-w-[1360px] flex-col">
        <header className="flex items-center justify-between gap-4">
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

        <div className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20 lg:py-14">
          <section className="hidden min-h-[560px] flex-col lg:flex">
            <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
              A little clarity. A little momentum.
            </p>
            <h1 className="mt-6 max-w-[580px] text-[64px] leading-[0.98] font-medium tracking-[-0.055em] text-balance">
              Your work,
              <br />
              in a better orbit.
            </h1>
            <p className="mt-6 max-w-[420px] text-base leading-relaxed text-muted-foreground">
              A calm space for your projects, ideas, and whatever comes next.
            </p>

            <div className="mt-12 flex-1">
              <GlassOrb />
            </div>

            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="h-px w-8 bg-muted-foreground/40" />
              Less noise. More possibility.
            </div>
          </section>

          <section className="w-full max-w-[440px] justify-self-center lg:justify-self-end">
            <div className="liquid-panel rounded-[26px] border p-6 sm:p-8">
              <div className="mb-6 grid size-10 place-items-center rounded-xl border border-white/10 bg-white/5">
                <Sparkles className="size-4 text-brand" />
              </div>
              {children}
            </div>
            <p className="mt-4 text-center text-[11px] text-muted-foreground">
              Orbitask · Secure team boards
            </p>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4 text-[11px] text-muted-foreground">
          <span>© 2026 Orbitask. A calmer space for work.</span>
          <span className="flex items-center gap-4">
            <span>Private by design</span>
            <span className="hidden sm:inline">English</span>
          </span>
        </footer>
      </div>
    </main>
  );
}

import Link from "next/link";
import { ArrowLeft, LayoutGrid, ListChecks, Orbit } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative flex min-h-[calc(100dvh-3.5rem)] items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(37,99,235,0.16),transparent_58%)]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[34vw] leading-none font-bold tracking-[-0.08em] text-foreground/[0.025] select-none"
      >
        404
      </span>

      <div className="relative z-10 w-full max-w-[430px]">
        <div className="liquid-panel rounded-[28px] border p-7 text-center sm:p-9">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/10 bg-white/5">
            <Orbit className="size-6 text-brand" />
          </div>

          <p className="mt-5 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Error 404
          </p>
          <h1 className="mt-2 text-[34px] leading-none font-medium tracking-[-0.045em] text-balance">
            Lost in orbit.
          </h1>
          <p className="mx-auto mt-3 max-w-[300px] text-sm leading-relaxed text-muted-foreground">
            The page you are looking for drifted away, moved, or never existed.
          </p>

          <div className="mt-7 space-y-2">
            <Button asChild variant="brand" className="h-10 w-full rounded-xl">
              <Link href="/">
                Back to home
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline" className="h-9 rounded-xl">
                <Link href="/boards">
                  <LayoutGrid className="size-3.5" />
                  Boards
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-9 rounded-xl">
                <Link href="/my-work">
                  <ListChecks className="size-3.5" />
                  My work
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-muted-foreground">
          Orbitask · Everything still in orbit
        </p>
      </div>
    </div>
  );
}

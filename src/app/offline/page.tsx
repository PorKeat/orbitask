import Link from "next/link";
import { CloudOff } from "lucide-react";

import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Offline — Orbitask",
};

export default function OfflinePage() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-background px-5 py-10 text-foreground">
      <div
        aria-hidden
        className="app-ambient pointer-events-none absolute inset-0"
      />
      <div className="liquid-panel relative w-full max-w-sm rounded-2xl p-6 text-center">
        <p className="text-sm font-semibold tracking-tight">Orbitask</p>
        <CloudOff
          className="mx-auto mt-7 size-6 text-muted-foreground"
          aria-hidden
        />
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">
          You&apos;re offline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your changes are saved on this device. Moves, new cards, and
          comments sync automatically when your connection returns.
        </p>
        <Button asChild className="mt-5">
          <Link href="/">Try again</Link>
        </Button>
      </div>
    </main>
  );
}

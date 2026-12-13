import Link from "next/link";
import { CloudOff } from "lucide-react";

import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Offline — Orbitask",
};

export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-6">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-xl border border-border bg-card">
          <CloudOff className="size-5 text-muted-foreground" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          You&apos;re offline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Orbitask keeps recently visited pages available offline. Card moves,
          new cards, and comments sync when your connection returns.
        </p>
        <Button asChild className="mt-5">
          <Link href="/">Try again</Link>
        </Button>
      </div>
    </main>
  );
}

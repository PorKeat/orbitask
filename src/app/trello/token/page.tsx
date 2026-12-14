import type { Metadata } from "next";

import { TrelloTokenClient } from "./trello-token-client";

export const metadata: Metadata = {
  title: "Connect Trello — Orbitask",
  robots: { index: false, follow: false },
};

export default function TrelloTokenPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-6">
      <TrelloTokenClient />
    </main>
  );
}

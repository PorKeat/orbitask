import type { Metadata } from "next";
import Script from "next/script";

import { TelegramMiniApp } from "@/features/integrations/components/telegram-mini-app";

export const metadata: Metadata = {
  title: "Orbitask — New card",
};

export default function TelegramMiniAppPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="beforeInteractive"
      />
      <TelegramMiniApp />
    </div>
  );
}

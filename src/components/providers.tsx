"use client";

import type { ReactNode } from "react";
import { ChunkErrorGuard } from "@/components/chunk-error-guard";
import { DensityProvider } from "@/components/density-provider";
import { PreferencesProvider } from "@/components/preferences-provider";
import { ThemeProvider } from "@/components/theme-provider";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <DensityProvider>
        <PreferencesProvider>
        <TooltipProvider delayDuration={200}>
        <ChunkErrorGuard />
        {children}
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{ className: "font-sans" }}
        />
        </TooltipProvider>
        </PreferencesProvider>
      </DensityProvider>
    </ThemeProvider>
  );
}

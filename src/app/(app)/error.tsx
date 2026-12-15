"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  isChunkLoadError,
  tryReloadForChunkError,
} from "@/lib/chunk-load-error";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const chunkError = isChunkLoadError(error);

  useEffect(() => {
    if (chunkError) {
      tryReloadForChunkError(error);
    }
  }, [chunkError, error]);

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
      {chunkError ? (
        <RefreshCw className="size-8 text-brand" />
      ) : (
        <AlertTriangle className="size-8 text-destructive" />
      )}
      <h1 className="mt-4 text-xl font-semibold tracking-tight">
        {chunkError ? "Orbitask was updated" : "Something went wrong"}
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        {chunkError
          ? "A newer version is ready. Reload once to continue where you left off."
          : error.message || "The page could not be loaded. Please try again."}
      </p>
      <div className="mt-6 flex gap-2">
        {chunkError ? (
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="size-4" />
            Reload page
          </Button>
        ) : (
          <Button onClick={reset}>Try again</Button>
        )}
        <Button variant="outline" onClick={() => router.push("/")}>
          Go home
        </Button>
      </div>
    </div>
  );
}

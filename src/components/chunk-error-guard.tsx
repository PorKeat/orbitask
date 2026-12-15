"use client";

import { useEffect } from "react";

import { tryReloadForChunkError } from "@/lib/chunk-load-error";

export function ChunkErrorGuard() {
  useEffect(() => {
    function onError(event: ErrorEvent) {
      tryReloadForChunkError(event.error ?? event.message);
    }
    function onRejection(event: PromiseRejectionEvent) {
      tryReloadForChunkError(event.reason);
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}

"use client";

import { useEffect } from "react";

import { tryReloadForStaleBuild } from "@/lib/chunk-load-error";

export function ChunkErrorGuard() {
  useEffect(() => {
    function onError(event: ErrorEvent) {
      tryReloadForStaleBuild(event.error ?? event.message);
    }
    function onRejection(event: PromiseRejectionEvent) {
      tryReloadForStaleBuild(event.reason);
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

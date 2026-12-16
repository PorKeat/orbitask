"use client";

import { useEffect } from "react";

import { tryReloadForNewDeployment } from "@/lib/chunk-load-error";

const VERSION_CHECK_INTERVAL_MS = 2 * 60_000;
const FOCUS_CHECK_THROTTLE_MS = 15_000;

/**
 * Reload open tabs when the server is serving a newer deployment. This catches
 * version skew proactively after a rolling update, before an old tab tries to
 * call a Server Action whose ID no longer exists.
 */
export function DeploymentGuard() {
  useEffect(() => {
    const clientVersion = process.env.NEXT_DEPLOYMENT_ID;
    if (!clientVersion) return;

    let cancelled = false;
    let checking = false;
    let lastCheckedAt = 0;

    async function checkForNewDeployment() {
      if (cancelled || checking || !navigator.onLine) return;
      checking = true;
      lastCheckedAt = Date.now();
      try {
        const response = await fetch("/api/version", {
          cache: "no-store",
          headers: { accept: "application/json" },
        });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        const serverVersion =
          payload &&
          typeof payload === "object" &&
          typeof (payload as { version?: unknown }).version === "string"
            ? (payload as { version: string }).version
            : "";
        if (
          !cancelled &&
          serverVersion &&
          serverVersion !== clientVersion
        ) {
          tryReloadForNewDeployment();
        }
      } catch {
        // Ignore transient network failures; focus/interval will retry.
      } finally {
        checking = false;
      }
    }

    function checkWhenVisible() {
      if (document.visibilityState === "visible") {
        void checkForNewDeployment();
      }
    }

    function checkOnFocus() {
      if (Date.now() - lastCheckedAt < FOCUS_CHECK_THROTTLE_MS) return;
      void checkForNewDeployment();
    }

    function checkOnPageShow() {
      lastCheckedAt = 0;
      void checkForNewDeployment();
    }

    document.addEventListener("visibilitychange", checkWhenVisible);
    window.addEventListener("focus", checkOnFocus);
    window.addEventListener("online", checkWhenVisible);
    window.addEventListener("pageshow", checkOnPageShow);
    const interval = window.setInterval(
      checkWhenVisible,
      VERSION_CHECK_INTERVAL_MS,
    );
    void checkForNewDeployment();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", checkWhenVisible);
      window.removeEventListener("focus", checkOnFocus);
      window.removeEventListener("online", checkWhenVisible);
      window.removeEventListener("pageshow", checkOnPageShow);
      window.clearInterval(interval);
    };
  }, []);

  return null;
}

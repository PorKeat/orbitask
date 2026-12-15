"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  flushOfflineQueue,
  getOfflineQueueCount,
  OFFLINE_QUEUE_EVENT,
} from "@/lib/offline-queue";

export function OfflineProvider({ userId }: { userId: string }) {
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  const [ready, setReady] = useState(false);
  const [queued, setQueued] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function refreshQueue() {
      const count = await getOfflineQueueCount(userId);
      if (!cancelled) setQueued(count);
    }

    async function sync() {
      if (syncingRef.current || !navigator.onLine) return;
      syncingRef.current = true;
      setSyncing(true);
      const result = await flushOfflineQueue(userId);
      syncingRef.current = false;
      if (cancelled) return;
      setSyncing(false);
      await refreshQueue();
      if (result.synced > 0) {
        toast.success(
          `${result.synced} offline ${result.synced === 1 ? "change" : "changes"} synced.`,
        );
        router.refresh();
      }
      if (result.failed > 0) {
        toast.error("Some offline changes could not be saved.");
        router.refresh();
      }
    }

    setOffline(!navigator.onLine);
    setReady(true);
    void refreshQueue().then(() => {
      if (navigator.onLine) void sync();
    });

    function onOnline() {
      setOffline(false);
      void sync();
    }
    function onOffline() {
      setOffline(true);
      void refreshQueue();
    }
    function onQueueChange() {
      void refreshQueue();
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChange);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChange);
    };
  }, [router, userId]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let cancelled = false;
    // On a first visit there is no controller yet; clients.claim() will fire
    // controllerchange without a reload being needed. Only reload when replacing
    // an existing controller after a new build is deployed.
    const hadController = Boolean(navigator.serviceWorker.controller);
    function onControllerChange() {
      if (hadController) window.location.reload();
    }
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(async (registration) => {
        void registration.update();
        const ready = await navigator.serviceWorker.ready;
        if (cancelled) return;
        (ready.active ?? registration.active)?.postMessage({
          type: "set-user",
          userId,
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
    };
  }, [userId]);

  if (!ready || (offline === false && queued === 0)) return null;

  const queuedLabel = `${queued} ${queued === 1 ? "change" : "changes"}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-9 shrink-0 items-center justify-center border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100"
    >
      <div className="flex min-w-0 items-center gap-2">
        {offline ? (
          <CloudOff className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <Loader2
            className="size-3.5 shrink-0 animate-spin"
            aria-hidden
          />
        )}
        <span className="truncate">
          <span className="hidden sm:inline">
            {offline ? (
              <>
                <span className="font-semibold">Offline</span>
                <span className="mx-1.5 opacity-40">·</span>
                {queued > 0
                  ? `${queuedLabel} waiting to sync.`
                  : "Changes are saved here and sync automatically when you reconnect."}
              </>
            ) : syncing ? (
              `Syncing ${queuedLabel}…`
            ) : (
              `${queuedLabel} waiting to sync.`
            )}
          </span>
          <span className="sm:hidden">
            {offline
              ? queued > 0
                ? `Offline · ${queuedLabel} waiting`
                : "Offline · Will sync later"
              : syncing
                ? `Syncing ${queuedLabel}…`
                : `${queuedLabel} waiting`}
          </span>
        </span>
      </div>
    </div>
  );
}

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
    function onControllerChange() {
      window.location.reload();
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

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200"
    >
      {offline ? (
        <CloudOff className="size-3.5" />
      ) : (
        <Loader2 className="size-3.5 animate-spin" />
      )}
      {offline
        ? `You're offline. ${
            queued > 0
              ? `${queued} ${queued === 1 ? "change" : "changes"} waiting to sync.`
              : "Moves, new cards, and comments will sync when you reconnect."
          }`
        : syncing
          ? `Syncing ${queued} offline ${queued === 1 ? "change" : "changes"}…`
          : `${queued} offline ${queued === 1 ? "change" : "changes"} waiting to sync.`}
    </div>
  );
}

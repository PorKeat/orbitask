"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Loader2 } from "lucide-react";

export function OfflineProvider({ userId }: { userId: string }) {
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    setReady(true);

    function onOnline() {
      setOffline(false);
      router.refresh();
    }
    function onOffline() {
      setOffline(true);
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [router]);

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

  if (!ready || !offline) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-1.5 text-xs font-medium text-amber-800 backdrop-blur-sm dark:text-amber-200"
    >
      <CloudOff className="size-3.5" />
      You&apos;re offline. Recently visited pages stay available; changes are
      paused.
      <Loader2 className="size-3 animate-spin opacity-60" />
    </div>
  );
}

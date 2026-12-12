"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";

type WorkspaceEvent = {
  workspaceId: string;
  boardId?: string;
  actorId: string;
  at: number;
};

export function useAppRealtime({
  currentUserId,
  onEvent,
}: {
  currentUserId: string;
  onEvent: () => void;
}) {
  const handler = useRef(onEvent);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_REALTIME_URL;
    if (!url) return;

    let cancelled = false;
    let socket: Socket | null = null;

    async function ticket() {
      const response = await fetch("/api/realtime/user-ticket");
      if (!response.ok) throw new Error("Could not get a realtime ticket");
      const data = (await response.json()) as { token: string };
      return data.token;
    }

    try {
      socket = io(url, {
        transports: ["websocket", "polling"],
        auth: async (callback: (data: { token?: string }) => void) => {
          try {
            callback({ token: await ticket() });
          } catch {
            callback({});
          }
        },
      });

      socket.on("workspace-event", (_event: WorkspaceEvent) => {
        if (cancelled) return;
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => handler.current(), 180);
      });
    } catch {
      // Realtime is an enhancement; navigation still works.
    }

    return () => {
      cancelled = true;
      if (timer.current) window.clearTimeout(timer.current);
      socket?.disconnect();
      socket = null;
    };
  }, [currentUserId]);
}

"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

import { realtimeConnection } from "./config";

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
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const connection = realtimeConnection();
    if (!connection) return;

    let cancelled = false;
    let socket: Socket | null = null;

    async function ticket() {
      const response = await fetch("/api/realtime/user-ticket");
      if (!response.ok) throw new Error("Could not get a realtime ticket");
      const data = (await response.json()) as { token: string };
      return data.token;
    }

    try {
      socket = io(connection.url, {
        path: connection.path,
        transports: ["websocket", "polling"],
        auth: async (callback: (data: { token?: string }) => void) => {
          try {
            callback({ token: await ticket() });
          } catch {
            callback({});
          }
        },
      });

      let connectedOnce = false;
      socket.on("connect", () => {
        setConnected(true);
        if (connectedOnce) handler.current();
        connectedOnce = true;
      });
      socket.on("disconnect", () => setConnected(false));
      socket.on("workspace-event", (event: WorkspaceEvent) => {
        if (cancelled) return;
        // The acting client already refreshes after its own action.
        if (event?.actorId === currentUserId) return;
        // A board open in this tab gets the more targeted board-event; avoid
        // refreshing the same route twice for one change.
        if (
          event?.boardId &&
          window.location.pathname.startsWith(`/b/${event.boardId}`)
        ) {
          return;
        }
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => handler.current(), 180);
      });
      socket.on("user-event", () => {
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
      setConnected(false);
    };
  }, [currentUserId]);

  return { connected };
}

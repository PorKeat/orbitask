"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

import type { PresenceUser } from "@/features/boards/types";

import { realtimeConnection } from "./config";

type BoardEvent = {
  boardId: string;
  actorId: string;
  actorIds?: string[];
  at: number;
  kind?: string;
  cardId?: string;
  delta?: number;
};

export function useBoardRealtime({
  boardId,
  currentUserId,
  onBoardEvent,
}: {
  boardId: string;
  currentUserId: string;
  onBoardEvent: () => void;
}) {
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [connected, setConnected] = useState(false);
  const eventHandler = useRef(onBoardEvent);
  const refreshTimer = useRef<number | null>(null);

  useEffect(() => {
    eventHandler.current = onBoardEvent;
  }, [onBoardEvent]);

  useEffect(() => {
    const connection = realtimeConnection();
    if (!connection) return;

    let cancelled = false;
    let socket: Socket | null = null;

    async function ticket() {
      const response = await fetch(`/api/realtime/ticket?boardId=${boardId}`);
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
        // After a deploy/reconnect, refresh once so events missed while the
        // socket was offline are reflected in the board.
        if (connectedOnce) eventHandler.current();
        connectedOnce = true;
      });
      socket.on("disconnect", () => setConnected(false));
      socket.on("presence", (users: PresenceUser[]) => {
        if (!cancelled) setPresence(users);
      });
      socket.on("board-event", (event: BoardEvent) => {
        if (cancelled) return;

        if (event.kind === "comment" && event.cardId) {
          window.dispatchEvent(
            new CustomEvent("orbitask:board-comment", { detail: event }),
          );
          return;
        }

        const actors = event.actorIds?.length
          ? event.actorIds
          : [event.actorId];
        if (actors.every((actorId) => actorId === currentUserId)) return;
        if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
        refreshTimer.current = window.setTimeout(() => {
          eventHandler.current();
        }, 140);
      });
    } catch {
      // The board still works without realtime.
    }

    return () => {
      cancelled = true;
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
      socket?.disconnect();
      socket = null;
    };
  }, [boardId, currentUserId]);

  return { presence, connected };
}

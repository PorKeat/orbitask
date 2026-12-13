import "dotenv/config";

import { createServer } from "node:http";
import { Client, Pool } from "pg";
import { jwtVerify } from "jose";
import { Server } from "socket.io";

const port = Number(process.env.REALTIME_PORT ?? 3001);
const secret = process.env.REALTIME_TICKET_SECRET;
const databaseUrl = process.env.DATABASE_URL;

if (!secret || !databaseUrl) {
  console.error("REALTIME_TICKET_SECRET and DATABASE_URL are required.");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });

type PresenceUser = {
  id: string;
  name: string | null;
  image: string | null;
};

const presence = new Map<string, Map<string, PresenceUser>>();

const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("ok");
    return;
  }
  response.writeHead(404);
  response.end();
});

const allowedOrigins = (
  process.env.REALTIME_CORS_ORIGINS ??
  "http://localhost:3000,http://127.0.0.1:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const socketPath = process.env.REALTIME_PATH?.trim() || "/socket.io";

const io = new Server(httpServer, {
  path: socketPath,
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

function broadcastPresence(boardId: string) {
  const sockets = presence.get(boardId);
  if (!sockets) {
    io.to(`board:${boardId}`).emit("presence", []);
    return;
  }
  const unique = new Map<string, PresenceUser>();
  for (const user of sockets.values()) {
    unique.set(user.id, user);
  }
  io.to(`board:${boardId}`).emit("presence", Array.from(unique.values()));
}

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string" || !token) {
      return next(new Error("missing-ticket"));
    }
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    const userId = typeof payload.sub === "string" ? payload.sub : null;
    const boardId = typeof payload.boardId === "string" ? payload.boardId : null;
    if (!userId) return next(new Error("invalid-ticket"));

    if (boardId) {
      const result = await pool.query(
        `SELECT u.id, u.name, u.image
         FROM "User" u
         JOIN "WorkspaceMember" wm ON wm."userId" = u.id
         JOIN "Board" b ON b."workspaceId" = wm."workspaceId"
         WHERE u.id = $1 AND b.id = $2
         LIMIT 1`,
        [userId, boardId],
      );
      if (result.rowCount === 0) return next(new Error("forbidden"));

      socket.data.user = result.rows[0] as PresenceUser;
      socket.data.boardId = boardId;
      return next();
    }

    const result = await pool.query(
      `SELECT id, name, image FROM "User" WHERE id = $1 LIMIT 1`,
      [userId],
    );
    if (result.rowCount === 0) return next(new Error("forbidden"));

    socket.data.user = result.rows[0] as PresenceUser;
    socket.data.userId = userId;
    socket.data.scope = "user";
    return next();
  } catch {
    return next(new Error("unauthorized"));
  }
});

io.on("connection", (socket) => {
  const boardId = socket.data.boardId as string | undefined;
  const user = socket.data.user as PresenceUser;

  if (!boardId) {
    socket.join(`user:${socket.data.userId as string}`);
    return;
  }

  const room = `board:${boardId}`;

  socket.join(room);

  let sockets = presence.get(boardId);
  if (!sockets) {
    sockets = new Map();
    presence.set(boardId, sockets);
  }
  sockets.set(socket.id, user);
  broadcastPresence(boardId);

  socket.on("disconnect", () => {
    presence.get(boardId)?.delete(socket.id);
    broadcastPresence(boardId);
  });
});

type RealtimePayload = {
  boardId?: string;
  workspaceId?: string;
  userId?: string;
  actorId?: string;
  actorIds?: string[];
  at?: number;
  kind?: string;
  cardId?: string;
  delta?: number;
};

type PendingBoardEvent = {
  payload: RealtimePayload;
  timer: ReturnType<typeof setTimeout>;
};

const pendingBoardEvents = new Map<string, PendingBoardEvent>();

async function fanOutBoardEvent(payload: RealtimePayload) {
  const boardId = payload.boardId;
  if (!boardId) return;
  try {
    io.to(`board:${boardId}`).emit("board-event", payload);

    const boardMembers = await pool.query(
      `SELECT b."workspaceId", wm."userId"
       FROM "Board" b
       JOIN "WorkspaceMember" wm ON wm."workspaceId" = b."workspaceId"
       WHERE b.id = $1`,
      [boardId],
    );
    const workspaceId = boardMembers.rows[0]?.workspaceId as
      | string
      | undefined;
    for (const member of boardMembers.rows) {
      io.to(`user:${member.userId}`)
        .except(`board:${boardId}`)
        .emit("workspace-event", {
          ...payload,
          workspaceId,
        });
    }
  } catch (error) {
    console.error("Failed to fan out board event", error);
  }
}

/**
 * Coalesce rapid edits on the same board into one refresh. Comment events are
 * targeted at the open card instead, so they are sent immediately.
 */
function queueBoardEvent(payload: RealtimePayload) {
  const boardId = payload.boardId;
  if (!boardId) return;

  if (payload.kind === "comment") {
    void fanOutBoardEvent(payload);
    return;
  }

  const existing = pendingBoardEvents.get(boardId);
  if (existing) clearTimeout(existing.timer);

  const actorIds = new Set<string>(existing?.payload.actorIds ?? []);
  if (payload.actorId) actorIds.add(payload.actorId);

  const merged: RealtimePayload = {
    ...payload,
    actorIds: [...actorIds],
  };

  const timer = setTimeout(() => {
    pendingBoardEvents.delete(boardId);
    void fanOutBoardEvent(merged);
  }, 120);

  pendingBoardEvents.set(boardId, { payload: merged, timer });
}

async function startListener() {
  const listener = new Client({ connectionString: databaseUrl });
  listener.on("error", (error) => {
    console.error("Realtime listener error", error);
  });
  await listener.connect();
  await listener.query("LISTEN board_events");
  await listener.query("LISTEN workspace_events");
  await listener.query("LISTEN user_events");
  listener.on("end", () => {
    console.warn("Realtime listener disconnected. Reconnecting…");
    setTimeout(() => {
      startListener().catch((error) =>
        console.error("Realtime listener reconnect failed", error),
      );
    }, 1000);
  });
  listener.on("notification", async (message) => {
    if (!message.payload) return;
    try {
      const payload = JSON.parse(message.payload) as RealtimePayload;

      if (message.channel === "workspace_events") {
        if (!payload.workspaceId) return;
        const members = await pool.query(
          `SELECT "userId" FROM "WorkspaceMember" WHERE "workspaceId" = $1`,
          [payload.workspaceId],
        );
        for (const member of members.rows) {
          io.to(`user:${member.userId}`).emit("workspace-event", payload);
        }
        return;
      }

      if (message.channel === "user_events") {
        if (payload.userId) {
          io.to(`user:${payload.userId}`).emit("user-event", payload);
        }
        return;
      }

      if (!payload.boardId) return;
      queueBoardEvent(payload);
    } catch (error) {
      console.error("Bad realtime event payload", error);
    }
  });
  console.log("Listening for board_events");
}

httpServer.listen(port, () => {
  console.log(`Realtime service listening on http://localhost:${port}`);
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("Realtime service shutting down…");
  io.close();
  httpServer.close();
  await pool.end().catch(() => undefined);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

startListener().catch((error) => {
  console.error("Failed to start realtime listener", error);
});

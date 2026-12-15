import "dotenv/config";

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Client, Pool } from "pg";
import { jwtVerify } from "jose";
import { Server } from "socket.io";

const port = Number(process.env.REALTIME_PORT ?? 3001);
const secret = process.env.REALTIME_TICKET_SECRET;
const databaseUrl = process.env.DATABASE_URL;
const instanceId =
  process.env.REALTIME_INSTANCE_ID?.trim() ||
  `${process.env.HOSTNAME || "realtime"}-${randomUUID().slice(0, 8)}`;
const poolMax = Math.max(2, Number(process.env.REALTIME_DB_POOL_MAX ?? 5));

if (!secret || !databaseUrl) {
  console.error("REALTIME_TICKET_SECRET and DATABASE_URL are required.");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl, max: poolMax });

type PresenceUser = {
  id: string;
  name: string | null;
  image: string | null;
};

type PresenceSignal = {
  boardId?: string;
};

let shuttingDown = false;
let listenerConnected = false;
let listenerClient: Client | null = null;
let listenerReconnectTimer: ReturnType<typeof setTimeout> | null = null;

const httpServer = createServer(async (request, response) => {
  const pathname = request.url?.split("?")[0];
  if (pathname === "/health") {
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("ok");
    return;
  }
  if (pathname === "/ready") {
    if (shuttingDown || !listenerConnected) {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "not-ready" }));
      return;
    }
    try {
      await pool.query("SELECT 1");
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "ok" }));
    } catch {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "not-ready" }));
    }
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

async function notifyPresence(boardId: string) {
  await pool.query("SELECT pg_notify('presence_events', $1)", [
    JSON.stringify({ boardId }),
  ]);
}

async function readPresence(boardId: string): Promise<PresenceUser[]> {
  const result = await pool.query<PresenceUser>(
    `SELECT DISTINCT u.id, u.name, u.image
     FROM "RealtimePresence" p
     JOIN "User" u ON u.id = p."userId"
     WHERE p."boardId" = $1
       AND p."updatedAt" > NOW() - INTERVAL '90 seconds'
     ORDER BY u.name NULLS LAST, u.id`,
    [boardId],
  );
  return result.rows;
}

async function broadcastPresence(boardId: string) {
  try {
    const users = await readPresence(boardId);
    io.to(`board:${boardId}`).emit("presence", users);
  } catch (error) {
    console.error("Failed to broadcast presence", error);
  }
}

async function heartbeatPresence() {
  if (shuttingDown) return;
  try {
    await pool.query(
      `UPDATE "RealtimePresence"
       SET "updatedAt" = NOW()
       WHERE "instanceId" = $1`,
      [instanceId],
    );
    const stale = await pool.query<{ boardId: string }>(
      `DELETE FROM "RealtimePresence"
       WHERE "updatedAt" < NOW() - INTERVAL '75 seconds'
       RETURNING "boardId"`,
    );
    const boards = new Set(stale.rows.map((row) => row.boardId));
    for (const boardId of boards) {
      await notifyPresence(boardId);
    }
  } catch (error) {
    console.error("Presence heartbeat failed", error);
  }
}

const heartbeatTimer = setInterval(() => {
  void heartbeatPresence();
}, 20_000);
heartbeatTimer.unref?.();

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
         JOIN "Board" b ON b.id = $2 AND b."archivedAt" IS NULL
         LEFT JOIN "WorkspaceMember" wm
           ON wm."workspaceId" = b."workspaceId" AND wm."userId" = u.id
         LEFT JOIN "BoardMember" bm
           ON bm."boardId" = b.id AND bm."userId" = u.id
         WHERE u.id = $1
           AND (
             b.visibility = 'PUBLIC'
             OR bm.id IS NOT NULL
             OR (
               wm.id IS NOT NULL
               AND (
                 b.visibility = 'WORKSPACE'
                 OR wm.role IN ('OWNER', 'ADMIN')
                 OR b."createdById" = u.id
               )
             )
           )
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

  const registration = pool
    .query(
      `INSERT INTO "RealtimePresence"
         ("socketId", "instanceId", "boardId", "userId", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT ("instanceId", "socketId")
       DO UPDATE SET "updatedAt" = NOW()`,
      [socket.id, instanceId, boardId, user.id],
    )
    .then(async () => {
      await notifyPresence(boardId);
      socket.emit("presence", await readPresence(boardId));
    })
    .catch((error) => {
      console.error("Failed to register presence", error);
    });

  socket.on("disconnect", () => {
    void registration.finally(() =>
      pool
        .query(
          `DELETE FROM "RealtimePresence"
           WHERE "instanceId" = $1 AND "socketId" = $2`,
          [instanceId, socket.id],
        )
        .then(() => notifyPresence(boardId))
        .catch((error) => {
          console.error("Failed to remove presence", error);
        }),
    );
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

function scheduleListenerReconnect() {
  if (shuttingDown || listenerReconnectTimer) return;
  listenerReconnectTimer = setTimeout(() => {
    listenerReconnectTimer = null;
    void connectListener();
  }, 1000);
}

async function startListener() {
  if (shuttingDown) return;
  const listener = new Client({ connectionString: databaseUrl });
  listenerClient = listener;
  listener.on("error", (error) => {
    console.error("Realtime listener error", error);
  });
  await listener.connect();
  await listener.query("LISTEN board_events");
  await listener.query("LISTEN workspace_events");
  await listener.query("LISTEN user_events");
  await listener.query("LISTEN presence_events");
  listenerConnected = true;

  try {
    const staleOwn = await pool.query<{ boardId: string }>(
      `DELETE FROM "RealtimePresence"
       WHERE "instanceId" = $1
       RETURNING "boardId"`,
      [instanceId],
    );
    for (const boardId of new Set(staleOwn.rows.map((row) => row.boardId))) {
      await notifyPresence(boardId);
    }
  } catch (error) {
    console.error("Failed to clear stale presence", error);
  }

  listener.on("end", () => {
    listenerConnected = false;
    if (listenerClient === listener) listenerClient = null;
    if (shuttingDown) return;
    console.warn("Realtime listener disconnected. Reconnecting…");
    scheduleListenerReconnect();
  });
  listener.on("notification", async (message) => {
    if (!message.payload) return;
    try {
      if (message.channel === "presence_events") {
        const signal = JSON.parse(message.payload) as PresenceSignal;
        if (signal.boardId) await broadcastPresence(signal.boardId);
        return;
      }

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
  console.log("Listening for board events and presence");
}

async function connectListener() {
  try {
    await startListener();
  } catch (error) {
    listenerConnected = false;
    console.error("Failed to start realtime listener", error);
    scheduleListenerReconnect();
  }
}

httpServer.listen(port, () => {
  console.log(
    `Realtime service ${instanceId} listening on http://localhost:${port}`,
  );
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("Realtime service shutting down…");
  clearInterval(heartbeatTimer);
  if (listenerReconnectTimer) {
    clearTimeout(listenerReconnectTimer);
    listenerReconnectTimer = null;
  }
  for (const pending of pendingBoardEvents.values()) {
    clearTimeout(pending.timer);
  }
  pendingBoardEvents.clear();

  io.disconnectSockets(true);
  io.close();

  const listener = listenerClient;
  listenerClient = null;
  listenerConnected = false;
  try {
    const rows = await pool.query<{ boardId: string }>(
      `DELETE FROM "RealtimePresence"
       WHERE "instanceId" = $1
       RETURNING "boardId"`,
      [instanceId],
    );
    for (const boardId of new Set(rows.rows.map((row) => row.boardId))) {
      await notifyPresence(boardId);
    }
  } catch (error) {
    console.error("Failed to clear presence on shutdown", error);
  }
  try {
    await listener?.end();
  } catch {
    // Listener is already closed.
  }
  await pool.end().catch(() => undefined);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

void connectListener();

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

const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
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
    if (!userId || !boardId) return next(new Error("invalid-ticket"));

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
  } catch {
    return next(new Error("unauthorized"));
  }
});

io.on("connection", (socket) => {
  const boardId = socket.data.boardId as string;
  const user = socket.data.user as PresenceUser;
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

async function startListener() {
  const listener = new Client({ connectionString: databaseUrl });
  listener.on("error", (error) => {
    console.error("Realtime listener error", error);
  });
  await listener.connect();
  await listener.query("LISTEN board_events");
  listener.on("end", () => {
    console.warn("Realtime listener disconnected. Reconnecting…");
    setTimeout(() => {
      startListener().catch((error) =>
        console.error("Realtime listener reconnect failed", error),
      );
    }, 1000);
  });
  listener.on("notification", (message) => {
    if (!message.payload) return;
    try {
      const payload = JSON.parse(message.payload) as {
        boardId?: string;
        actorId?: string;
        at?: number;
      };
      if (!payload.boardId) return;
      io.to(`board:${payload.boardId}`).emit("board-event", payload);
    } catch (error) {
      console.error("Bad board event payload", error);
    }
  });
  console.log("Listening for board_events");
}

httpServer.listen(port, () => {
  console.log(`Realtime service listening on http://localhost:${port}`);
});

startListener().catch((error) => {
  console.error("Failed to start realtime listener", error);
});

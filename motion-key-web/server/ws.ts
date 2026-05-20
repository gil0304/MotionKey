// Standalone WebSocket + tiny HTTP bridge for PC <-> server live updates.
// Run with: `npm run ws`
//
// Two listeners on the same port:
//   - WebSocket upgrade on   ws://localhost:WS_PORT/?cid=<challengeId>
//   - HTTP POST              http://localhost:WS_PORT/publish    (body = ChallengeEvent JSON)
//
// The Next.js API process publishes events via POST /publish; this server
// fans them out to the right WS client by challengeId.
//
// In production swap this for Redis pub/sub or your message bus.

import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import {
  notifyLocal,
  subscribe,
  type ChallengeEvent,
} from "../lib/websocket";

const port = Number(process.env.WS_PORT ?? 4001);

const readBody = (req: IncomingMessage) =>
  new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

const debug = process.env.WS_DEBUG === "1";

const server = createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/publish") {
    try {
      const body = await readBody(req);
      const event = JSON.parse(body) as ChallengeEvent;
      if (debug) console.log(`[ws] publish ${event.type} ${event.challengeId}`);
      notifyLocal(event);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    } catch (e) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: (e as Error).message }));
    }
    return;
  }
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200).end("ok");
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const challengeId = url.searchParams.get("cid");
  if (!challengeId) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
    bindClient(ws, challengeId);
  });
});

const bindClient = (socket: WebSocket, challengeId: string) => {
  if (debug) console.log(`[ws] connect ${challengeId}`);
  const unsubscribe = subscribe(challengeId, (event) => {
    if (debug) console.log(`[ws] -> ${challengeId}: ${event.type}`);
    if (socket.readyState === socket.OPEN) {
      socket.send(JSON.stringify(event));
    }
  });
  socket.on("close", () => {
    if (debug) console.log(`[ws] disconnect ${challengeId}`);
    unsubscribe();
  });
  socket.on("error", unsubscribe);
};

server.listen(port, () => {
  console.log(`[ws] WebSocket + bridge listening on :${port}`);
  console.log(`     ws://localhost:${port}/?cid=<challengeId>`);
  console.log(`     POST http://localhost:${port}/publish`);
});

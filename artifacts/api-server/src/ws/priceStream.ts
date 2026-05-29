import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage, Server } from "http";
import { logger } from "../lib/logger";

// ── Types ────────────────────────────────────────────────────────────────────
export interface TickPayload {
  type: "price";
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  change: number;
  changePct: number;
  high?: number;
  low?: number;
  volume?: number;
  spread: number;
  source: string;
  ts: number;
}

interface ClientState {
  ws: WebSocket;
  subscribed: Set<string>;
  alive: boolean;
}

// ── State ────────────────────────────────────────────────────────────────────
let wss: WebSocketServer | null = null;
const clients = new Set<ClientState>();
const latestTick = new Map<string, TickPayload>();

// ── Public API ───────────────────────────────────────────────────────────────
export function attachWebSocket(server: Server): WebSocketServer {
  wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws: WebSocket, _req: IncomingMessage) => {
    const state: ClientState = { ws, subscribed: new Set(), alive: true };
    clients.add(state);
    logger.info({ clients: clients.size }, "ws:connect");

    // Send all cached ticks on connect
    for (const [, tick] of latestTick) {
      safeSend(ws, JSON.stringify(tick));
    }

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type: string; symbols?: string[] };
        if (msg.type === "subscribe" && Array.isArray(msg.symbols)) {
          msg.symbols.forEach((s) => {
            state.subscribed.add(s.toUpperCase());
            // Immediately send cached tick if available
            const cached = latestTick.get(s.toUpperCase());
            if (cached) safeSend(ws, JSON.stringify(cached));
          });
        } else if (msg.type === "unsubscribe" && Array.isArray(msg.symbols)) {
          msg.symbols.forEach((s) => state.subscribed.delete(s.toUpperCase()));
        } else if (msg.type === "ping") {
          safeSend(ws, JSON.stringify({ type: "pong", ts: Date.now() }));
        }
      } catch {
        // ignore malformed messages
      }
    });

    ws.on("pong", () => { state.alive = true; });

    ws.on("close", () => {
      clients.delete(state);
      logger.info({ clients: clients.size }, "ws:disconnect");
    });

    ws.on("error", (err) => {
      logger.warn({ err: String(err) }, "ws:error");
      clients.delete(state);
    });
  });

  // Heartbeat: ping every 25s, kill dead connections
  const heartbeat = setInterval(() => {
    for (const state of clients) {
      if (!state.alive) {
        state.ws.terminate();
        clients.delete(state);
        continue;
      }
      state.alive = false;
      state.ws.ping();
    }
  }, 25_000);

  wss.on("close", () => clearInterval(heartbeat));

  logger.info("ws:server_attached");
  return wss;
}

/** Broadcast a tick to all subscribed clients */
export function broadcastTick(tick: TickPayload): void {
  latestTick.set(tick.symbol, tick);
  const msg = JSON.stringify(tick);
  for (const state of clients) {
    // Send if client subscribed to this symbol OR subscribed to "*"
    if (state.subscribed.has(tick.symbol) || state.subscribed.has("*") || state.subscribed.size === 0) {
      safeSend(state.ws, msg);
    }
  }
}

/** Get count of connected WebSocket clients */
export function getClientCount(): number {
  return clients.size;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function safeSend(ws: WebSocket, data: string): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(data, (err) => {
      if (err) logger.debug({ err: String(err) }, "ws:send_error");
    });
  }
}

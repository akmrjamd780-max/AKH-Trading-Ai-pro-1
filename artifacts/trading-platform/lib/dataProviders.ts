import { Candle, MarketSymbol, Timeframe } from "./types";
import { generateCandles } from "./mockData";

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE as string | undefined) ?? "/api";
const WS_BASE = (process.env.EXPO_PUBLIC_WS_BASE as string | undefined) ?? "";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CandlePayload {
  symbol: MarketSymbol;
  tf: Timeframe;
  source: "binance" | "instaforex" | "yahoo" | "stale" | "cache" | "mock";
  candles: Candle[];
  fetchedAt: number;
}

export interface QuotePayload {
  symbol: MarketSymbol;
  price: number;
  bid: number;
  ask: number;
  change: number;
  changePct: number;
  high?: number;
  low?: number;
  volume?: number;
  spread?: number;
  ts: number;
  source: "binance" | "instaforex" | "yahoo" | "mock";
  stale?: boolean;
}

// ── Cache ─────────────────────────────────────────────────────────────────────

const memCache = new Map<string, CandlePayload>();
const quoteCache = new Map<string, QuotePayload>();

const CANDLE_TTL_MS: Record<Timeframe, number> = {
  M1: 12_000, M3: 15_000, M5: 25_000, M10: 35_000, M15: 50_000, M20: 60_000, M30: 100_000, M45: 120_000,
  H1: 240_000, H2: 350_000, H4: 500_000, D1: 1_800_000, W1: 3_600_000, MN: 7_200_000,
};

// ── URL helpers ───────────────────────────────────────────────────────────────

function buildUrl(path: string): string {
  if (path.startsWith("http")) return path;
  const domain = process.env.EXPO_PUBLIC_DOMAIN as string | undefined;
  if (domain && !API_BASE.startsWith("http")) {
    return `https://${domain}${API_BASE}${path}`;
  }
  return `${API_BASE}${path}`;
}

function buildWsUrl(): string {
  if (WS_BASE) return WS_BASE;
  const domain = process.env.EXPO_PUBLIC_DOMAIN as string | undefined;
  if (domain) return `wss://${domain}/ws`;
  return "ws://localhost/ws";
}

// ── Candles ───────────────────────────────────────────────────────────────────

export async function fetchCandles(symbol: MarketSymbol, tf: Timeframe): Promise<CandlePayload> {
  const key = `${symbol}:${tf}`;
  const hit = memCache.get(key);
  const ttl = CANDLE_TTL_MS[tf];
  if (hit && Date.now() - hit.fetchedAt < ttl) return hit;

  try {
    const url = buildUrl(`/candles?symbol=${symbol}&tf=${tf}`);
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 12_000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(timeout);
    if (!r.ok) throw new Error(`http:${r.status}`);
    const j = await r.json() as { candles?: Candle[]; source?: string };
    if (!j?.candles || !Array.isArray(j.candles) || j.candles.length < 5) throw new Error("empty");
    const payload: CandlePayload = {
      symbol, tf,
      source: (j.source ?? "instaforex") as CandlePayload["source"],
      candles: j.candles,
      fetchedAt: Date.now(),
    };
    memCache.set(key, payload);
    return payload;
  } catch {
    // Serve stale cache if available
    if (hit) return { ...hit, source: "stale" };
    // Last resort: deterministic mock
    const candles = generateCandles(symbol, tf, 240);
    const payload: CandlePayload = { symbol, tf, source: "mock", candles, fetchedAt: Date.now() };
    memCache.set(key, payload);
    return payload;
  }
}

// ── Quotes ────────────────────────────────────────────────────────────────────

export async function fetchQuote(symbol: MarketSymbol): Promise<QuotePayload | null> {
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.ts < 6_000) return cached;

  try {
    const url = buildUrl(`/quote?symbol=${symbol}`);
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 6_000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(timeout);
    if (!r.ok) throw new Error(`http:${r.status}`);
    const j = await r.json() as QuotePayload;
    if (!j?.price) throw new Error("no_price");
    const payload: QuotePayload = { ...j, symbol, ts: j.ts ?? Date.now() };
    quoteCache.set(symbol, payload);
    return payload;
  } catch {
    return cached ?? null;
  }
}

// ── Batch Quotes ──────────────────────────────────────────────────────────────

export async function fetchQuotes(symbols: MarketSymbol[]): Promise<Map<MarketSymbol, QuotePayload>> {
  const result = new Map<MarketSymbol, QuotePayload>();
  try {
    const url = buildUrl(`/quotes?symbols=${symbols.join(",")}`);
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 10_000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(timeout);
    if (!r.ok) throw new Error(`http:${r.status}`);
    const j = await r.json() as Record<string, QuotePayload>;
    for (const [sym, q] of Object.entries(j)) {
      if (q?.price) {
        const payload: QuotePayload = { ...q, symbol: sym as MarketSymbol, ts: q.ts ?? Date.now() };
        quoteCache.set(sym, payload);
        result.set(sym as MarketSymbol, payload);
      }
    }
  } catch {
    // Fall back to individual cached values
    for (const sym of symbols) {
      const c = quoteCache.get(sym);
      if (c) result.set(sym, c);
    }
  }
  return result;
}

// ── WebSocket Live Streaming ──────────────────────────────────────────────────

type PriceListener = (q: QuotePayload) => void;

interface WsState {
  ws: WebSocket | null;
  subscribed: Set<MarketSymbol>;
  listeners: Map<MarketSymbol, Set<PriceListener>>;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  reconnectAttempts: number;
  alive: boolean;
}

const wsState: WsState = {
  ws: null,
  subscribed: new Set(),
  listeners: new Map(),
  reconnectTimer: null,
  reconnectAttempts: 0,
  alive: false,
};

function connectWebSocket(): void {
  if (wsState.ws && (wsState.ws.readyState === WebSocket.CONNECTING || wsState.ws.readyState === WebSocket.OPEN)) {
    return;
  }

  try {
    const url = buildWsUrl();
    const ws = new WebSocket(url);
    wsState.ws = ws;
    wsState.alive = false;

    ws.onopen = () => {
      wsState.alive = true;
      wsState.reconnectAttempts = 0;
      // Resubscribe to all symbols
      if (wsState.subscribed.size > 0) {
        ws.send(JSON.stringify({ type: "subscribe", symbols: Array.from(wsState.subscribed) }));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string);
        if (msg.type === "price" && msg.symbol) {
          const q: QuotePayload = {
            symbol: msg.symbol as MarketSymbol,
            price: msg.price, bid: msg.bid ?? msg.price, ask: msg.ask ?? msg.price,
            change: msg.change ?? 0, changePct: msg.changePct ?? 0,
            high: msg.high, low: msg.low, spread: msg.spread,
            ts: msg.ts ?? Date.now(),
            source: (msg.source ?? "instaforex") as QuotePayload["source"],
          };
          quoteCache.set(msg.symbol, q);
          wsState.listeners.get(msg.symbol as MarketSymbol)?.forEach((fn) => fn(q));
        } else if (msg.type === "pong") {
          wsState.alive = true;
        }
      } catch { /* ignore malformed */ }
    };

    ws.onerror = () => { wsState.alive = false; };

    ws.onclose = () => {
      wsState.ws = null;
      wsState.alive = false;
      scheduleReconnect();
    };
  } catch {
    scheduleReconnect();
  }
}

function scheduleReconnect(): void {
  if (wsState.reconnectTimer) return;
  const delay = Math.min(30_000, 1_000 * Math.pow(2, Math.min(wsState.reconnectAttempts, 5)));
  wsState.reconnectAttempts++;
  wsState.reconnectTimer = setTimeout(() => {
    wsState.reconnectTimer = null;
    if (wsState.subscribed.size > 0) connectWebSocket();
  }, delay);
}

// Polling fallback timer (for when WS is not available)
const pollTimers = new Map<MarketSymbol, ReturnType<typeof setInterval>>();

export function subscribeLivePrice(symbol: MarketSymbol, cb: PriceListener): () => void {
  // Register listener
  if (!wsState.listeners.has(symbol)) wsState.listeners.set(symbol, new Set());
  wsState.listeners.get(symbol)!.add(cb);
  wsState.subscribed.add(symbol);

  // Try WebSocket first
  if (!wsState.ws || wsState.ws.readyState === WebSocket.CLOSED) {
    connectWebSocket();
  } else if (wsState.ws.readyState === WebSocket.OPEN) {
    wsState.ws.send(JSON.stringify({ type: "subscribe", symbols: [symbol] }));
  }

  // Also run polling fallback (every 4s) — handles native environments where WS may fail
  if (!pollTimers.has(symbol)) {
    const timer = setInterval(async () => {
      const q = await fetchQuote(symbol);
      if (q) wsState.listeners.get(symbol)?.forEach((fn) => fn(q));
    }, 4_000);
    pollTimers.set(symbol, timer);
  }

  // Immediately deliver cached quote if available
  const cached = quoteCache.get(symbol);
  if (cached) setTimeout(() => cb(cached), 0);

  return () => {
    wsState.listeners.get(symbol)?.delete(cb);
    if (!wsState.listeners.get(symbol)?.size) {
      wsState.listeners.delete(symbol);
      wsState.subscribed.delete(symbol);
      const t = pollTimers.get(symbol);
      if (t) { clearInterval(t); pollTimers.delete(symbol); }
      if (wsState.ws?.readyState === WebSocket.OPEN) {
        wsState.ws.send(JSON.stringify({ type: "unsubscribe", symbols: [symbol] }));
      }
    }
  };
}

// ── SSE fallback (web only) ───────────────────────────────────────────────────
// Kept for browser environments where SSE may be preferred
const sseConnections = new Map<MarketSymbol, EventSource | null>();

export function subscribeSSE(symbol: MarketSymbol, cb: PriceListener): () => void {
  if (typeof EventSource === "undefined") return subscribeLivePrice(symbol, cb);

  if (!wsState.listeners.has(symbol)) wsState.listeners.set(symbol, new Set());
  wsState.listeners.get(symbol)!.add(cb);

  if (!sseConnections.has(symbol)) {
    try {
      const url = buildUrl(`/stream?symbol=${symbol}`);
      const es = new EventSource(url);
      sseConnections.set(symbol, es);
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "price") {
            const q: QuotePayload = {
              symbol: msg.symbol as MarketSymbol,
              price: msg.price, bid: msg.bid ?? msg.price, ask: msg.ask ?? msg.price,
              change: msg.change ?? 0, changePct: msg.changePct ?? 0,
              ts: msg.ts ?? Date.now(),
              source: (msg.source ?? "instaforex") as QuotePayload["source"],
            };
            quoteCache.set(symbol, q);
            wsState.listeners.get(symbol)?.forEach((fn) => fn(q));
          }
        } catch { /* ignore */ }
      };
      es.onerror = () => { sseConnections.delete(symbol); };
    } catch {
      sseConnections.set(symbol, null);
    }
  }

  return () => {
    wsState.listeners.get(symbol)?.delete(cb);
    if (!wsState.listeners.get(symbol)?.size) {
      wsState.listeners.delete(symbol);
      const es = sseConnections.get(symbol);
      if (es) { try { es.close(); } catch { /* ignore */ } }
      sseConnections.delete(symbol);
    }
  };
}

// ── Cache management ──────────────────────────────────────────────────────────

export function clearDataCache(): void {
  memCache.clear();
  quoteCache.clear();
}

export function getConnectionStatus(): "connected" | "connecting" | "disconnected" {
  if (!wsState.ws) return "disconnected";
  if (wsState.ws.readyState === WebSocket.OPEN) return "connected";
  if (wsState.ws.readyState === WebSocket.CONNECTING) return "connecting";
  return "disconnected";
}

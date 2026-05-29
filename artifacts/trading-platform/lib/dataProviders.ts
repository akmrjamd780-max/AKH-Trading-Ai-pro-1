import { Candle, MarketSymbol, Timeframe } from "./types";
import { generateCandles } from "./mockData";

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE as string | undefined) ?? "/api";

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
  ts: number;
  source: "binance" | "instaforex" | "yahoo" | "mock";
  stale?: boolean;
}

const memCache = new Map<string, CandlePayload>();
const quoteCache = new Map<string, QuotePayload>();

const TTL_MS: Record<Timeframe, number> = {
  M1: 12_000, M5: 25_000, M15: 50_000, M30: 100_000,
  H1: 240_000, H4: 500_000, D1: 1_800_000, W1: 3_600_000,
};

function buildUrl(path: string): string {
  if (path.startsWith("http")) return path;
  const dev = process.env.EXPO_PUBLIC_DOMAIN as string | undefined;
  if (dev && !API_BASE.startsWith("http")) return `https://${dev}${API_BASE}${path}`;
  return `${API_BASE}${path}`;
}

export async function fetchCandles(symbol: MarketSymbol, tf: Timeframe): Promise<CandlePayload> {
  const key = `${symbol}:${tf}`;
  const hit = memCache.get(key);
  const ttl = TTL_MS[tf];
  if (hit && Date.now() - hit.fetchedAt < ttl) return hit;

  try {
    const url = buildUrl(`/candles?symbol=${symbol}&tf=${tf}`);
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 10000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) throw new Error(`status:${r.status}`);
    const j = await r.json();
    if (!j?.candles || !Array.isArray(j.candles) || j.candles.length < 5) throw new Error("empty");
    const payload: CandlePayload = {
      symbol, tf,
      source: j.source ?? "yahoo",
      candles: j.candles as Candle[],
      fetchedAt: Date.now(),
    };
    memCache.set(key, payload);
    return payload;
  } catch {
    if (hit) return hit;
    const candles = generateCandles(symbol, tf, 240);
    const payload: CandlePayload = { symbol, tf, source: "mock", candles, fetchedAt: Date.now() };
    memCache.set(key, payload);
    return payload;
  }
}

export async function fetchQuote(symbol: MarketSymbol): Promise<QuotePayload | null> {
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.ts < 4000) return cached;
  try {
    const url = buildUrl(`/quote?symbol=${symbol}`);
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) throw new Error(`status:${r.status}`);
    const j = await r.json() as QuotePayload;
    quoteCache.set(symbol, j);
    return j;
  } catch {
    return cached ?? null;
  }
}

// Live price subscription via SSE
type PriceListener = (q: QuotePayload) => void;
const listeners = new Map<MarketSymbol, Set<PriceListener>>();
const sseConnections = new Map<MarketSymbol, EventSource | null>();

export function subscribeLivePrice(symbol: MarketSymbol, cb: PriceListener): () => void {
  if (!listeners.has(symbol)) listeners.set(symbol, new Set());
  listeners.get(symbol)!.add(cb);

  // Open SSE connection if not already
  if (!sseConnections.has(symbol)) {
    try {
      const url = buildUrl(`/stream?symbol=${symbol}`);
      // EventSource only works in browser/web environments
      // For native, we use polling fallback
      if (typeof EventSource !== "undefined") {
        const es = new EventSource(url);
        sseConnections.set(symbol, es);
        es.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === "price") {
              const q: QuotePayload = {
                symbol: msg.symbol,
                price: msg.price,
                bid: msg.bid ?? msg.price,
                ask: msg.ask ?? msg.price,
                change: msg.change ?? 0,
                changePct: msg.changePct ?? 0,
                ts: msg.ts,
                source: msg.source ?? "instaforex",
              };
              quoteCache.set(symbol, q);
              listeners.get(symbol)?.forEach((fn) => fn(q));
            }
          } catch { /* ignore */ }
        };
        es.onerror = () => { sseConnections.delete(symbol); };
      } else {
        sseConnections.set(symbol, null);
        // Native polling fallback — caller uses setInterval + fetchQuote
      }
    } catch {
      sseConnections.set(symbol, null);
    }
  }

  return () => {
    listeners.get(symbol)?.delete(cb);
    if (!listeners.get(symbol)?.size) {
      const es = sseConnections.get(symbol);
      if (es) { try { es.close(); } catch { /* ignore */ } }
      sseConnections.delete(symbol);
      listeners.delete(symbol);
    }
  };
}

export function clearDataCache(): void {
  memCache.clear();
  quoteCache.clear();
}

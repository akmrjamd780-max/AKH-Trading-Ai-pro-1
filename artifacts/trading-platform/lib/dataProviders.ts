import { Candle, MarketSymbol, Timeframe } from "./types";
import { generateCandles } from "./mockData";

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE as string | undefined) ?? "/api";

export interface CandlePayload {
  symbol: MarketSymbol;
  tf: Timeframe;
  source: "binance" | "yahoo" | "stale" | "cache" | "mock";
  candles: Candle[];
  fetchedAt: number;
}

export interface QuotePayload {
  symbol: MarketSymbol;
  price: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  volume: number;
  ts: number;
  source: "binance" | "yahoo" | "mock";
}

const memCache = new Map<string, CandlePayload>();
const TTL_MS: Record<Timeframe, number> = {
  M1: 15_000, M5: 30_000, M15: 60_000, M30: 120_000,
  H1: 300_000, H4: 600_000, D1: 1_800_000, W1: 3_600_000,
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
    const to = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) throw new Error(`status:${r.status}`);
    const j = await r.json();
    if (!j?.candles || !Array.isArray(j.candles) || j.candles.length < 5) throw new Error("empty");
    const payload: CandlePayload = {
      symbol, tf,
      source: j.source ?? "yahoo",
      candles: j.candles,
      fetchedAt: Date.now(),
    };
    memCache.set(key, payload);
    return payload;
  } catch {
    if (hit) return hit;
    // Fallback to deterministic mock
    const candles = generateCandles(symbol, tf, 240);
    const payload: CandlePayload = { symbol, tf, source: "mock", candles, fetchedAt: Date.now() };
    memCache.set(key, payload);
    return payload;
  }
}

export async function fetchQuote(symbol: MarketSymbol): Promise<QuotePayload | null> {
  try {
    const url = buildUrl(`/quote?symbol=${symbol}`);
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) throw new Error(`status:${r.status}`);
    return await r.json();
  } catch {
    return null;
  }
}

export function clearDataCache(): void { memCache.clear(); }

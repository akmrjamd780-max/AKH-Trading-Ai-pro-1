import { Router, type IRouter, type Request, type Response } from "express";
import { broadcastTick, type TickPayload } from "../ws/priceStream";

const router: IRouter = Router();

// ── Symbol Maps ───────────────────────────────────────────────────────────────
// InstaForex is the PRIMARY source for ALL non-crypto symbols
const INSTAFOREX_MAP: Record<string, string> = {
  EURUSD: "EURUSD", GBPUSD: "GBPUSD", USDJPY: "USDJPY", USDCHF: "USDCHF",
  AUDUSD: "AUDUSD", NZDUSD: "NZDUSD", USDCAD: "USDCAD", EURJPY: "EURJPY",
  GBPJPY: "GBPJPY", EURGBP: "EURGBP", GBPCHF: "GBPCHF", EURCHF: "EURCHF",
  XAUUSD: "XAUUSD", XAGUSD: "XAGUSD", WTI: "USOIL", USOIL: "USOIL",
  BRENT: "UKOIL", US30: "US30", NAS100: "NAS100", SPX500: "SPX500",
  GER40: "DAX", UK100: "FTSE", JPN225: "NIKKEI",
};

// Binance is for crypto only
const BINANCE_MAP: Record<string, string> = {
  BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT", SOLUSD: "SOLUSDT",
  BNBUSD: "BNBUSDT", ADAUSD: "ADAUSDT", XRPUSD: "XRPUSDT",
};

// Yahoo Finance as universal fallback
const YAHOO_MAP: Record<string, string> = {
  EURUSD: "EURUSD=X", GBPUSD: "GBPUSD=X", USDJPY: "USDJPY=X",
  USDCHF: "USDCHF=X", AUDUSD: "AUDUSD=X", NZDUSD: "NZDUSD=X",
  USDCAD: "USDCAD=X", EURJPY: "EURJPY=X", GBPJPY: "GBPJPY=X",
  EURGBP: "EURGBP=X", XAUUSD: "GC=F", XAGUSD: "SI=F",
  WTI: "CL=F", BRENT: "BZ=F", USOIL: "CL=F",
  NAS100: "^NDX", US30: "^DJI", SPX500: "^GSPC",
  GER40: "^GDAXI", UK100: "^FTSE", JPN225: "^N225",
  BTCUSD: "BTC-USD", ETHUSD: "ETH-USD", SOLUSD: "SOL-USD",
};

// InstaForex period codes (minutes)
const TF_TO_INSTAFOREX: Record<string, number> = {
  M1: 1, M5: 5, M15: 15, M30: 30, H1: 60, H4: 240, D1: 1440, W1: 10080,
};

const TF_TO_BINANCE: Record<string, string> = {
  M1: "1m", M5: "5m", M15: "15m", M30: "30m",
  H1: "1h", H4: "4h", D1: "1d", W1: "1w",
};

const TF_TO_YAHOO: Record<string, { interval: string; range: string }> = {
  M1: { interval: "1m", range: "5d" }, M5: { interval: "5m", range: "5d" },
  M15: { interval: "15m", range: "5d" }, M30: { interval: "30m", range: "1mo" },
  H1: { interval: "60m", range: "3mo" }, H4: { interval: "60m", range: "3mo" },
  D1: { interval: "1d", range: "2y" }, W1: { interval: "1wk", range: "5y" },
};

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };

// ── InstaForex Fetchers ───────────────────────────────────────────────────────

async function fetchInstaForexCandles(symbol: string, tf: string, count = 300): Promise<Candle[]> {
  const ifSym = INSTAFOREX_MAP[symbol];
  if (!ifSym) throw new Error(`instaforex:unmapped:${symbol}`);
  const period = TF_TO_INSTAFOREX[tf] ?? 60;

  const url = `https://www.instaforex.com/app/api/chart_data.php?pair=${ifSym}&period=${period}&count=${count}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; Sahm/2.0; Trading Platform)",
      "Accept": "application/json, text/plain, */*",
      "Referer": "https://www.instaforex.com/",
      "Origin": "https://www.instaforex.com",
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) throw new Error(`instaforex:http:${res.status}`);
  const text = await res.text();
  if (!text || text.length < 10) throw new Error("instaforex:empty_body");

  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("instaforex:parse_fail"); }

  const rows: any[] = Array.isArray(data) ? (data as any[])
    : (data as any)?.data ?? (data as any)?.candles ?? (data as any)?.bars
    ?? (data as any)?.result ?? [];

  if (!rows.length) throw new Error("instaforex:zero_rows");

  const candles: Candle[] = rows
    .map((r: any) => {
      const time = Number(r.time ?? r.t ?? r[0] ?? 0) * (r.time < 1e12 ? 1000 : 1);
      return {
        time,
        open: Number(r.open ?? r.o ?? r[1] ?? 0),
        high: Number(r.high ?? r.h ?? r[2] ?? 0),
        low: Number(r.low ?? r.l ?? r[3] ?? 0),
        close: Number(r.close ?? r.c ?? r[4] ?? 0),
        volume: Number(r.volume ?? r.v ?? r[5] ?? 0),
      };
    })
    .filter((c) => c.time > 0 && c.open > 0 && c.high >= c.low && c.close > 0);

  if (candles.length < 10) throw new Error(`instaforex:too_few:${candles.length}`);
  return candles;
}

/**
 * Derive a live quote from the last M1 candle via InstaForex chart_data.php.
 * This is more reliable than the /quotes API which is not publicly available.
 */
async function fetchInstaForexQuote(symbol: string): Promise<{ bid: number; ask: number; price: number; high?: number; low?: number } | null> {
  const ifSym = INSTAFOREX_MAP[symbol];
  if (!ifSym) return null;

  // Use M1 chart data (period=1) — same endpoint we use for candles, proven to work
  try {
    const url = `https://www.instaforex.com/app/api/chart_data.php?pair=${ifSym}&period=1&count=5`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Sahm/2.0; Trading Platform)",
        "Accept": "application/json, text/plain, */*",
        "Referer": "https://www.instaforex.com/",
        "Origin": "https://www.instaforex.com",
      },
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) throw new Error(`iq_chart:${res.status}`);
    const text = await res.text();
    if (!text || text.length < 10) throw new Error("iq_chart:empty");
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new Error("iq_chart:parse"); }

    const rows: any[] = Array.isArray(data) ? (data as any[])
      : (data as any)?.data ?? (data as any)?.candles ?? (data as any)?.bars ?? (data as any)?.result ?? [];
    if (!rows.length) throw new Error("iq_chart:zero_rows");

    const last = rows[rows.length - 1] as any;
    const close = Number(last.close ?? last.c ?? last[4] ?? 0);
    const high = Number(last.high ?? last.h ?? last[2] ?? 0) || undefined;
    const low  = Number(last.low  ?? last.l ?? last[3] ?? 0) || undefined;
    if (!close) throw new Error("iq_chart:zero_close");

    // Estimate spread based on instrument type
    const isYen   = ifSym.includes("JPY");
    const isMetal = symbol === "XAUUSD" || symbol === "XAGUSD";
    const isEnergy = symbol === "WTI" || symbol === "USOIL" || symbol === "BRENT";
    const spreadPct = isMetal ? 0.00025 : isEnergy ? 0.0003 : isYen ? 0.00008 : 0.00010;
    const halfSpread = close * spreadPct;
    return { bid: close - halfSpread, ask: close + halfSpread, price: close, high, low };
  } catch {
    return null;
  }
}

// ── Binance Fetchers ──────────────────────────────────────────────────────────

async function fetchBinanceCandles(symbol: string, tf: string): Promise<Candle[]> {
  const bsym = BINANCE_MAP[symbol];
  if (!bsym) throw new Error(`binance:unmapped:${symbol}`);
  const intv = TF_TO_BINANCE[tf] ?? "1h";
  const url = `https://api.binance.com/api/v3/klines?symbol=${bsym}&interval=${intv}&limit=500`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`binance:http:${res.status}`);
  const arr = await res.json() as any[];
  return arr.map((k) => ({
    time: Number(k[0]),
    open: parseFloat(k[1]), high: parseFloat(k[2]),
    low: parseFloat(k[3]), close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
  }));
}

async function fetchBinanceQuote(symbol: string): Promise<{ bid: number; ask: number; price: number } | null> {
  const bsym = BINANCE_MAP[symbol];
  if (!bsym) return null;
  try {
    const res = await fetch(`https://api.binance.com/api/v3/ticker/bookTicker?symbol=${bsym}`, {
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) throw new Error(`binance:bk:${res.status}`);
    const d: any = await res.json();
    const bid = parseFloat(d.bidPrice ?? 0), ask = parseFloat(d.askPrice ?? 0);
    if (!bid && !ask) throw new Error("binance:zero");
    return { bid, ask, price: (bid + ask) / 2 };
  } catch { return null; }
}

// ── Yahoo Finance Fallback ────────────────────────────────────────────────────

async function fetchYahooCandles(symbol: string, tf: string): Promise<Candle[]> {
  const ysym = YAHOO_MAP[symbol];
  if (!ysym) throw new Error(`yahoo:unmapped:${symbol}`);
  const conf = TF_TO_YAHOO[tf] ?? TF_TO_YAHOO["H1"]!;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ysym)}?interval=${conf.interval}&range=${conf.range}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Sahm/2.0)" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`yahoo:http:${res.status}`);
  const j: any = await res.json();
  const r = j?.chart?.result?.[0];
  if (!r) throw new Error("yahoo:no_result");
  const ts: number[] = r.timestamp ?? [];
  const q = r.indicators?.quote?.[0] ?? {};
  const out: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i], v = q.volume?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    out.push({ time: ts[i]! * 1000, open: o, high: h, low: l, close: c, volume: v ?? 0 });
  }
  return tf === "H4" ? resampleCandles(out, 4) : out;
}

async function fetchYahooQuote(symbol: string): Promise<{ bid: number; ask: number; price: number; high?: number; low?: number } | null> {
  const ysym = YAHOO_MAP[symbol];
  if (!ysym) return null;
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ysym)}?interval=1m&range=1d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Sahm/2.0)" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`yq:${res.status}`);
    const j: any = await res.json();
    const r = j?.chart?.result?.[0];
    const meta = r?.meta;
    if (!meta) throw new Error("yq:no_meta");
    const price = meta.regularMarketPrice ?? meta.previousClose ?? 0;
    if (!price) throw new Error("yq:zero");
    const spread = price * 0.0002;
    return {
      bid: price - spread, ask: price + spread, price,
      high: meta.regularMarketDayHigh,
      low: meta.regularMarketDayLow,
    };
  } catch { return null; }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function resampleCandles(candles: Candle[], factor: number): Candle[] {
  if (factor <= 1) return candles;
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i += factor) {
    const slice = candles.slice(i, i + factor);
    if (!slice.length) continue;
    const o = slice[0]!.open, c = slice[slice.length - 1]!.close;
    let h = -Infinity, l = Infinity, v = 0;
    for (const s of slice) { if (s.high > h) h = s.high; if (s.low < l) l = s.low; v += s.volume; }
    out.push({ time: slice[0]!.time, open: o, high: h, low: l, close: c, volume: v });
  }
  return out;
}

function dedupeCandles(candles: Candle[]): Candle[] {
  const seen = new Set<number>();
  return candles
    .filter((c) => { if (seen.has(c.time)) return false; seen.add(c.time); return true; })
    .sort((a, b) => a.time - b.time);
}

// ── Cache Layer ───────────────────────────────────────────────────────────────

const candleCache = new Map<string, { at: number; data: Candle[]; source: string }>();
const quoteCache = new Map<string, { at: number; bid: number; ask: number; price: number; change: number; changePct: number; high?: number; low?: number; source: string }>();

const CANDLE_TTL_MS: Record<string, number> = {
  M1: 12_000, M5: 25_000, M15: 50_000, M30: 100_000,
  H1: 240_000, H4: 500_000, D1: 1_800_000, W1: 3_600_000,
};

const QUOTE_TTL_MS = 8_000; // live quotes cached 8s

// ── Price streaming loop ──────────────────────────────────────────────────────
// Streams live quotes and broadcasts via WebSocket every 2s
const STREAM_SYMBOLS = Object.keys(INSTAFOREX_MAP).concat(Object.keys(BINANCE_MAP));
let streamTimer: ReturnType<typeof setInterval> | null = null;
const prevPrices = new Map<string, number>();

async function refreshLiveQuote(symbol: string): Promise<void> {
  try {
    let q: { bid: number; ask: number; price: number; high?: number; low?: number } | null = null;
    let source = "unknown";

    if (BINANCE_MAP[symbol]) {
      q = await fetchBinanceQuote(symbol);
      if (q) source = "binance";
    }
    if (!q && INSTAFOREX_MAP[symbol]) {
      q = await fetchInstaForexQuote(symbol);
      if (q) source = "instaforex";
    }
    if (!q) {
      q = await fetchYahooQuote(symbol);
      if (q) source = "yahoo";
    }

    if (!q) return;

    const prev = prevPrices.get(symbol) ?? q.price;
    const change = q.price - prev;
    const changePct = prev !== 0 ? (change / prev) * 100 : 0;

    quoteCache.set(symbol, {
      at: Date.now(),
      bid: q.bid, ask: q.ask, price: q.price,
      change, changePct,
      high: q.high, low: q.low,
      source,
    });

    const tick: TickPayload = {
      type: "price",
      symbol,
      price: q.price, bid: q.bid, ask: q.ask,
      change, changePct,
      high: q.high, low: q.low,
      spread: q.ask - q.bid,
      source,
      ts: Date.now(),
    };

    broadcastTick(tick);
    prevPrices.set(symbol, q.price);
  } catch {
    // silently ignore per-symbol failures
  }
}

// Stagger symbol refreshes to avoid rate limits — refresh all over a 2s window
let streamIndex = 0;
function startPriceStream(): void {
  if (streamTimer) return;
  const BATCH_INTERVAL = Math.max(200, Math.floor(2000 / STREAM_SYMBOLS.length));
  streamTimer = setInterval(async () => {
    const symbol = STREAM_SYMBOLS[streamIndex % STREAM_SYMBOLS.length];
    if (symbol) await refreshLiveQuote(symbol);
    streamIndex++;
  }, BATCH_INTERVAL);
}

startPriceStream();

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /api/candles?symbol=XAUUSD&tf=H1
router.get("/candles", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "").toUpperCase().trim();
  const tf = String(req.query["tf"] ?? "H1").toUpperCase().trim();

  if (!symbol) { res.status(400).json({ error: "symbol_required" }); return; }

  const key = `${symbol}:${tf}`;
  const ttl = CANDLE_TTL_MS[tf] ?? 60_000;
  const hit = candleCache.get(key);

  if (hit && Date.now() - hit.at < ttl) {
    res.json({ symbol, tf, source: "cache", candles: hit.data });
    return;
  }

  let candles: Candle[] | null = null;
  let source = "";
  const errors: string[] = [];

  // Priority 1: InstaForex for forex/metals/indices
  if (!candles && INSTAFOREX_MAP[symbol]) {
    try {
      candles = await fetchInstaForexCandles(symbol, tf);
      source = "instaforex";
    } catch (e) {
      const msg = String(e);
      errors.push(msg);
      req.log.warn({ err: msg, symbol, tf }, "instaforex_candles_fail");
    }
  }

  // Priority 2: Binance for crypto
  if (!candles && BINANCE_MAP[symbol]) {
    try {
      candles = await fetchBinanceCandles(symbol, tf);
      source = "binance";
    } catch (e) {
      const msg = String(e);
      errors.push(msg);
      req.log.warn({ err: msg, symbol, tf }, "binance_candles_fail");
    }
  }

  // Priority 3: Yahoo Finance as universal fallback
  if (!candles) {
    try {
      candles = await fetchYahooCandles(symbol, tf);
      source = "yahoo";
    } catch (e) {
      const msg = String(e);
      errors.push(msg);
      req.log.warn({ err: msg, symbol, tf }, "yahoo_candles_fail");
    }
  }

  if (!candles || candles.length < 5) {
    // Serve stale cache if available
    if (hit) {
      res.json({ symbol, tf, source: "stale", candles: hit.data });
      return;
    }
    res.status(502).json({ error: "data_unavailable", errors });
    return;
  }

  candles = dedupeCandles(candles);
  candleCache.set(key, { at: Date.now(), data: candles, source });
  res.json({ symbol, tf, source, candles });
});

// GET /api/quote?symbol=XAUUSD
router.get("/quote", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "").toUpperCase().trim();
  if (!symbol) { res.status(400).json({ error: "symbol_required" }); return; }

  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.at < QUOTE_TTL_MS) {
    res.json({ symbol, ...cached, stale: false });
    return;
  }

  // Trigger a fresh fetch
  await refreshLiveQuote(symbol);
  const fresh = quoteCache.get(symbol);

  if (fresh) {
    res.json({ symbol, ...fresh, stale: false });
  } else if (cached) {
    res.json({ symbol, ...cached, stale: true });
  } else {
    res.status(502).json({ error: "quote_unavailable" });
  }
});

// GET /api/quotes?symbols=XAUUSD,EURUSD,BTCUSD  (batch)
router.get("/quotes", async (req: Request, res: Response) => {
  const raw = String(req.query["symbols"] ?? "");
  const symbols = raw.split(",").map((s) => s.toUpperCase().trim()).filter(Boolean).slice(0, 20);
  if (!symbols.length) { res.status(400).json({ error: "symbols_required" }); return; }

  await Promise.allSettled(symbols.map((s) => refreshLiveQuote(s)));
  const result: Record<string, unknown> = {};
  for (const sym of symbols) {
    const q = quoteCache.get(sym);
    if (q) result[sym] = { symbol: sym, ...q };
  }
  res.json(result);
});

// GET /api/calendar  — InstaForex economic calendar
router.get("/calendar", async (_req: Request, res: Response) => {
  const cached = candleCache.get("__calendar__");
  if (cached && Date.now() - cached.at < 600_000) {
    res.json(cached.data);
    return;
  }

  try {
    const url = "https://www.instaforex.com/partners/api_forex_calendar.php";
    const r = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Sahm/2.0)",
        "Referer": "https://www.instaforex.com/",
        "Accept": "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`calendar:${r.status}`);
    const data: unknown = await r.json();
    const events = Array.isArray(data) ? data : (data as any)?.data ?? (data as any)?.events ?? [];
    candleCache.set("__calendar__", { at: Date.now(), data: events, source: "instaforex" });
    res.json(events);
  } catch (e) {
    res.status(502).json({ error: "calendar_unavailable", detail: String(e) });
  }
});

// GET /api/stream?symbol=XAUUSD  — SSE fallback for web clients
router.get("/stream", (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "XAUUSD").toUpperCase().trim();
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const send = (payload: unknown) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    if (typeof (res as any).flush === "function") (res as any).flush();
  };

  // Send cached quote immediately
  const cached = quoteCache.get(symbol);
  if (cached) {
    send({ type: "price", symbol, ...cached, ts: Date.now() });
  }

  const timer = setInterval(async () => {
    await refreshLiveQuote(symbol);
    const q = quoteCache.get(symbol);
    if (q) send({ type: "price", symbol, ...q, ts: Date.now() });
  }, 2_000);

  req.on("close", () => clearInterval(timer));
});

// GET /api/health
router.get("/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    ts: Date.now(),
    cache: { candles: candleCache.size, quotes: quoteCache.size },
    stream: { symbols: STREAM_SYMBOLS.length },
  });
});

export default router;

import { Router, type IRouter, type Request, type Response } from "express";

const router: IRouter = Router();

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

const INSTAFOREX_MAP: Record<string, string> = {
  EURUSD: "EURUSD", GBPUSD: "GBPUSD", USDJPY: "USDJPY",
  USDCHF: "USDCHF", AUDUSD: "AUDUSD", NZDUSD: "NZDUSD",
  USDCAD: "USDCAD", EURJPY: "EURJPY", GBPJPY: "GBPJPY",
  EURGBP: "EURGBP", XAUUSD: "XAUUSD", XAGUSD: "XAGUSD",
  WTI: "USOIL", USOIL: "USOIL", US30: "US30",
  NAS100: "NAS100", SPX500: "SPX500",
};

const BINANCE_MAP: Record<string, string> = {
  BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT", SOLUSD: "SOLUSDT",
};

const TF_TO_YAHOO: Record<string, { interval: string; range: string }> = {
  M1: { interval: "1m", range: "5d" }, M5: { interval: "5m", range: "5d" },
  M15: { interval: "15m", range: "5d" }, M30: { interval: "30m", range: "1mo" },
  H1: { interval: "60m", range: "3mo" }, H4: { interval: "60m", range: "3mo" },
  D1: { interval: "1d", range: "2y" }, W1: { interval: "1wk", range: "5y" },
};

const TF_TO_BINANCE: Record<string, string> = {
  M1: "1m", M5: "5m", M15: "15m", M30: "30m",
  H1: "1h", H4: "4h", D1: "1d", W1: "1w",
};

// InstaForex period codes
const TF_TO_INSTAFOREX: Record<string, number> = {
  M1: 1, M5: 5, M15: 15, M30: 30, H1: 60, H4: 240, D1: 1440, W1: 10080,
};

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };

async function fetchInstaForexCandles(symbol: string, tf: string): Promise<Candle[]> {
  const ifSymbol = INSTAFOREX_MAP[symbol];
  if (!ifSymbol) throw new Error(`instaforex:unmapped:${symbol}`);
  const period = TF_TO_INSTAFOREX[tf] ?? 60;
  const count = 300;

  // InstaForex partner chart data API
  const url = `https://www.instaforex.com/app/api/chart_data.php?pair=${ifSymbol}&period=${period}&count=${count}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Sahm/2.0)",
      "Accept": "application/json",
      "Referer": "https://www.instaforex.com/",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`instaforex:${res.status}`);
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { throw new Error("instaforex:parse_error"); }

  // Handle various response formats
  const rows: any[] = Array.isArray(data) ? data : (data?.data ?? data?.candles ?? data?.bars ?? []);
  if (!rows.length) throw new Error("instaforex:empty");

  return rows.map((r: any) => {
    const time = typeof r.time === "number" ? r.time * 1000
      : typeof r.t === "number" ? r.t * 1000
      : typeof r[0] === "number" ? r[0] * 1000 : 0;
    const open = Number(r.open ?? r.o ?? r[1] ?? 0);
    const high = Number(r.high ?? r.h ?? r[2] ?? 0);
    const low = Number(r.low ?? r.l ?? r[3] ?? 0);
    const close = Number(r.close ?? r.c ?? r[4] ?? 0);
    const volume = Number(r.volume ?? r.v ?? r[5] ?? 0);
    return { time, open, high, low, close, volume };
  }).filter(c => c.time > 0 && c.open > 0);
}

async function fetchInstaForexQuote(symbol: string): Promise<{ bid: number; ask: number; price: number } | null> {
  try {
    const ifSymbol = INSTAFOREX_MAP[symbol];
    if (!ifSymbol) return null;
    // Try InstaForex quotes API
    const url = `https://quotes.instaforex.com/api/v1/quotes?symbols=${ifSymbol}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Sahm/2.0)", "Referer": "https://www.instaforex.com/" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`iq:${res.status}`);
    const data: any = await res.json();
    const q = Array.isArray(data) ? data[0] : data?.[ifSymbol] ?? data;
    if (!q) throw new Error("iq:empty");
    const bid = Number(q.bid ?? q.b ?? q.Bid ?? 0);
    const ask = Number(q.ask ?? q.a ?? q.Ask ?? 0);
    if (!bid && !ask) throw new Error("iq:zero");
    return { bid, ask, price: (bid + ask) / 2 };
  } catch {
    return null;
  }
}

async function fetchYahoo(symbol: string, tf: string): Promise<Candle[]> {
  const ysym = YAHOO_MAP[symbol];
  if (!ysym) throw new Error(`unmapped:${symbol}`);
  const conf = TF_TO_YAHOO[tf] ?? TF_TO_YAHOO["H1"]!;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ysym)}?interval=${conf.interval}&range=${conf.range}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Sahm/2.0)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`yahoo:${res.status}`);
  const j: any = await res.json();
  const r = j?.chart?.result?.[0];
  if (!r) throw new Error("yahoo:no_data");
  const ts: number[] = r.timestamp ?? [];
  const q = r.indicators?.quote?.[0] ?? {};
  const out: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i], v = q.volume?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    out.push({ time: ts[i]! * 1000, open: o, high: h, low: l, close: c, volume: v ?? 0 });
  }
  return tf === "H4" ? resample(out, 4) : out;
}

async function fetchBinance(symbol: string, tf: string): Promise<Candle[]> {
  const bsym = BINANCE_MAP[symbol];
  if (!bsym) throw new Error(`unmapped:${symbol}`);
  const intv = TF_TO_BINANCE[tf] ?? "1h";
  const url = `https://api.binance.com/api/v3/klines?symbol=${bsym}&interval=${intv}&limit=500`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`binance:${res.status}`);
  const arr: any[] = await res.json();
  return arr.map((k) => ({
    time: k[0], open: parseFloat(k[1]), high: parseFloat(k[2]),
    low: parseFloat(k[3]), close: parseFloat(k[4]), volume: parseFloat(k[5]),
  }));
}

function resample(candles: Candle[], factor: number): Candle[] {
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

// ---- Cache ----
const cache = new Map<string, { at: number; data: Candle[] }>();
const TTL_MS: Record<string, number> = {
  M1: 12_000, M5: 25_000, M15: 50_000, M30: 100_000,
  H1: 240_000, H4: 500_000, D1: 1_800_000, W1: 3_600_000,
};

// Live price cache (separate, short TTL)
const liveCache = new Map<string, { at: number; price: number; bid: number; ask: number; change: number; changePct: number; source: string }>();

// ---- Candles endpoint ----
router.get("/candles", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "").toUpperCase();
  const tf = String(req.query["tf"] ?? "H1").toUpperCase();
  if (!symbol) { res.status(400).json({ error: "symbol_required" }); return; }
  const key = `${symbol}:${tf}`;
  const ttl = TTL_MS[tf] ?? 60_000;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) {
    res.json({ symbol, tf, source: "cache", candles: hit.data }); return;
  }
  try {
    let candles: Candle[] | null = null;
    let source = "";

    // Priority 1: Binance (crypto)
    if (BINANCE_MAP[symbol]) {
      try {
        candles = await fetchBinance(symbol, tf);
        source = "binance";
      } catch (e) {
        req.log.warn({ err: String(e), symbol }, "binance_failed");
      }
    }
    // Priority 2: InstaForex (forex + metals + indices)
    if (!candles && INSTAFOREX_MAP[symbol]) {
      try {
        candles = await fetchInstaForexCandles(symbol, tf);
        source = "instaforex";
      } catch (e) {
        req.log.warn({ err: String(e), symbol }, "instaforex_failed");
      }
    }
    // Priority 3: Yahoo Finance (universal fallback)
    if (!candles && YAHOO_MAP[symbol]) {
      try {
        candles = await fetchYahoo(symbol, tf);
        source = "yahoo";
      } catch (e) {
        req.log.warn({ err: String(e), symbol }, "yahoo_failed");
      }
    }

    if (!candles || candles.length < 5) {
      if (hit) { res.json({ symbol, tf, source: "stale", candles: hit.data }); return; }
      res.status(404).json({ error: "no_data", symbol }); return;
    }
    cache.set(key, { at: Date.now(), data: candles });
    res.json({ symbol, tf, source, candles });
  } catch (err) {
    req.log.warn({ err: String(err), symbol, tf }, "candles_failed");
    if (hit) { res.json({ symbol, tf, source: "stale", candles: hit.data }); return; }
    res.status(502).json({ error: "fetch_failed" });
  }
});

// ---- Quote endpoint ----
router.get("/quote", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "").toUpperCase();
  if (!symbol) { res.status(400).json({ error: "symbol_required" }); return; }

  const cached = liveCache.get(symbol);
  if (cached && Date.now() - cached.at < 4000) {
    res.json({ symbol, ...cached, ts: Date.now() }); return;
  }

  try {
    // Binance for crypto
    if (BINANCE_MAP[symbol]) {
      const r = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${BINANCE_MAP[symbol]}`,
        { signal: AbortSignal.timeout(4000) });
      const j: any = await r.json();
      const price = parseFloat(j.lastPrice);
      const change = parseFloat(j.priceChange);
      const changePct = parseFloat(j.priceChangePercent);
      liveCache.set(symbol, { at: Date.now(), price, bid: price, ask: price, change, changePct, source: "binance" });
      res.json({ symbol, price, bid: price, ask: price, change, changePct, high: parseFloat(j.highPrice), low: parseFloat(j.lowPrice), volume: parseFloat(j.volume), ts: Date.now(), source: "binance" });
      return;
    }

    // InstaForex for FX/metals/indices
    if (INSTAFOREX_MAP[symbol]) {
      const iq = await fetchInstaForexQuote(symbol);
      if (iq) {
        const prev = cached?.price ?? iq.price;
        const change = iq.price - prev;
        const changePct = prev > 0 ? (change / prev) * 100 : 0;
        liveCache.set(symbol, { at: Date.now(), price: iq.price, bid: iq.bid, ask: iq.ask, change, changePct, source: "instaforex" });
        res.json({ symbol, price: iq.price, bid: iq.bid, ask: iq.ask, change, changePct, ts: Date.now(), source: "instaforex" });
        return;
      }
    }

    // Yahoo fallback
    if (YAHOO_MAP[symbol]) {
      const r = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(YAHOO_MAP[symbol]!)}?interval=1m&range=1d`,
        { headers: { "User-Agent": "Mozilla/5.0 (Sahm/2.0)" }, signal: AbortSignal.timeout(5000) }
      );
      const j: any = await r.json();
      const meta = j?.chart?.result?.[0]?.meta;
      if (!meta) throw new Error("no_meta");
      const price = meta.regularMarketPrice ?? meta.previousClose ?? 0;
      const change = meta.regularMarketChange ?? 0;
      const changePct = meta.regularMarketChangePercent ?? 0;
      liveCache.set(symbol, { at: Date.now(), price, bid: price, ask: price, change, changePct, source: "yahoo" });
      res.json({ symbol, price, bid: price, ask: price, change, changePct, high: meta.regularMarketDayHigh ?? price, low: meta.regularMarketDayLow ?? price, volume: meta.regularMarketVolume ?? 0, ts: Date.now(), source: "yahoo" });
      return;
    }

    res.status(404).json({ error: "not_found" });
  } catch (err) {
    req.log.warn({ err: String(err), symbol }, "quote_failed");
    if (cached) { res.json({ symbol, ...cached, ts: Date.now(), stale: true }); return; }
    res.status(502).json({ error: "fetch_failed" });
  }
});

// ---- SSE live stream ----
const sseClients = new Map<string, Set<Response>>();

router.get("/stream", (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "XAUUSD").toUpperCase();
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  if (!sseClients.has(symbol)) sseClients.set(symbol, new Set());
  sseClients.get(symbol)!.add(res);

  res.write(`data: ${JSON.stringify({ type: "connected", symbol })}\n\n`);

  req.on("close", () => {
    sseClients.get(symbol)?.delete(res);
  });
});

// Background price broadcaster
async function broadcastPrices() {
  for (const [symbol, clients] of sseClients) {
    if (!clients.size) continue;
    try {
      let price = 0, bid = 0, ask = 0, source = "cache";
      const cached = liveCache.get(symbol);

      if (BINANCE_MAP[symbol]) {
        try {
          const r = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${BINANCE_MAP[symbol]}`,
            { signal: AbortSignal.timeout(3000) });
          const j: any = await r.json();
          price = parseFloat(j.price); bid = price; ask = price; source = "binance";
        } catch { price = cached?.price ?? 0; bid = price; ask = price; }
      } else if (INSTAFOREX_MAP[symbol]) {
        const iq = await fetchInstaForexQuote(symbol);
        if (iq) { price = iq.price; bid = iq.bid; ask = iq.ask; source = "instaforex"; }
        else if (cached) { price = cached.price; bid = cached.bid; ask = cached.ask; }
      } else if (YAHOO_MAP[symbol] && cached) {
        price = cached.price; bid = price; ask = price;
      }

      if (price > 0) {
        const prev = cached?.price ?? price;
        const change = price - prev;
        const changePct = prev > 0 ? (change / prev) * 100 : 0;
        liveCache.set(symbol, { at: Date.now(), price, bid, ask, change, changePct, source });
        const payload = JSON.stringify({ type: "price", symbol, price, bid, ask, change, changePct, ts: Date.now(), source });
        for (const client of clients) {
          try { client.write(`data: ${payload}\n\n`); } catch { clients.delete(client); }
        }
      }
    } catch { /* ignore broadcast errors */ }
  }
}

setInterval(broadcastPrices, 3000);

export default router;

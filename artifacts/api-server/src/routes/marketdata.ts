import { Router, type IRouter } from "express";

const router: IRouter = Router();

// Symbol mapping: our internal symbols -> provider symbols.
// Yahoo: =X for FX, GC=F for gold, SI=F silver, CL=F oil, BTC-USD, etc.
const YAHOO_MAP: Record<string, string> = {
  EURUSD: "EURUSD=X",
  GBPUSD: "GBPUSD=X",
  USDJPY: "USDJPY=X",
  USDCHF: "USDCHF=X",
  AUDUSD: "AUDUSD=X",
  NZDUSD: "NZDUSD=X",
  USDCAD: "USDCAD=X",
  EURJPY: "EURJPY=X",
  GBPJPY: "GBPJPY=X",
  EURGBP: "EURGBP=X",
  XAUUSD: "GC=F",
  XAGUSD: "SI=F",
  WTI: "CL=F",
  BRENT: "BZ=F",
  NAS100: "^NDX",
  US30: "^DJI",
  SPX500: "^GSPC",
  GER40: "^GDAXI",
  UK100: "^FTSE",
  JPN225: "^N225",
  BTCUSD: "BTC-USD",
  ETHUSD: "ETH-USD",
  SOLUSD: "SOL-USD",
};

// Binance map (crypto, 24/7 high quality data)
const BINANCE_MAP: Record<string, string> = {
  BTCUSD: "BTCUSDT",
  ETHUSD: "ETHUSDT",
  SOLUSD: "SOLUSDT",
};

const TF_TO_YAHOO: Record<string, { interval: string; range: string }> = {
  M1: { interval: "1m", range: "5d" },
  M5: { interval: "5m", range: "5d" },
  M15: { interval: "15m", range: "5d" },
  M30: { interval: "30m", range: "1mo" },
  H1: { interval: "60m", range: "3mo" },
  H4: { interval: "60m", range: "3mo" }, // resampled client-side
  D1: { interval: "1d", range: "2y" },
  W1: { interval: "1wk", range: "5y" },
};

const TF_TO_BINANCE: Record<string, string> = {
  M1: "1m",
  M5: "5m",
  M15: "15m",
  M30: "30m",
  H1: "1h",
  H4: "4h",
  D1: "1d",
  W1: "1w",
};

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };

async function fetchYahoo(symbol: string, tf: string): Promise<Candle[]> {
  const ysym = YAHOO_MAP[symbol];
  if (!ysym) throw new Error(`unmapped:${symbol}`);
  const conf = TF_TO_YAHOO[tf] ?? TF_TO_YAHOO["H1"]!;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ysym)}?interval=${conf.interval}&range=${conf.range}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Sahm/1.0)" },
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
  const res = await fetch(url);
  if (!res.ok) throw new Error(`binance:${res.status}`);
  const arr: any[] = await res.json();
  return arr.map((k) => ({
    time: k[0],
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
  }));
}

function resample(candles: Candle[], factor: number): Candle[] {
  if (factor <= 1) return candles;
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i += factor) {
    const slice = candles.slice(i, i + factor);
    if (slice.length === 0) continue;
    const o = slice[0]!.open;
    const c = slice[slice.length - 1]!.close;
    let h = -Infinity, l = Infinity, v = 0;
    for (const s of slice) { if (s.high > h) h = s.high; if (s.low < l) l = s.low; v += s.volume; }
    out.push({ time: slice[0]!.time, open: o, high: h, low: l, close: c, volume: v });
  }
  return out;
}

const cache = new Map<string, { at: number; data: Candle[] }>();
const TTL_MS: Record<string, number> = {
  M1: 15_000, M5: 30_000, M15: 60_000, M30: 120_000,
  H1: 300_000, H4: 600_000, D1: 1_800_000, W1: 3_600_000,
};

router.get("/candles", async (req, res) => {
  const symbol = String(req.query["symbol"] ?? "").toUpperCase();
  const tf = String(req.query["tf"] ?? "H1").toUpperCase();
  if (!symbol) { res.status(400).json({ error: "symbol_required" }); return; }
  const key = `${symbol}:${tf}`;
  const ttl = TTL_MS[tf] ?? 60_000;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) {
    res.json({ symbol, tf, source: "cache", candles: hit.data });
    return;
  }
  try {
    let candles: Candle[] | null = null;
    let source = "";
    if (BINANCE_MAP[symbol]) {
      try {
        candles = await fetchBinance(symbol, tf);
        source = "binance";
      } catch (e) {
        req.log.warn({ err: String(e), symbol }, "binance_failed_fallback");
      }
    }
    if (!candles && YAHOO_MAP[symbol]) {
      try {
        candles = await fetchYahoo(symbol, tf);
        source = "yahoo";
      } catch (e) {
        req.log.warn({ err: String(e), symbol }, "yahoo_failed");
      }
    }
    if (!candles) {
      res.status(404).json({ error: "symbol_not_supported", symbol });
      return;
    }
    if (candles.length < 5) throw new Error("insufficient_data");
    cache.set(key, { at: Date.now(), data: candles });
    res.json({ symbol, tf, source, candles });
  } catch (err) {
    req.log.warn({ err: String(err), symbol, tf }, "marketdata_failed");
    if (hit) {
      res.json({ symbol, tf, source: "stale", candles: hit.data });
      return;
    }
    res.status(502).json({ error: "fetch_failed", detail: String(err) });
  }
});

router.get("/quote", async (req, res) => {
  const symbol = String(req.query["symbol"] ?? "").toUpperCase();
  if (!symbol) { res.status(400).json({ error: "symbol_required" }); return; }
  try {
    if (BINANCE_MAP[symbol]) {
      const r = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${BINANCE_MAP[symbol]}`);
      const j: any = await r.json();
      res.json({
        symbol,
        price: parseFloat(j.lastPrice),
        change: parseFloat(j.priceChange),
        changePct: parseFloat(j.priceChangePercent),
        high: parseFloat(j.highPrice),
        low: parseFloat(j.lowPrice),
        volume: parseFloat(j.volume),
        ts: Date.now(),
        source: "binance",
      });
      return;
    }
    if (YAHOO_MAP[symbol]) {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(YAHOO_MAP[symbol]!)}?interval=1m&range=1d`, {
        headers: { "User-Agent": "Mozilla/5.0 (Sahm/1.0)" },
      });
      const j: any = await r.json();
      const meta = j?.chart?.result?.[0]?.meta;
      if (!meta) throw new Error("no_meta");
      const price = meta.regularMarketPrice ?? meta.previousClose;
      const prev = meta.chartPreviousClose ?? meta.previousClose ?? price;
      res.json({
        symbol,
        price,
        change: price - prev,
        changePct: prev ? ((price - prev) / prev) * 100 : 0,
        high: meta.regularMarketDayHigh ?? price,
        low: meta.regularMarketDayLow ?? price,
        volume: meta.regularMarketVolume ?? 0,
        ts: Date.now(),
        source: "yahoo",
      });
      return;
    }
    res.status(404).json({ error: "symbol_not_supported" });
  } catch (err) {
    req.log.warn({ err: String(err), symbol }, "quote_failed");
    res.status(502).json({ error: "fetch_failed" });
  }
});

router.get("/symbols", (_req, res) => {
  const supported = Array.from(new Set([...Object.keys(YAHOO_MAP), ...Object.keys(BINANCE_MAP)]));
  res.json({ symbols: supported });
});

export default router;

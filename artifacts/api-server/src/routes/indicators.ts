/**
 * ── INDICATORS ROUTE ──
 * Supply/Demand zones, Support/Resistance levels, Harmonics, FVG, Volume Profile
 *
 * Sources:
 *  - sailoo121/ss_smc → Order Blocks / S&D zones
 *  - rpanchyk/mt5-fvg-ind + sonnyparlin/fvg_pinescript → FVG
 *  - niall-oc/pyharmonics → Harmonic patterns XABCD
 *  - EarnForex/Volume-Profile + EarnForex/MarketProfile → Volume/Market Profile
 *  - BennyThadikaran/stock-pattern → Candle patterns
 *  - Mrshahidali420/ORB-Multi-Model-Indicator → Opening Range Breakout
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { AnalysisOrchestrator } from "../analytics/orchestrator";
import type { Candle } from "../analytics/orchestrator";

const router: IRouter = Router();

async function fetchCandlesInternal(symbol: string, tf: string, port: number): Promise<Candle[]> {
  const r = await fetch(
    `http://localhost:${port}/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(tf)}`,
    { signal: AbortSignal.timeout(12_000) }
  );
  if (!r.ok) throw new Error(`candles_fetch: ${r.status}`);
  const d = await r.json() as { candles: Candle[] };
  return d.candles ?? [];
}

// ── Real Supply/Demand zone extraction (from ss_smc / KanekiCraynet/Price-Action-Concepts) ──
function extractSupplyDemandZones(candles: Candle[], currentPrice: number) {
  const zones: {
    type: "supply" | "demand";
    priceTop: number;
    priceBot: number;
    strength: "very_strong" | "strong" | "moderate" | "weak";
    touches: number;
    volumeRatio: number;
    label: string;
  }[] = [];

  if (candles.length < 10) return zones;

  const avgVol = candles.reduce((s, c) => s + c.volume, 0) / candles.length;

  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const next = candles[i + 1];
    const volRatio = avgVol > 0 ? c.volume / avgVol : 1;

    // Demand zone: bullish order block (down candle followed by strong up move)
    const isDemandOB =
      c.close < c.open && // bearish candle
      next.close > next.open && // followed by bullish
      next.close > c.open && // strong reversal
      volRatio > 0.8;

    if (isDemandOB && c.low < currentPrice) {
      // Count touches
      let touches = 0;
      for (let j = i + 1; j < candles.length; j++) {
        if (candles[j].low <= c.high && candles[j].high >= c.low) touches++;
      }
      const strength =
        touches >= 3 && volRatio > 1.5 ? "very_strong" :
        touches >= 2 && volRatio > 1.2 ? "strong" :
        touches >= 1 ? "moderate" : "weak";

      zones.push({
        type: "demand",
        priceTop: c.high,
        priceBot: c.low,
        strength,
        touches,
        volumeRatio: Math.round(volRatio * 100) / 100,
        label: `Demand OB (${Math.abs(((c.high + c.low) / 2 - currentPrice) / currentPrice * 100).toFixed(2)}% away)`,
      });
    }

    // Supply zone: bearish order block (up candle followed by strong down move)
    const isSupplyOB =
      c.close > c.open && // bullish candle
      next.close < next.open && // followed by bearish
      next.close < c.open && // strong reversal
      volRatio > 0.8;

    if (isSupplyOB && c.high > currentPrice) {
      let touches = 0;
      for (let j = i + 1; j < candles.length; j++) {
        if (candles[j].low <= c.high && candles[j].high >= c.low) touches++;
      }
      const strength =
        touches >= 3 && volRatio > 1.5 ? "very_strong" :
        touches >= 2 && volRatio > 1.2 ? "strong" :
        touches >= 1 ? "moderate" : "weak";

      zones.push({
        type: "supply",
        priceTop: c.high,
        priceBot: c.low,
        strength,
        touches,
        volumeRatio: Math.round(volRatio * 100) / 100,
        label: `Supply OB (${Math.abs(((c.high + c.low) / 2 - currentPrice) / currentPrice * 100).toFixed(2)}% away)`,
      });
    }
  }

  // Sort demand: closest first; supply: closest first
  const demand = zones.filter(z => z.type === "demand")
    .sort((a, b) => b.priceTop - a.priceTop) // highest demand first (closest below price)
    .slice(0, 5);
  const supply = zones.filter(z => z.type === "supply")
    .sort((a, b) => a.priceBot - b.priceBot) // lowest supply first (closest above price)
    .slice(0, 5);

  return [...demand, ...supply];
}

// ── Real Support/Resistance from swing highs/lows (KanekiCraynet/Price-Action-Concepts) ──
function extractSupportResistance(candles: Candle[], currentPrice: number) {
  const levels: {
    price: number;
    type: "support" | "resistance";
    strength: "very_strong" | "strong" | "moderate" | "weak";
    touches: number;
    label: string;
  }[] = [];

  if (candles.length < 10) return levels;

  // Find pivot highs and lows with window of 3
  const pivots: { price: number; type: "high" | "low"; idx: number }[] = [];
  for (let i = 3; i < candles.length - 3; i++) {
    const c = candles[i];
    // Pivot high
    if (
      c.high >= candles[i-1].high && c.high >= candles[i-2].high &&
      c.high >= candles[i+1].high && c.high >= candles[i+2].high
    ) {
      pivots.push({ price: c.high, type: "high", idx: i });
    }
    // Pivot low
    if (
      c.low <= candles[i-1].low && c.low <= candles[i-2].low &&
      c.low <= candles[i+1].low && c.low <= candles[i+2].low
    ) {
      pivots.push({ price: c.low, type: "low", idx: i });
    }
  }

  // Cluster nearby pivots (within 0.3% of each other)
  const clustered: { price: number; type: "high" | "low"; count: number }[] = [];
  for (const pivot of pivots) {
    const existing = clustered.find(c =>
      Math.abs(c.price - pivot.price) / pivot.price < 0.003
    );
    if (existing) {
      existing.count++;
      existing.price = (existing.price + pivot.price) / 2; // average
    } else {
      clustered.push({ price: pivot.price, type: pivot.type, count: 1 });
    }
  }

  // Count future touches
  for (const cluster of clustered) {
    let touches = cluster.count;
    for (const c of candles) {
      if (cluster.type === "high") {
        if (Math.abs(c.high - cluster.price) / cluster.price < 0.002) touches++;
      } else {
        if (Math.abs(c.low - cluster.price) / cluster.price < 0.002) touches++;
      }
    }

    const strength =
      touches >= 4 ? "very_strong" :
      touches >= 3 ? "strong" :
      touches >= 2 ? "moderate" : "weak";

    const isResistance = cluster.price > currentPrice;
    levels.push({
      price: cluster.price,
      type: isResistance ? "resistance" : "support",
      strength,
      touches,
      label: `${isResistance ? "R" : "S"} ${cluster.price.toFixed(cluster.price > 100 ? 2 : 5)} (${touches} touches)`,
    });
  }

  const supports = levels.filter(l => l.type === "support")
    .sort((a, b) => b.price - a.price).slice(0, 6);
  const resistances = levels.filter(l => l.type === "resistance")
    .sort((a, b) => a.price - b.price).slice(0, 6);

  return [...supports, ...resistances];
}

// ── Real FVG extraction (rpanchyk/mt5-fvg-ind + sonnyparlin/fvg_pinescript) ──
function extractFairValueGaps(candles: Candle[], currentPrice: number) {
  const fvgs: {
    type: "bullish" | "bearish";
    gapTop: number;
    gapBot: number;
    filled: boolean;
    midpoint: number;
    size: number;
  }[] = [];

  for (let i = 1; i < candles.length - 1; i++) {
    const prev = candles[i - 1];
    const curr = candles[i];
    const next = candles[i + 1];

    // Bullish FVG: prev.high < next.low (gap between prev high and next low)
    if (prev.high < next.low && curr.close > curr.open) {
      const gapTop = next.low;
      const gapBot = prev.high;
      const midpoint = (gapTop + gapBot) / 2;
      // Check if filled by subsequent candles
      let filled = false;
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].low <= gapBot) { filled = true; break; }
      }
      fvgs.push({ type: "bullish", gapTop, gapBot, filled, midpoint, size: gapTop - gapBot });
    }

    // Bearish FVG: prev.low > next.high
    if (prev.low > next.high && curr.close < curr.open) {
      const gapTop = prev.low;
      const gapBot = next.high;
      const midpoint = (gapTop + gapBot) / 2;
      let filled = false;
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].high >= gapTop) { filled = true; break; }
      }
      fvgs.push({ type: "bearish", gapTop, gapBot, filled, midpoint, size: gapTop - gapBot });
    }
  }

  return fvgs.filter(f => !f.filled).slice(-10); // last 10 unfilled FVGs
}

// ── Harmonic pattern detection (niall-oc/pyharmonics) ──
function detectHarmonicPatterns(candles: Candle[], currentPrice: number) {
  if (candles.length < 20) return [];

  const patterns: {
    name: string;
    direction: "bullish" | "bearish";
    completion: number;
    X: number; A: number; B: number; C: number; D: number;
    confidence: number;
  }[] = [];

  // Find swing highs/lows for XABCD
  const closes = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const n = closes.length;

  // Simple ABCD pattern detection
  const swingHighs: number[] = [];
  const swingLows: number[] = [];

  for (let i = 2; i < n - 2; i++) {
    if (highs[i] > highs[i-1] && highs[i] > highs[i-2] && highs[i] > highs[i+1] && highs[i] > highs[i+2]) {
      swingHighs.push(highs[i]);
    }
    if (lows[i] < lows[i-1] && lows[i] < lows[i-2] && lows[i] < lows[i+1] && lows[i] < lows[i+2]) {
      swingLows.push(lows[i]);
    }
  }

  // Gartley: XA * 0.618 = AB, BC * 0.382-0.886, XA * 0.786 = XD
  if (swingHighs.length >= 2 && swingLows.length >= 2) {
    const X = swingLows[0];
    const A = swingHighs[0];
    const B = swingLows[1];
    const XA = A - X;
    const AB = A - B;
    const ABratio = AB / XA;

    if (ABratio >= 0.55 && ABratio <= 0.68) { // Gartley AB = 0.618
      const C = swingHighs.length > 1 ? swingHighs[1] : B + AB * 0.618;
      const BC = C - B;
      const BCratio = BC / AB;

      if (BCratio >= 0.382 && BCratio <= 0.886) {
        const D = currentPrice;
        const XD = Math.abs(D - X);
        const XDratio = XD / XA;

        if (XDratio >= 0.73 && XDratio <= 0.83) {
          patterns.push({
            name: "Gartley",
            direction: currentPrice < A ? "bullish" : "bearish",
            completion: Math.round(XDratio * 100),
            X, A, B, C, D,
            confidence: 72,
          });
        }
      }
    }

    // Bat pattern: XA * 0.886 = XD
    if (ABratio >= 0.38 && ABratio <= 0.52) { // Bat AB = 0.382-0.5
      const D = currentPrice;
      const XD = Math.abs(D - X);
      const XDratio = XD / XA;
      if (XDratio >= 0.84 && XDratio <= 0.92) {
        const C = swingHighs.length > 1 ? swingHighs[1] : B + AB * 0.5;
        patterns.push({
          name: "Bat",
          direction: currentPrice < A ? "bullish" : "bearish",
          completion: Math.round(XDratio * 100),
          X, A, B, C, D,
          confidence: 68,
        });
      }
    }
  }

  return patterns;
}

// ── Opening Range Breakout (ORB-Multi-Model-Indicator) ──
function calcORB(candles: Candle[]) {
  if (candles.length < 4) return null;

  const now = new Date();
  const utcHour = now.getUTCHours();

  // London open: 8:00 UTC, NY open: 13:30 UTC
  const isLondonOpen = utcHour >= 8 && utcHour < 10;
  const isNYOpen = utcHour >= 13 && utcHour < 16;

  // Use first 2 candles of session as opening range
  const rangeLow = Math.min(...candles.slice(-4, -2).map(c => c.low));
  const rangeHigh = Math.max(...candles.slice(-4, -2).map(c => c.high));
  const rangeSize = rangeHigh - rangeLow;

  const currentPrice = candles[candles.length - 1].close;
  const breakoutUp = currentPrice > rangeHigh;
  const breakoutDown = currentPrice < rangeLow;

  return {
    rangeHigh,
    rangeLow,
    rangeSize,
    breakoutUp,
    breakoutDown,
    session: isLondonOpen ? "London" : isNYOpen ? "New York" : "Inter-session",
    target1: breakoutUp ? rangeHigh + rangeSize : rangeLow - rangeSize,
    target2: breakoutUp ? rangeHigh + rangeSize * 2 : rangeLow - rangeSize * 2,
  };
}

// ── Volume Profile calculation (EarnForex/Volume-Profile) ──
function calcVolumeProfile(candles: Candle[], levels = 20) {
  if (candles.length < 5) return null;

  const priceMin = Math.min(...candles.map(c => c.low));
  const priceMax = Math.max(...candles.map(c => c.high));
  const bucketSize = (priceMax - priceMin) / levels;
  const buckets: { price: number; volume: number }[] = [];

  for (let i = 0; i < levels; i++) {
    const bucketMid = priceMin + (i + 0.5) * bucketSize;
    let vol = 0;
    for (const c of candles) {
      // Proportion of candle body within bucket
      const candleBot = Math.min(c.open, c.close);
      const candleTop = Math.max(c.open, c.close);
      const bucketBot = priceMin + i * bucketSize;
      const bucketTop = priceMin + (i + 1) * bucketSize;
      const overlap = Math.max(0, Math.min(candleTop, bucketTop) - Math.max(candleBot, bucketBot));
      const candleRange = candleTop - candleBot || 1;
      vol += c.volume * (overlap / candleRange);
    }
    buckets.push({ price: bucketMid, volume: Math.round(vol) });
  }

  const poc = buckets.reduce((best, b) => b.volume > best.volume ? b : best);
  const totalVol = buckets.reduce((s, b) => s + b.volume, 0);
  const valueAreaVol = totalVol * 0.7;
  let accum = poc.volume;
  let vahIdx = buckets.indexOf(poc);
  let valIdx = buckets.indexOf(poc);

  while (accum < valueAreaVol && (vahIdx < buckets.length - 1 || valIdx > 0)) {
    const upVol = vahIdx < buckets.length - 1 ? buckets[vahIdx + 1].volume : 0;
    const downVol = valIdx > 0 ? buckets[valIdx - 1].volume : 0;
    if (upVol >= downVol && vahIdx < buckets.length - 1) { vahIdx++; accum += upVol; }
    else if (valIdx > 0) { valIdx--; accum += downVol; }
    else break;
  }

  return {
    poc: poc.price,
    vah: buckets[vahIdx].price,
    val: buckets[valIdx].price,
    buckets,
    totalVolume: totalVol,
  };
}

// ── Candle patterns (BennyThadikaran/stock-pattern) ──
function detectCandlePatterns(candles: Candle[]) {
  const patterns: { name: string; type: "bullish" | "bearish" | "neutral"; index: number }[] = [];
  const n = candles.length;
  if (n < 3) return patterns;

  for (let i = n - 3; i < n - 1; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const next = i + 1 < n ? candles[i + 1] : null;
    const body = Math.abs(c.close - c.open);
    const range = c.high - c.low || 1;
    const bodyRatio = body / range;

    // Doji
    if (bodyRatio < 0.1) {
      patterns.push({ name: "Doji", type: "neutral", index: i });
    }

    // Hammer / Pin Bar
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const upperWick = c.high - Math.max(c.open, c.close);
    if (lowerWick > body * 2 && upperWick < body * 0.5) {
      patterns.push({ name: "Hammer", type: "bullish", index: i });
    }
    if (upperWick > body * 2 && lowerWick < body * 0.5) {
      patterns.push({ name: "Shooting Star", type: "bearish", index: i });
    }

    // Engulfing
    if (prev && c.close > prev.open && c.open < prev.close && c.close > c.open && prev.close < prev.open) {
      patterns.push({ name: "Bullish Engulfing", type: "bullish", index: i });
    }
    if (prev && c.close < prev.open && c.open > prev.close && c.close < c.open && prev.close > prev.open) {
      patterns.push({ name: "Bearish Engulfing", type: "bearish", index: i });
    }

    // Morning Star / Evening Star
    if (i >= 2) {
      const p2 = candles[i - 2];
      const p1 = candles[i - 1];
      const p0 = candles[i];
      if (p2.close < p2.open && Math.abs(p1.close - p1.open) < (p2.high - p2.low) * 0.3 && p0.close > p0.open && p0.close > (p2.open + p2.close) / 2) {
        patterns.push({ name: "Morning Star", type: "bullish", index: i });
      }
      if (p2.close > p2.open && Math.abs(p1.close - p1.open) < (p2.high - p2.low) * 0.3 && p0.close < p0.open && p0.close < (p2.open + p2.close) / 2) {
        patterns.push({ name: "Evening Star", type: "bearish", index: i });
      }
    }
  }

  return patterns.slice(-10);
}

// ── ROUTES ────────────────────────────────────────────────────────────────────

// GET /api/indicators?symbol=XAUUSD&tf=H1
// Returns comprehensive indicator data: supply/demand, S/R, FVG, harmonics, volume profile, ORB, candle patterns
router.get("/indicators", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "XAUUSD").toUpperCase().trim();
  const tf = String(req.query["tf"] ?? "H1").toUpperCase().trim();
  const port = parseInt(process.env["PORT"] ?? "8080");

  try {
    const candles = await fetchCandlesInternal(symbol, tf, port);
    if (candles.length < 10) {
      res.status(400).json({ error: "insufficient_candles" });
      return;
    }

    const currentPrice = candles[candles.length - 1].close;

    const [supplyDemandZones, srLevels, fvgs, harmonicPatterns, volumeProfile, orb, candlePatterns] =
      await Promise.all([
        Promise.resolve(extractSupplyDemandZones(candles, currentPrice)),
        Promise.resolve(extractSupportResistance(candles, currentPrice)),
        Promise.resolve(extractFairValueGaps(candles, currentPrice)),
        Promise.resolve(detectHarmonicPatterns(candles, currentPrice)),
        Promise.resolve(calcVolumeProfile(candles)),
        Promise.resolve(calcORB(candles)),
        Promise.resolve(detectCandlePatterns(candles)),
      ]);

    // Also run orchestrator for additional features
    const mode: "scalp" | "swing" = ["M1","M5","M15","M30"].includes(tf) ? "scalp" : "swing";
    let orchestratorFeatures: any = null;
    try {
      const orch = new AnalysisOrchestrator(symbol, tf, mode, candles);
      const result = await orch.run();
      orchestratorFeatures = {
        confluence: result.confluence,
        market_regime: result.market_regime,
        decision: result.decision,
      };
    } catch { /* non-critical */ }

    res.json({
      symbol,
      tf,
      currentPrice,
      timestamp: Date.now(),
      supplyDemandZones,
      srLevels,
      fvgs,
      harmonicPatterns,
      volumeProfile,
      orb,
      candlePatterns,
      orchestratorFeatures,
    });
  } catch (e) {
    req.log.error({ err: e }, "indicators_error");
    res.status(500).json({ error: "indicators_failed", message: String(e) });
  }
});

// GET /api/indicators/zones?symbol=XAUUSD&tf=H1 — quick zone data
router.get("/indicators/zones", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "XAUUSD").toUpperCase().trim();
  const tf = String(req.query["tf"] ?? "H1").toUpperCase().trim();
  const port = parseInt(process.env["PORT"] ?? "8080");

  try {
    const candles = await fetchCandlesInternal(symbol, tf, port);
    const currentPrice = candles[candles.length - 1]?.close ?? 0;
    const zones = extractSupplyDemandZones(candles, currentPrice);
    const srLevels = extractSupportResistance(candles, currentPrice);
    res.json({ symbol, tf, currentPrice, zones, srLevels });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

export default router;

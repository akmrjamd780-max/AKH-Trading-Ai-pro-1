/**
 * ── ANALYTICAL SERVICES (Core Analyzers) ──
 * Inspired by concepts from:
 * - bukosabino/ta (technical indicators)
 * - ss_smc, smart-money-concept (SMC)
 * - pyharmonics (harmonic patterns)
 * - vectorbt (volume analysis)
 * - mqt-microstructure (microstructure)
 * - stock-pattern (pattern recognition)
 *
 * All analyzers work with FeatureStore ↔ never raw OHLC.
 */

export interface Candle {
  time: number; open: number; high: number; low: number; close: number; volume: number;
}

import type {
  TrendFeature,
  StructureFeature,
  LiquidityFeature,
  VolumeFeature,
  MomentumFeature,
  VolatilityFeature,
  SupplyDemandFeature,
  OrderFlowFeature,
  PatternFeature,
  MicrostructureFeature,
  SessionFeature,
  MarketProfileFeature,
  FibonacciFeature,
} from "./featureStore";

// ── Helpers ─────────────────────────────────────────────────────────

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  let prev = values[0] ?? 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    prev = i === 0 ? v : v * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : values[i]);
  }
  return out;
}

function rsi(values: number[], period = 14): number[] {
  const out: number[] = [];
  let gain = 0, loss = 0;
  for (let i = 0; i < values.length; i++) {
    if (i === 0) { out.push(50); continue; }
    const diff = values[i] - values[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    if (i <= period) {
      gain += g; loss += l;
      if (i === period) { gain /= period; loss /= period; }
      out.push(50);
    } else {
      gain = (gain * (period - 1) + g) / period;
      loss = (loss * (period - 1) + l) / period;
      const rs = loss === 0 ? 100 : gain / loss;
      out.push(100 - 100 / (1 + rs));
    }
  }
  return out;
}

function atr(candles: Candle[], period = 14): number[] {
  const trs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) { trs.push(c.high - c.low); continue; }
    const pc = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc)));
  }
  return ema(trs, period);
}

function adx(candles: Candle[], period = 14): number[] {
  const out: number[] = [];
  let plusDM = 0, minusDM = 0, trSum = 0;
  let plusDI = 0, minusDI = 0, adxVal = 20;
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) { out.push(20); continue; }
    const c = candles[i], p = candles[i - 1];
    const upMove = c.high - p.high, downMove = p.low - c.low;
    const pdm = upMove > downMove && upMove > 0 ? upMove : 0;
    const mdm = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    if (i <= period) {
      plusDM += pdm; minusDM += mdm; trSum += tr;
      out.push(20);
    } else {
      plusDM = plusDM - plusDM / period + pdm;
      minusDM = minusDM - minusDM / period + mdm;
      trSum = trSum - trSum / period + tr;
      plusDI = (plusDM / Math.max(trSum, 1e-9)) * 100;
      minusDI = (minusDM / Math.max(trSum, 1e-9)) * 100;
      const dx = (Math.abs(plusDI - minusDI) / Math.max(plusDI + minusDI, 1e-9)) * 100;
      adxVal = (adxVal * (period - 1) + dx) / period;
      out.push(adxVal);
    }
  }
  return out;
}

function macd(values: number[], fast = 12, slow = 26, signal = 9) {
  const eFast = ema(values, fast);
  const eSlow = ema(values, slow);
  const line = eFast.map((v, i) => v - eSlow[i]);
  const sig = ema(line, signal);
  const hist = line.map((v, i) => v - sig[i]);
  return { line, signal: sig, hist };
}

function bollinger(values: number[], period = 20, stdMul = 2) {
  const middle = sma(values, period);
  const upper: number[] = [], lower: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = values.slice(start, i + 1);
    const mean = middle[i];
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
    const sd = Math.sqrt(variance);
    upper.push(mean + sd * stdMul);
    lower.push(mean - sd * stdMul);
  }
  return { upper, middle, lower };
}

export function swings(candles: Candle[], length = 3) {
  const out: { index: number; price: number; type: "high" | "low"; time: number }[] = [];
  for (let i = length; i < candles.length - length; i++) {
    const c = candles[i];
    let isHigh = true, isLow = true;
    for (let j = 1; j <= length; j++) {
      if (candles[i - j].high >= c.high || candles[i + j].high >= c.high) isHigh = false;
      if (candles[i - j].low <= c.low || candles[i + j].low <= c.low) isLow = false;
    }
    if (isHigh) out.push({ index: i, price: c.high, type: "high", time: c.time });
    if (isLow) out.push({ index: i, price: c.low, type: "low", time: c.time });
  }
  return out;
}

function detectFVGs(candles: Candle[]) {
  const out: { top: number; bottom: number; startTime: number; endTime: number; type: "bull" | "bear" }[] = [];
  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2], c3 = candles[i];
    if (c1.high < c3.low) out.push({ top: c3.low, bottom: c1.high, startTime: c1.time, endTime: c3.time, type: "bull" });
    if (c1.low > c3.high) out.push({ top: c1.low, bottom: c3.high, startTime: c1.time, endTime: c3.time, type: "bear" });
  }
  return out.slice(-12);
}

function detectStructure(swingsList: ReturnType<typeof swings>) {
  const out: { time: number; price: number; kind: "bos_up" | "bos_down" | "choch_up" | "choch_down" }[] = [];
  let lastHigh: typeof swingsList[0] | null = null;
  let lastLow: typeof swingsList[0] | null = null;
  let trend: "up" | "down" | null = null;
  for (const s of swingsList) {
    if (s.type === "high") {
      if (lastHigh && s.price > lastHigh.price) {
        if (trend === "down") { out.push({ time: s.time, price: s.price, kind: "choch_up" }); trend = "up"; }
        else { out.push({ time: s.time, price: s.price, kind: "bos_up" }); trend = "up"; }
      }
      lastHigh = s;
    } else {
      if (lastLow && s.price < lastLow.price) {
        if (trend === "up") { out.push({ time: s.time, price: s.price, kind: "choch_down" }); trend = "down"; }
        else { out.push({ time: s.time, price: s.price, kind: "bos_down" }); trend = "down"; }
      }
      lastLow = s;
    }
  }
  return out.slice(-8);
}

function detectLiquidity(swingsList: ReturnType<typeof swings>) {
  const recent = swingsList.slice(-12);
  return recent.map((s) => ({ price: s.price, type: s.type === "high" ? "buy_side" : "sell_side" as const, strength: 1 }));
}

function detectOrderBlocks(candles: Candle[], swingsList: ReturnType<typeof swings>) {
  const obs: {
    top: number; bottom: number; mid: number; startTime: number;
    type: "bull" | "bear"; strength: number; mitigated: boolean; sweepOB: boolean; kind: "internal" | "swing";
  }[] = [];
  const structure = detectStructure(swingsList);
  for (let i = 2; i < candles.length - 1; i++) {
    const c0 = candles[i - 2], c1 = candles[i - 1], c2 = candles[i];
    // Bullish OB: bearish candle followed by strong bullish candle
    if (c1.close < c1.open && c2.close > c2.open && c2.close > c1.high && c2.close > c0.close) {
      const top = Math.max(c1.high, c0.high);
      const bottom = Math.min(c1.low, c0.low);
      const nearSweep = false;
      obs.push({
        top, bottom, mid: (top + bottom) / 2, startTime: c1.time,
        type: "bull", strength: Math.min(5, Math.floor((c2.close - c1.open) / (c1.open - c1.close) * 2)),
        mitigated: false, sweepOB: nearSweep, kind: "internal",
      });
    }
    // Bearish OB
    if (c1.close > c1.open && c2.close < c2.open && c2.close < c1.low && c2.close < c0.close) {
      const top = Math.max(c1.high, c0.high);
      const bottom = Math.min(c1.low, c0.low);
      const nearSweep = false;
      obs.push({
        top, bottom, mid: (top + bottom) / 2, startTime: c1.time,
        type: "bear", strength: Math.min(5, Math.floor((c1.close - c2.close) / (c1.close - c1.open) * 2)),
        mitigated: false, sweepOB: nearSweep, kind: "internal",
      });
    }
  }
  return obs.slice(-8);
}

function premiumDiscount(candles: Candle[], swingsList: ReturnType<typeof swings>) {
  const highs = swingsList.filter((s) => s.type === "high");
  const lows = swingsList.filter((s) => s.type === "low");
  if (highs.length < 2 || lows.length < 2) return null;
  const swingHigh = highs[highs.length - 1].price;
  const swingLow = lows[lows.length - 1].price;
  const eq = (swingHigh + swingLow) / 2;
  const premiumTop = swingHigh;
  const discountBottom = swingLow;
  const last = candles[candles.length - 1].close;
  const pct = ((last - eq) / (swingHigh - swingLow)) * 100;
  return {
    swingHigh, swingLow, eq,
    premiumTop, discountBottom,
    currentZone: (last > eq ? "premium" : last < eq ? "discount" : "equilibrium") as "premium" | "discount" | "equilibrium",
    currentPct: pct,
  };
}

function volumeProfile(candles: Candle[], bins = 24) {
  const min = Math.min(...candles.map((c) => c.low));
  const max = Math.max(...candles.map((c) => c.high));
  const step = (max - min) / bins;
  const profile: { price: number; volume: number }[] = [];
  for (let i = 0; i < bins; i++) {
    const bottom = min + i * step;
    const top = bottom + step;
    let vol = 0;
    for (const c of candles) {
      if (c.low <= top && c.high >= bottom) vol += c.volume;
    }
    profile.push({ price: (bottom + top) / 2, volume: vol });
  }
  const sorted = [...profile].sort((a, b) => b.volume - a.volume);
  const poc = sorted[0]?.price ?? (min + max) / 2;
  const totalVol = sorted.reduce((a, b) => a + b.volume, 0);
  let cumVol = 0;
  let vah = poc, val = poc;
  for (const p of sorted) {
    cumVol += p.volume;
    if (cumVol <= totalVol * 0.7) {
      if (p.price > vah) vah = p.price;
      if (p.price < val) val = p.price;
    }
  }
  return { poc, valueAreaHigh: vah, valueAreaLow: val, profile };
}

export function fibonacciLevels(candles: Candle[], swingsList: ReturnType<typeof swings>, tf: string): FibonacciFeature {
  const highs = swingsList.filter((s) => s.type === "high");
  const lows = swingsList.filter((s) => s.type === "low");
  const swingHigh = highs[highs.length - 1]?.price ?? candles[candles.length - 1].high;
  const swingLow = lows[lows.length - 1]?.price ?? candles[candles.length - 1].low;
  const range = swingHigh - swingLow;
  const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((l) => ({
    level: l,
    price: swingHigh - range * l,
    tested: false,
  }));
  const last = candles[candles.length - 1].close;
  let nearestSupport: number | null = null;
  let nearestResistance: number | null = null;
  for (const lv of levels) {
    if (lv.price < last && (nearestSupport === null || last - lv.price < last - nearestSupport)) nearestSupport = lv.price;
    if (lv.price > last && (nearestResistance === null || lv.price - last < nearestResistance - last)) nearestResistance = lv.price;
  }
  return {
    type: "fibonacci", source: "fibonacci_analyzer", timeframe: "", timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    swingHigh, swingLow, levels, nearestSupport, nearestResistance,
  };
}

function sessionInfo(candles: Candle[]) {
  const now = new Date();
  const hour = now.getUTCHours();
  const currentSession =
    hour >= 0 && hour < 8 ? "asian" :
    hour >= 8 && hour < 13 ? "london" :
    hour >= 13 && hour < 17 ? "ny_am" :
    hour >= 17 && hour < 22 ? "ny_pm" :
    "asia_late";
  const killZoneActive = (hour >= 8 && hour <= 10) || (hour >= 13 && hour <= 15) || (hour >= 19 && hour <= 21);
  const killZoneName =
    hour >= 8 && hour <= 10 ? "london_open" :
    hour >= 13 && hour <= 15 ? "ny_open" :
    hour >= 19 && hour <= 21 ? "ny_close" :
    null;
  const sessionHigh = Math.max(...candles.slice(-20).map((c) => c.high));
  const sessionLow = Math.min(...candles.slice(-20).map((c) => c.low));
  const firstHour = candles.slice(-60);
  const openingRange = firstHour.length > 0 ? {
    high: Math.max(...firstHour.map((c) => c.high)),
    low: Math.min(...firstHour.map((c) => c.low)),
  } : null;
  return {
    currentSession, killZoneActive, killZoneName,
    sessionHigh, sessionLow, openingRange,
    asianRange: null as { high: number; low: number } | null,
    londonRange: null as { high: number; low: number } | null,
    nyRange: null as { high: number; low: number } | null,
  };
}

// ── Analyzers ────────────────────────────────────────────────────────────

export function analyzeTrend(candles: Candle[], tf: string): TrendFeature {
  const closes = candles.map((c) => c.close);
  const ema9 = ema(closes, 9);
  const ema21 = ema(closes, 21);
  const ema50 = ema(closes, 50);
  const ema200 = ema(closes, 200);
  const adxValues = adx(candles, 14);
  const lastAdx = adxValues[adxValues.length - 1] ?? 20;
  const slope = closes[closes.length - 1] - closes[Math.max(0, closes.length - 20)];
  const direction: "bullish" | "bearish" | "neutral" =
    slope > 0 && ema9[ema9.length - 1] > ema21[ema21.length - 1] ? "bullish" :
    slope < 0 && ema9[ema9.length - 1] < ema21[ema21.length - 1] ? "bearish" : "neutral";
  const strength = Math.min(100, Math.max(0, lastAdx * (Math.abs(slope) / (closes[closes.length - 1] * 0.01))));
  return {
    type: "trend", source: "trend_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: lastAdx / 100, completeness: 0.9, metadata: {},
    direction, strength, ema9: ema9[ema9.length - 1] ?? 0,
    ema21: ema21[ema21.length - 1] ?? 0, ema50: ema50[ema50.length - 1] ?? 0,
    ema200: ema200[ema200.length - 1] ?? 0, adx: lastAdx, slope, duration: candles.length,
  };
}

export function analyzeStructure(candles: Candle[], tf: string): StructureFeature {
  const sw = swings(candles, 3);
  const struct = detectStructure(sw);
  const lastBOS = struct.filter((s) => s.kind.startsWith("bos")).pop() ?? null;
  const lastCHOCH = struct.filter((s) => s.kind.startsWith("choch")).pop() ?? null;
  return {
    type: "structure", source: "structure_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.75, completeness: 0.85, metadata: {},
    lastBOS: lastBOS ? { time: lastBOS.time, price: lastBOS.price, direction: lastBOS.kind === "bos_up" ? "up" : "down" } : null,
    lastCHOCH: lastCHOCH ? { time: lastCHOCH.time, price: lastCHOCH.price, direction: lastCHOCH.kind === "choch_up" ? "up" : "down" } : null,
    swingHighs: sw.filter((s) => s.type === "high").map((s) => ({ time: s.time, price: s.price })),
    swingLows: sw.filter((s) => s.type === "low").map((s) => ({ time: s.time, price: s.price })),
    bosCount: struct.filter((s) => s.kind.startsWith("bos")).length,
    chochCount: struct.filter((s) => s.kind.startsWith("choch")).length,
  };
}

export function analyzeLiquidity(candles: Candle[], tf: string): LiquidityFeature {
  const sw = swings(candles, 3);
  const liquidity = detectLiquidity(sw);
  const highs = sw.filter((s) => s.type === "high").map((s) => s.price);
  const lows = sw.filter((s) => s.type === "low").map((s) => s.price);
  const last = candles[candles.length - 1];
  const eqHighs = highs.filter((p, i) => highs.indexOf(p) !== i).map((p) => ({ price: p, time: 0 }));
  const eqLows = lows.filter((p, i) => lows.indexOf(p) !== i).map((p) => ({ price: p, time: 0 }));
  const sweepDetected = last.close > Math.max(...highs.slice(-3)) || last.close < Math.min(...lows.slice(-3));
  const sweepDirection = last.close > Math.max(...highs.slice(-3)) ? "up" : last.close < Math.min(...lows.slice(-3)) ? "down" : null;
  return {
    type: "liquidity", source: "liquidity_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    buySideLiquidity: liquidity.filter((l) => l.type === "sell_side").map((l) => ({ price: l.price, strength: l.strength })),
    sellSideLiquidity: liquidity.filter((l) => l.type === "buy_side").map((l) => ({ price: l.price, strength: l.strength })),
    eqHighs, eqLows, sweepDetected, sweepDirection,
  };
}

export function analyzeVolume(candles: Candle[], tf: string): VolumeFeature {
  const volumes = candles.map((c) => c.volume);
  const currentVolume = volumes[volumes.length - 1] ?? 0;
  const avgVolume = volumes.reduce((a, b) => a + b, 0) / volumes.length;
  const relativeVolume = avgVolume > 0 ? currentVolume / avgVolume : 1;
  const volumeTrend = relativeVolume > 1.5 ? "increasing" : relativeVolume < 0.5 ? "decreasing" : "neutral";
  const vp = volumeProfile(candles, 24);
  return {
    type: "volume", source: "volume_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.65, completeness: 0.75, metadata: {},
    currentVolume, avgVolume, relativeVolume, volumeTrend,
    volumeProfile: vp.profile, delta: currentVolume - avgVolume,
  };
}

export function analyzeMomentum(candles: Candle[], tf: string): MomentumFeature {
  const closes = candles.map((c) => c.close);
  const rsiValues = rsi(closes, 14);
  const lastRSI = rsiValues[rsiValues.length - 1] ?? 50;
  const rsiTrend = rsiValues[rsiValues.length - 1] > rsiValues[rsiValues.length - 5] ? "rising" :
    rsiValues[rsiValues.length - 1] < rsiValues[rsiValues.length - 5] ? "falling" : "neutral";
  const macdData = macd(closes);
  const lastLine = macdData.line[macdData.line.length - 1] ?? 0;
  const lastSignal = macdData.signal[macdData.signal.length - 1] ?? 0;
  const lastHist = macdData.hist[macdData.hist.length - 1] ?? 0;
  const prevHist = macdData.hist[macdData.hist.length - 2] ?? 0;
  const macdCross = lastHist > 0 && prevHist <= 0 ? "bullish" : lastHist < 0 && prevHist >= 0 ? "bearish" : "none";
  const momentumScore = Math.abs(lastRSI - 50) * 2;
  return {
    type: "momentum", source: "momentum_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    rsi: lastRSI, rsiTrend, macdLine: lastLine, macdSignal: lastSignal,
    macdHist: lastHist, macdCross, momentumScore,
  };
}

export function analyzeVolatility(candles: Candle[], tf: string): VolatilityFeature {
  const atrValues = atr(candles, 14);
  const lastATR = atrValues[atrValues.length - 1] ?? 0;
  const lastClose = candles[candles.length - 1].close;
  const atrPercent = lastClose > 0 ? (lastATR / lastClose) * 100 : 0;
  const closes = candles.map((c) => c.close);
  const bb = bollinger(closes, 20, 2);
  const bbWidth = bb.upper[bb.upper.length - 1] - bb.lower[bb.lower.length - 1];
  const bbPosition = bbWidth > 0 ? (lastClose - bb.lower[bb.lower.length - 1]) / bbWidth : 0.5;
  const recentBBW = bbWidth;
  const prevBBW = bb.upper[bb.upper.length - 20] - bb.lower[bb.lower.length - 20];
  const compression = recentBBW < prevBBW * 0.7;
  const expansion = recentBBW > prevBBW * 1.3;
  const volatilityState = atrPercent < 0.3 ? "low" : atrPercent < 0.8 ? "normal" : atrPercent < 1.5 ? "high" : "extreme";
  return {
    type: "volatility", source: "volatility_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    atr: lastATR, atrPercent, bbWidth, bbPosition, volatilityState, compression, expansion,
  };
}

export function analyzeSupplyDemand(candles: Candle[], tf: string): SupplyDemandFeature {
  const sw = swings(candles, 3);
  const obs = detectOrderBlocks(candles, sw);
  const pd = premiumDiscount(candles, sw);
  return {
    type: "supply_demand", source: "supply_demand_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.65, completeness: 0.75, metadata: {},
    orderBlocks: obs, premiumDiscount: pd,
  };
}

export function analyzeOrderFlow(candles: Candle[], tf: string): OrderFlowFeature {
  // Simulated order flow from candle data
  const volumes = candles.map((c) => c.volume);
  const lastVol = volumes[volumes.length - 1] ?? 0;
  const bidVolume = candles[candles.length - 1].close > candles[candles.length - 1].open ? lastVol * 0.6 : lastVol * 0.4;
  const askVolume = lastVol - bidVolume;
  const delta = bidVolume - askVolume;
  return {
    type: "order_flow", source: "order_flow_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.5, completeness: 0.6, metadata: {},
    bidVolume, askVolume, delta, deltaPercent: lastVol > 0 ? (delta / lastVol) * 100 : 0,
    imbalance: Math.abs(delta) / lastVol > 0.3,
    footprint: candles.slice(-20).map((c) => ({ price: c.close, bid: c.volume * 0.5, ask: c.volume * 0.5 })),
  };
}

export function analyzePatterns(candles: Candle[], tf: string): PatternFeature {
  const detected: string[] = [];
  const fvgs = detectFVGs(candles);
  const n = candles.length;
  let engulfing: "bull" | "bear" | null = null;
  let pinBar: "bull" | "bear" | null = null;
  if (n >= 2) {
    const a = candles[n - 2], b = candles[n - 1];
    const aBody = Math.abs(a.close - a.open), bBody = Math.abs(b.close - b.open);
    if (b.close > b.open && a.close < a.open && bBody > aBody && b.close > a.open && b.open < a.close) {
      detected.push("engulfing_bull"); engulfing = "bull";
    }
    if (b.close < b.open && a.close > a.open && bBody > aBody && b.close < a.open && b.open > a.close) {
      detected.push("engulfing_bear"); engulfing = "bear";
    }
    // Pin bar
    const range = b.high - b.low;
    const body = bBody;
    const upperWick = b.high - Math.max(b.open, b.close);
    const lowerWick = Math.min(b.open, b.close) - b.low;
    if (range > 0 && body / range < 0.3 && lowerWick > body * 2) { detected.push("pin_bull"); pinBar = "bull"; }
    if (range > 0 && body / range < 0.3 && upperWick > body * 2) { detected.push("pin_bear"); pinBar = "bear"; }
  }
  const sw = swings(candles, 3);
  const doubleTop = sw.filter((s) => s.type === "high").length >= 2 &&
    Math.abs(sw.filter((s) => s.type === "high")[sw.filter((s) => s.type === "high").length - 1].price -
    sw.filter((s) => s.type === "high")[sw.filter((s) => s.type === "high").length - 2].price) <
    candles[candles.length - 1].close * 0.002;
  const doubleBottom = sw.filter((s) => s.type === "low").length >= 2 &&
    Math.abs(sw.filter((s) => s.type === "low")[sw.filter((s) => s.type === "low").length - 1].price -
    sw.filter((s) => s.type === "low")[sw.filter((s) => s.type === "low").length - 2].price) <
    candles[candles.length - 1].close * 0.002;
  if (doubleTop) detected.push("double_top");
  if (doubleBottom) detected.push("double_bottom");
  return {
    type: "pattern", source: "pattern_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.65, completeness: 0.7, metadata: {},
    detected, fvg: fvgs.map((f) => ({ top: f.top, bottom: f.bottom, type: f.type })),
    engulfing, pinBar, doubleTop, doubleBottom,
    harmonicPattern: null, patternConfidence: detected.length * 0.15,
  };
}

export function analyzeMicrostructure(candles: Candle[], tf: string): MicrostructureFeature {
  const sw = swings(candles, 2);
  const micro = detectStructure(sw);
  const lastMicro = micro.filter((m) => m.kind.startsWith("choch")).pop();
  return {
    type: "microstructure", source: "microstructure_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.6, completeness: 0.65, metadata: {},
    microCHOCH: !!lastMicro, microCHOCHDirection: lastMicro ? (lastMicro.kind === "choch_up" ? "up" : "down") : null,
    lastMicroCHOCH: lastMicro ? { price: lastMicro.price, time: lastMicro.time } : null,
    orderImbalance: false, stopRun: false, spoofing: false, icebergs: false,
  };
}

export function analyzeSession(candles: Candle[], tf: string): SessionFeature {
  const si = sessionInfo(candles);
  return {
    type: "session", source: "session_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.9, completeness: 0.9, metadata: {},
    currentSession: si.currentSession, killZoneActive: si.killZoneActive, killZoneName: si.killZoneName,
    sessionHigh: si.sessionHigh, sessionLow: si.sessionLow,
    openingRange: si.openingRange, asianRange: si.asianRange, londonRange: si.londonRange, nyRange: si.nyRange,
  };
}

export function analyzeMarketProfile(candles: Candle[], tf: string): MarketProfileFeature {
  const vp = volumeProfile(candles, 24);
  const firstHour = candles.slice(-60);
  return {
    type: "market_profile", source: "market_profile_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.6, completeness: 0.7, metadata: {},
    poc: vp.poc, valueAreaHigh: vp.valueAreaHigh, valueAreaLow: vp.valueAreaLow,
    profileShape: "neutral", tpoCount: candles.length,
    initialBalance: firstHour.length > 0 ? {
      high: Math.max(...firstHour.map((c) => c.high)),
      low: Math.min(...firstHour.map((c) => c.low)),
    } : { high: 0, low: 0 },
  };
}

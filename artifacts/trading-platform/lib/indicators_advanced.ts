import { Candle, FactorScore, PatternKey } from "./types";

// ===== Moving Averages =====

export function wma(values: number[], period: number): number[] {
  const out: number[] = [];
  const denom = (period * (period + 1)) / 2;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) { out.push(values[i]); continue; }
    let s = 0;
    for (let j = 0; j < period; j++) s += values[i - j] * (period - j);
    out.push(s / denom);
  }
  return out;
}

export function hma(values: number[], period: number): number[] {
  const half = Math.max(1, Math.floor(period / 2));
  const sqrtP = Math.max(1, Math.floor(Math.sqrt(period)));
  const wHalf = wma(values, half);
  const wFull = wma(values, period);
  const diff = values.map((_, i) => 2 * wHalf[i]! - wFull[i]!);
  return wma(diff, sqrtP);
}

// ===== Stochastic =====
export function stochastic(candles: Candle[], kPeriod = 14, dPeriod = 3): { k: number[]; d: number[] } {
  const k: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - kPeriod + 1);
    let h = -Infinity, l = Infinity;
    for (let j = start; j <= i; j++) {
      if (candles[j]!.high > h) h = candles[j]!.high;
      if (candles[j]!.low < l) l = candles[j]!.low;
    }
    const c = candles[i]!.close;
    const range = h - l;
    k.push(range > 0 ? ((c - l) / range) * 100 : 50);
  }
  // SMA of K for D
  const d: number[] = [];
  for (let i = 0; i < k.length; i++) {
    const start = Math.max(0, i - dPeriod + 1);
    let s = 0; for (let j = start; j <= i; j++) s += k[j]!;
    d.push(s / (i - start + 1));
  }
  return { k, d };
}

// ===== CCI =====
export function cci(candles: Candle[], period = 20): number[] {
  const out: number[] = [];
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  for (let i = 0; i < tp.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = tp.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const md = slice.reduce((a, b) => a + Math.abs(b - mean), 0) / slice.length;
    out.push(md > 0 ? (tp[i]! - mean) / (0.015 * md) : 0);
  }
  return out;
}

// ===== Money Flow Index =====
export function mfi(candles: Candle[], period = 14): number[] {
  const out: number[] = [];
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  const rmf = candles.map((c, i) => tp[i]! * (c.volume || 1));
  for (let i = 0; i < candles.length; i++) {
    if (i < period) { out.push(50); continue; }
    let pos = 0, neg = 0;
    for (let j = i - period + 1; j <= i; j++) {
      if (j === 0) continue;
      if (tp[j]! > tp[j - 1]!) pos += rmf[j]!;
      else if (tp[j]! < tp[j - 1]!) neg += rmf[j]!;
    }
    const ratio = neg === 0 ? 100 : pos / neg;
    out.push(100 - 100 / (1 + ratio));
  }
  return out;
}

// ===== Williams %R =====
export function williamsR(candles: Candle[], period = 14): number[] {
  const out: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - period + 1);
    let h = -Infinity, l = Infinity;
    for (let j = start; j <= i; j++) {
      if (candles[j]!.high > h) h = candles[j]!.high;
      if (candles[j]!.low < l) l = candles[j]!.low;
    }
    const range = h - l;
    out.push(range > 0 ? ((h - candles[i]!.close) / range) * -100 : -50);
  }
  return out;
}

// ===== Ichimoku =====
export interface Ichimoku {
  tenkan: number[];
  kijun: number[];
  senkouA: number[];
  senkouB: number[];
  chikou: number[];
}
export function ichimoku(candles: Candle[], conv = 9, base = 26, lead = 52): Ichimoku {
  const hh = (i: number, n: number) => {
    let h = -Infinity;
    for (let j = Math.max(0, i - n + 1); j <= i; j++) if (candles[j]!.high > h) h = candles[j]!.high;
    return h;
  };
  const ll = (i: number, n: number) => {
    let l = Infinity;
    for (let j = Math.max(0, i - n + 1); j <= i; j++) if (candles[j]!.low < l) l = candles[j]!.low;
    return l;
  };
  const tenkan: number[] = [], kijun: number[] = [], senkouA: number[] = [], senkouB: number[] = [], chikou: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    tenkan.push((hh(i, conv) + ll(i, conv)) / 2);
    kijun.push((hh(i, base) + ll(i, base)) / 2);
    senkouA.push((tenkan[i]! + kijun[i]!) / 2);
    senkouB.push((hh(i, lead) + ll(i, lead)) / 2);
    chikou.push(candles[i]!.close);
  }
  return { tenkan, kijun, senkouA, senkouB, chikou };
}

// ===== Fibonacci retracements =====
export interface FibLevels {
  high: number;
  low: number;
  direction: "up" | "down";
  levels: { ratio: number; price: number; label: string }[];
}
const FIB_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0, 1.272, 1.618];
export function fibonacci(candles: Candle[], lookback = 80): FibLevels | null {
  if (candles.length < 5) return null;
  const slice = candles.slice(-lookback);
  let hi = -Infinity, lo = Infinity, hiI = 0, loI = 0;
  for (let i = 0; i < slice.length; i++) {
    if (slice[i]!.high > hi) { hi = slice[i]!.high; hiI = i; }
    if (slice[i]!.low < lo) { lo = slice[i]!.low; loI = i; }
  }
  const direction: "up" | "down" = hiI > loI ? "up" : "down";
  const range = hi - lo;
  const levels = FIB_RATIOS.map((r) => ({
    ratio: r,
    price: direction === "up" ? hi - range * r : lo + range * r,
    label: `${(r * 100).toFixed(1)}%`,
  }));
  return { high: hi, low: lo, direction, levels };
}

// ===== Pivot points (classic) =====
export interface PivotPoints {
  pp: number; r1: number; r2: number; r3: number; s1: number; s2: number; s3: number;
}
export function pivotPoints(candles: Candle[]): PivotPoints | null {
  if (candles.length < 2) return null;
  const prev = candles[candles.length - 2]!;
  const pp = (prev.high + prev.low + prev.close) / 3;
  const r1 = 2 * pp - prev.low;
  const s1 = 2 * pp - prev.high;
  const r2 = pp + (prev.high - prev.low);
  const s2 = pp - (prev.high - prev.low);
  const r3 = prev.high + 2 * (pp - prev.low);
  const s3 = prev.low - 2 * (prev.high - pp);
  return { pp, r1, r2, r3, s1, s2, s3 };
}

// ===== OBV =====
export function obv(candles: Candle[]): number[] {
  const out: number[] = [0];
  for (let i = 1; i < candles.length; i++) {
    const prev = out[i - 1]!;
    const v = candles[i]!.volume || 1;
    if (candles[i]!.close > candles[i - 1]!.close) out.push(prev + v);
    else if (candles[i]!.close < candles[i - 1]!.close) out.push(prev - v);
    else out.push(prev);
  }
  return out;
}

// ===== Candle pattern detection =====
function bodySize(c: Candle) { return Math.abs(c.close - c.open); }
function range(c: Candle) { return c.high - c.low; }
function upperWick(c: Candle) { return c.high - Math.max(c.open, c.close); }
function lowerWick(c: Candle) { return Math.min(c.open, c.close) - c.low; }
function isBull(c: Candle) { return c.close > c.open; }
function isBear(c: Candle) { return c.close < c.open; }

export function detectCandlePatterns(candles: Candle[]): PatternKey[] {
  const out: PatternKey[] = [];
  const n = candles.length;
  if (n < 3) return out;
  const c1 = candles[n - 3]!;
  const c2 = candles[n - 2]!;
  const c3 = candles[n - 1]!;

  // Doji on last
  if (range(c3) > 0 && bodySize(c3) <= range(c3) * 0.1) {
    // doji isn't directional but flag indecision via pin patterns below
  }

  // Hammer (bullish pin)
  if (isBull(c3) || isBear(c3)) {
    if (lowerWick(c3) > bodySize(c3) * 2 && upperWick(c3) < bodySize(c3) * 0.5) out.push("pin_bull");
    if (upperWick(c3) > bodySize(c3) * 2 && lowerWick(c3) < bodySize(c3) * 0.5) out.push("pin_bear");
  }

  // Engulfing
  if (isBull(c3) && isBear(c2) && bodySize(c3) > bodySize(c2) && c3.close > c2.open && c3.open < c2.close) out.push("engulfing_bull");
  if (isBear(c3) && isBull(c2) && bodySize(c3) > bodySize(c2) && c3.close < c2.open && c3.open > c2.close) out.push("engulfing_bear");

  // Morning star pattern → bullish, treat as engulfing_bull boost (no separate key)
  if (isBear(c1) && bodySize(c2) < bodySize(c1) * 0.5 && isBull(c3) && c3.close > (c1.open + c1.close) / 2) {
    if (!out.includes("engulfing_bull")) out.push("engulfing_bull");
  }
  // Evening star
  if (isBull(c1) && bodySize(c2) < bodySize(c1) * 0.5 && isBear(c3) && c3.close < (c1.open + c1.close) / 2) {
    if (!out.includes("engulfing_bear")) out.push("engulfing_bear");
  }

  return out;
}

// ===== Per-indicator verdict (BUY/SELL/NEUTRAL with weight) =====
export type IndicatorVerdict = "BUY" | "SELL" | "NEUTRAL";

export interface IndicatorReading {
  key: string;
  nameKey: string;
  reading: string; // human display, e.g. "RSI 62"
  verdict: IndicatorVerdict;
  weight: number; // 0..100 contribution to overall confidence
}

export function indicatorReadings(args: {
  closes: number[];
  emaFastLast: number; emaSlowLast: number; emaTrendLast: number;
  rsiLast: number; adxLast: number; macdHistLast: number;
  bbUpper: number; bbLower: number; bbMid: number; price: number;
  stochK: number; stochD: number; cciLast: number; mfiLast: number; willR: number;
  tenkan: number; kijun: number; obvDelta: number; vwapLast: number;
  hmaLast: number; smaLast: number;
  fibNearest?: { ratio: number; price: number } | null;
  patterns: PatternKey[];
}): IndicatorReading[] {
  const r: IndicatorReading[] = [];
  const v = (verdict: IndicatorVerdict, w: number, key: string, nameKey: string, reading: string): IndicatorReading => ({ key, nameKey, reading, verdict, weight: w });

  // EMA cross
  r.push(v(args.emaFastLast > args.emaSlowLast ? "BUY" : args.emaFastLast < args.emaSlowLast ? "SELL" : "NEUTRAL", 8, "ema_cross", "ind_ema_cross", `${args.emaFastLast.toFixed(4)}/${args.emaSlowLast.toFixed(4)}`));
  // EMA trend (price vs EMA200)
  r.push(v(args.price > args.emaTrendLast ? "BUY" : "SELL", 8, "ema_trend", "ind_ema_trend", `Px ${args.price > args.emaTrendLast ? "above" : "below"} EMA200`));
  // SMA
  r.push(v(args.price > args.smaLast ? "BUY" : "SELL", 4, "sma", "ind_sma", `SMA ${args.smaLast.toFixed(4)}`));
  // HMA
  r.push(v(args.price > args.hmaLast ? "BUY" : "SELL", 5, "hma", "ind_hma", `HMA ${args.hmaLast.toFixed(4)}`));
  // VWAP
  r.push(v(args.price > args.vwapLast ? "BUY" : "SELL", 5, "vwap", "ind_vwap", `VWAP ${args.vwapLast.toFixed(4)}`));
  // RSI
  const rsiV: IndicatorVerdict = args.rsiLast > 60 ? "BUY" : args.rsiLast < 40 ? "SELL" : args.rsiLast > 50 ? "BUY" : "SELL";
  r.push(v(args.rsiLast > 70 ? "SELL" : args.rsiLast < 30 ? "BUY" : rsiV, 8, "rsi", "ind_rsi", `RSI ${args.rsiLast.toFixed(1)}`));
  // MACD
  r.push(v(args.macdHistLast > 0 ? "BUY" : args.macdHistLast < 0 ? "SELL" : "NEUTRAL", 7, "macd", "ind_macd", `MACD ${args.macdHistLast.toFixed(5)}`));
  // ADX (strength filter — verdict echoes EMA cross)
  const adxStrong = args.adxLast >= 22;
  r.push(v(adxStrong ? (args.emaFastLast > args.emaSlowLast ? "BUY" : "SELL") : "NEUTRAL", 6, "adx", "ind_adx", `ADX ${args.adxLast.toFixed(1)}`));
  // Bollinger
  let bbV: IndicatorVerdict = "NEUTRAL";
  if (args.price > args.bbUpper) bbV = "SELL";
  else if (args.price < args.bbLower) bbV = "BUY";
  else bbV = args.price > args.bbMid ? "BUY" : "SELL";
  r.push(v(bbV, 5, "bb", "ind_bb", `BB ${args.price > args.bbMid ? "upper" : "lower"} half`));
  // Stochastic
  let stV: IndicatorVerdict = "NEUTRAL";
  if (args.stochK > 80 && args.stochD > 80) stV = "SELL";
  else if (args.stochK < 20 && args.stochD < 20) stV = "BUY";
  else stV = args.stochK > args.stochD ? "BUY" : "SELL";
  r.push(v(stV, 6, "stoch", "ind_stoch", `K ${args.stochK.toFixed(0)} D ${args.stochD.toFixed(0)}`));
  // CCI
  r.push(v(args.cciLast > 100 ? "BUY" : args.cciLast < -100 ? "SELL" : args.cciLast > 0 ? "BUY" : "SELL", 5, "cci", "ind_cci", `CCI ${args.cciLast.toFixed(0)}`));
  // MFI
  r.push(v(args.mfiLast > 80 ? "SELL" : args.mfiLast < 20 ? "BUY" : args.mfiLast > 50 ? "BUY" : "SELL", 5, "mfi", "ind_mfi", `MFI ${args.mfiLast.toFixed(1)}`));
  // Williams %R
  r.push(v(args.willR < -80 ? "BUY" : args.willR > -20 ? "SELL" : args.willR > -50 ? "BUY" : "SELL", 4, "willr", "ind_willr", `%R ${args.willR.toFixed(1)}`));
  // Ichimoku
  r.push(v(args.tenkan > args.kijun ? "BUY" : args.tenkan < args.kijun ? "SELL" : "NEUTRAL", 6, "ichi", "ind_ichi", `T/K ${args.tenkan.toFixed(4)}`));
  // OBV momentum
  r.push(v(args.obvDelta > 0 ? "BUY" : args.obvDelta < 0 ? "SELL" : "NEUTRAL", 4, "obv", "ind_obv", `OBV ${args.obvDelta > 0 ? "rising" : "falling"}`));
  // Fibonacci proximity (most-recent retracement)
  if (args.fibNearest) {
    const dist = Math.abs(args.price - args.fibNearest.price);
    const isClose = dist < (args.bbUpper - args.bbLower) * 0.15;
    let fibV: IndicatorVerdict = "NEUTRAL";
    if (isClose) {
      if (args.fibNearest.ratio === 0.382 || args.fibNearest.ratio === 0.5 || args.fibNearest.ratio === 0.618) {
        fibV = args.price > args.emaSlowLast ? "BUY" : "SELL";
      }
    }
    r.push(v(fibV, isClose ? 6 : 2, "fib", "ind_fib", `Fib ${(args.fibNearest.ratio * 100).toFixed(1)}%`));
  }
  // Patterns
  if (args.patterns.includes("engulfing_bull") || args.patterns.includes("pin_bull") || args.patterns.includes("fvg_bull") || args.patterns.includes("bos_up")) {
    r.push(v("BUY", 7, "pattern", "ind_pattern", "Bullish setup"));
  } else if (args.patterns.includes("engulfing_bear") || args.patterns.includes("pin_bear") || args.patterns.includes("fvg_bear") || args.patterns.includes("bos_down")) {
    r.push(v("SELL", 7, "pattern", "ind_pattern", "Bearish setup"));
  } else {
    r.push(v("NEUTRAL", 2, "pattern", "ind_pattern", "No strong pattern"));
  }
  return r;
}

export function aggregateConfidence(readings: IndicatorReading[]): { direction: IndicatorVerdict; confidence: number; reversalProb: number } {
  let buyW = 0, sellW = 0, neutW = 0;
  for (const r of readings) {
    if (r.verdict === "BUY") buyW += r.weight;
    else if (r.verdict === "SELL") sellW += r.weight;
    else neutW += r.weight;
  }
  const total = buyW + sellW + neutW || 1;
  const dominantW = Math.max(buyW, sellW);
  const direction: IndicatorVerdict = buyW === sellW ? "NEUTRAL" : buyW > sellW ? "BUY" : "SELL";
  const conf = Math.round((dominantW / total) * 100);
  // Reversal probability: how strong the opposite side is plus neutrality
  const opp = direction === "BUY" ? sellW : direction === "SELL" ? buyW : (buyW + sellW) / 2;
  const reversalProb = Math.round(((opp + neutW * 0.4) / total) * 100);
  return { direction, confidence: conf, reversalProb };
}

// Back-compat helper: factor scores from readings
export function readingsToFactors(readings: IndicatorReading[]): FactorScore[] {
  const f: FactorScore[] = [];
  const trend = readings.find((r) => r.key === "ema_trend");
  if (trend) f.push({ name: "trend", score: trend.verdict === "BUY" ? 2 : trend.verdict === "SELL" ? -2 : 0 });
  const rsi = readings.find((r) => r.key === "rsi");
  if (rsi) f.push({ name: "momentum", score: rsi.verdict === "BUY" ? 1 : rsi.verdict === "SELL" ? -1 : 0 });
  return f;
}

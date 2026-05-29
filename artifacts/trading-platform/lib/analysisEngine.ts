import {
  buildIndicators, detectFVGs, detectLiquidity, detectSR, detectStructure, ema, sma, swings,
} from "./indicators";
import {
  IndicatorReading, IndicatorVerdict, aggregateConfidence, cci, detectCandlePatterns,
  fibonacci, hma, ichimoku, indicatorReadings, mfi, obv, pivotPoints, stochastic, williamsR,
} from "./indicators_advanced";
import { generateCandles } from "./mockData";
import { getModePreset } from "./modeSettings";
import { symbolMeta } from "./symbols";
import {
  Analysis, Candle, Direction, KillZone, MarketSymbol, OrderBlock, PatternKey,
  PremiumDiscountZone, ReasonKey, Signal, SignalState, Timeframe, TradingMode,
} from "./types";

export interface DeepAnalysis extends Analysis {
  readings: IndicatorReading[];
  reversalProb: number;
  fib: ReturnType<typeof fibonacci>;
  pivots: ReturnType<typeof pivotPoints>;
  reliability: number;
}

// ---- Order Block Detection ----
function detectOrderBlocks(candles: Candle[], structure: Analysis["structure"]): OrderBlock[] {
  const obs: OrderBlock[] = [];
  if (candles.length < 10) return obs;

  // For each BOS/CHoCH event, the last opposite-direction candle before the event is an OB
  for (const sp of structure) {
    const idx = candles.findIndex((c) => c.time >= sp.time);
    if (idx < 3) continue;

    const isBull = sp.kind === "bos_up" || sp.kind === "choch_up";

    // Look back for the last bearish candle before a bullish BOS (demand OB)
    // or last bullish candle before a bearish BOS (supply OB)
    let obIdx = -1;
    for (let j = idx - 1; j >= Math.max(0, idx - 8); j--) {
      const c = candles[j]!;
      if (isBull && c.close < c.open) { obIdx = j; break; }
      if (!isBull && c.close > c.open) { obIdx = j; break; }
    }
    if (obIdx < 0) continue;

    const obCandle = candles[obIdx]!;
    const top = Math.max(obCandle.open, obCandle.close, obCandle.high);
    const bottom = Math.min(obCandle.open, obCandle.close, obCandle.low);
    const mid = (top + bottom) / 2;

    // Check if mitigated (price came back to the zone)
    let mitigated = false;
    for (let j = obIdx + 1; j < candles.length; j++) {
      const c = candles[j]!;
      if (isBull && c.low <= mid) { mitigated = true; break; }
      if (!isBull && c.high >= mid) { mitigated = true; break; }
    }

    // Detect sweep OB (preceded by liquidity sweep)
    const sweepOB = obIdx > 0 && (() => {
      const prev = candles[obIdx - 1]!;
      const prevPrev = obIdx > 1 ? candles[obIdx - 2]! : prev;
      if (isBull) return prev.low < prevPrev.low; // prior candle swept a low
      return prev.high > prevPrev.high;           // prior candle swept a high
    })();

    // Strength score (1..5)
    const bodySize = Math.abs(obCandle.close - obCandle.open);
    const totalRange = obCandle.high - obCandle.low;
    const bodyCoverage = totalRange > 0 ? bodySize / totalRange : 0.5;
    const strength = Math.max(1, Math.min(5, Math.round(
      (sweepOB ? 2 : 0) + bodyCoverage * 2 + (sp.kind.startsWith("choch") ? 1 : 0)
    )));

    obs.push({
      top, bottom, mid,
      startTime: obCandle.time,
      type: isBull ? "bull" : "bear",
      strength,
      mitigated,
      sweepOB,
      kind: "swing",
    });
  }

  // Internal OBs: smaller swings not in structure list
  const closes = candles.map((c) => c.close);
  const emaFast = ema(closes, 9);
  for (let i = 5; i < candles.length - 5; i++) {
    const c = candles[i]!;
    const before = candles[i - 1]!;
    const after = candles[i + 1]!;
    // Local impulse: candle moves strongly then reverses
    const isBullImpulse = after.close > after.open && c.close < c.open && after.close > c.high;
    const isBearImpulse = after.close < after.open && c.close > c.open && after.close < c.low;
    if (!isBullImpulse && !isBearImpulse) continue;

    const top = Math.max(c.open, c.close, c.high);
    const bottom = Math.min(c.open, c.close, c.low);
    const mid = (top + bottom) / 2;
    const alreadyExists = obs.some((ob) => Math.abs(ob.mid - mid) < mid * 0.001);
    if (alreadyExists) continue;

    let mitigated = false;
    for (let j = i + 1; j < candles.length; j++) {
      const nc = candles[j]!;
      if (isBullImpulse && nc.low <= mid) { mitigated = true; break; }
      if (isBearImpulse && nc.high >= mid) { mitigated = true; break; }
    }

    obs.push({
      top, bottom, mid, startTime: c.time,
      type: isBullImpulse ? "bull" : "bear",
      strength: 2,
      mitigated,
      sweepOB: false,
      kind: "internal",
    });
  }

  // Keep only last 12 (6 bull, 6 bear), prioritizing unmitigated + strong
  const sorted = obs
    .filter((ob) => !ob.mitigated)
    .sort((a, b) => b.strength - a.strength || b.startTime - a.startTime)
    .slice(0, 10);

  // Add a few mitigated ones for reference
  const mitigated = obs
    .filter((ob) => ob.mitigated)
    .sort((a, b) => b.startTime - a.startTime)
    .slice(0, 3);

  return [...sorted, ...mitigated];
}

// ---- Premium / Discount Zone ----
function detectPremiumDiscount(candles: Candle[]): PremiumDiscountZone | null {
  if (candles.length < 20) return null;
  const len = candles.length;
  const lookback = Math.min(80, len);
  const slice = candles.slice(len - lookback);

  let swingHigh = -Infinity, swingLow = Infinity;
  for (const c of slice) {
    if (c.high > swingHigh) swingHigh = c.high;
    if (c.low < swingLow) swingLow = c.low;
  }
  if (swingHigh <= swingLow) return null;

  const eq = (swingHigh + swingLow) / 2;
  const currentPrice = candles[len - 1]!.close;
  const range = swingHigh - swingLow;
  const currentPct = ((currentPrice - eq) / (range / 2)) * 100;

  const currentZone: PremiumDiscountZone["currentZone"] =
    currentPrice > eq + range * 0.1 ? "premium" :
    currentPrice < eq - range * 0.1 ? "discount" : "equilibrium";

  return {
    swingHigh, swingLow, eq,
    premiumTop: swingHigh,
    discountBottom: swingLow,
    currentZone,
    currentPct: Math.round(currentPct),
  };
}

// ---- Kill Zones (London/NY session boxes) ----
function detectKillZones(candles: Candle[]): KillZone[] {
  if (!candles.length) return [];
  const last = candles[candles.length - 1]!;
  const nowMs = last.time;
  const nowHour = new Date(nowMs).getUTCHours();

  const sessions = [
    { name: "London", startHour: 7, endHour: 10, color: "#3B82F6" },
    { name: "New York", startHour: 13, endHour: 16, color: "#EF4444" },
    { name: "Asian", startHour: 0, endHour: 3, color: "#F59E0B" },
  ];

  return sessions.map((s) => {
    const active = nowHour >= s.startHour && nowHour < s.endHour;
    // Find candles in this session window from last 24h
    const cutoff = nowMs - 24 * 3600 * 1000;
    const sessionCandles = candles.filter((c) => {
      const h = new Date(c.time).getUTCHours();
      return c.time >= cutoff && h >= s.startHour && h < s.endHour;
    });
    const high = sessionCandles.length ? Math.max(...sessionCandles.map((c) => c.high)) : last.close;
    const low = sessionCandles.length ? Math.min(...sessionCandles.map((c) => c.low)) : last.close;
    return { ...s, high, low, active };
  });
}

// ---- Equal Highs/Lows detection ----
function detectEQHL(candles: Candle[]): { eqh: number[]; eql: number[] } {
  const eqh: number[] = [];
  const eql: number[] = [];
  const tolerance = 0.001; // 0.1%
  const len = candles.length;
  const lookback = Math.min(40, len);

  for (let i = len - lookback; i < len - 2; i++) {
    for (let j = i + 2; j < len; j++) {
      const hi = candles[i]!.high, hj = candles[j]!.high;
      if (Math.abs(hi - hj) / Math.max(hi, hj) < tolerance) {
        if (!eqh.some((p) => Math.abs(p - hi) / hi < tolerance * 2)) eqh.push((hi + hj) / 2);
      }
      const li = candles[i]!.low, lj = candles[j]!.low;
      if (Math.abs(li - lj) / Math.max(li, lj) < tolerance) {
        if (!eql.some((p) => Math.abs(p - li) / li < tolerance * 2)) eql.push((li + lj) / 2);
      }
    }
  }
  return { eqh: eqh.slice(0, 3), eql: eql.slice(0, 3) };
}

export function analyzeDeep(args: {
  symbol: MarketSymbol; tf: Timeframe; mode: TradingMode; candles?: Candle[];
}): DeepAnalysis {
  const preset = getModePreset(args.mode);
  const candles = args.candles && args.candles.length > 30
    ? args.candles : generateCandles(args.symbol, args.tf, 240);
  const closes = candles.map((c) => c.close);

  const indicators = buildIndicators(candles, preset.rsiPeriod, preset.emaRsiPeriod);
  const sw = swings(candles, preset.swingLength);
  const zones = detectSR(candles, sw);
  const fvgs = detectFVGs(candles);
  const structure = detectStructure(sw);
  const liquidity = detectLiquidity(sw);

  const patterns: PatternKey[] = [...detectCandlePatterns(candles)];
  const lastStruct = structure[structure.length - 1];
  if (lastStruct) patterns.push(lastStruct.kind);
  const lastFvg = fvgs[fvgs.length - 1];
  if (lastFvg) patterns.push(lastFvg.type === "bull" ? "fvg_bull" : "fvg_bear");

  // SMC features
  const orderBlocks = detectOrderBlocks(candles, structure);
  const premiumDiscount = detectPremiumDiscount(candles);
  const killZones = detectKillZones(candles);
  const { eqh, eql } = detectEQHL(candles);
  if (eqh.length) patterns.push("eqh");
  if (eql.length) patterns.push("eql");

  // Add OB pattern flags
  const lastBullOB = orderBlocks.find((ob) => ob.type === "bull" && !ob.mitigated);
  const lastBearOB = orderBlocks.find((ob) => ob.type === "bear" && !ob.mitigated);
  if (lastBullOB) patterns.push("ob_bull");
  if (lastBearOB) patterns.push("ob_bear");

  const st = stochastic(candles, 14, 3);
  const cciVals = cci(candles, 20);
  const mfiVals = mfi(candles, 14);
  const willR = williamsR(candles, 14);
  const ichi = ichimoku(candles);
  const fib = fibonacci(candles, 80);
  const hmaVals = hma(closes, 21);
  const smaVals = sma(closes, 50);
  const obvVals = obv(candles);
  const pivots = pivotPoints(candles);

  const last = candles[candles.length - 1]!;
  const i = candles.length - 1;
  const fibNearest = fib
    ? fib.levels.reduce<{ ratio: number; price: number; dist: number } | null>((acc, lv) => {
        const d = Math.abs(last.close - lv.price);
        if (!acc || d < acc.dist) return { ratio: lv.ratio, price: lv.price, dist: d };
        return acc;
      }, null)
    : null;

  const readings = indicatorReadings({
    closes,
    emaFastLast: indicators.ema[1]!.values[i]!,
    emaSlowLast: indicators.ema[2]!.values[i]!,
    emaTrendLast: indicators.ema[3]!.values[i]!,
    rsiLast: indicators.rsi[i]!,
    adxLast: indicators.adx[i]!,
    macdHistLast: indicators.macd.hist[i]!,
    bbUpper: indicators.bb.upper[i]!,
    bbLower: indicators.bb.lower[i]!,
    bbMid: indicators.bb.middle[i]!,
    price: last.close,
    stochK: st.k[i]!,
    stochD: st.d[i]!,
    cciLast: cciVals[i]!,
    mfiLast: mfiVals[i]!,
    willR: willR[i]!,
    tenkan: ichi.tenkan[i]!,
    kijun: ichi.kijun[i]!,
    obvDelta: (obvVals[i] ?? 0) - (obvVals[Math.max(0, i - 10)] ?? 0),
    vwapLast: indicators.vwap[i]!,
    hmaLast: hmaVals[i]!,
    smaLast: smaVals[i]!,
    fibNearest,
    patterns,
  });

  const agg = aggregateConfidence(readings);
  const adxFactor = Math.min(1, indicators.adx[i]! / 30);
  const reliability = Math.round(agg.confidence * (1 - agg.reversalProb / 200) * (0.6 + 0.4 * adxFactor));

  return {
    candles, indicators, zones, fvgs, structure, liquidity, patterns,
    orderBlocks, premiumDiscount, killZones,
    readings, reversalProb: agg.reversalProb, fib, pivots, reliability,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function buildSignalFromDeep(args: {
  symbol: MarketSymbol; tf: Timeframe; mode: TradingMode; deep: DeepAnalysis;
}): Signal {
  const preset = getModePreset(args.mode);
  const meta = symbolMeta(args.symbol);
  const a = args.deep;
  const candles = a.candles;
  const last = candles[candles.length - 1]!;
  const price = last.close;
  const atrLast = a.indicators.atr[a.indicators.atr.length - 1] || meta.basePrice * meta.volatility;

  const verdict = aggregateConfidence(a.readings);
  const direction: Direction = verdict.direction === "BUY" ? "BUY" : verdict.direction === "SELL" ? "SELL" : "NEUTRAL";

  const slDist = atrLast * preset.slAtrMul;
  const isBuy = direction === "BUY";
  const isSell = direction === "SELL";

  const entry = price;
  const sl = isBuy ? price - slDist : isSell ? price + slDist : price;
  let tp1 = isBuy ? price + atrLast * preset.tp1AtrMul : isSell ? price - atrLast * preset.tp1AtrMul : price;
  let tp2 = isBuy ? price + atrLast * preset.tp2AtrMul : isSell ? price - atrLast * preset.tp2AtrMul : price;
  let tp3 = isBuy ? price + atrLast * preset.tp3AtrMul : isSell ? price - atrLast * preset.tp3AtrMul : price;

  // Minimum distances that preserve minRR — S/R snapping must never violate this
  const minTp1Dist = slDist * preset.minRR;
  const minTp2Dist = slDist * preset.minRR * 1.8;
  const minTp3Dist = slDist * preset.minRR * 3.0;

  // Use S/R or OB zones for TPs but only zones that are FAR ENOUGH away
  if (isBuy) {
    const res = a.zones.resistance.map((r) => r.price).filter((p) => p > price + minTp1Dist).sort((x, y) => x - y);
    const res2 = a.zones.resistance.map((r) => r.price).filter((p) => p > price + minTp2Dist).sort((x, y) => x - y);
    const bearOB = a.orderBlocks.find((ob) => ob.type === "bear" && !ob.mitigated && ob.bottom > price + minTp3Dist);
    if (res[0] && res[0] < tp1) tp1 = res[0];
    if (res2[0] && res2[0] < tp2) tp2 = res2[0];
    if (bearOB && bearOB.bottom < tp3) tp3 = bearOB.bottom;
    // Enforce minimum distances
    tp1 = Math.max(tp1, price + minTp1Dist);
    tp2 = Math.max(tp2, price + minTp2Dist);
    tp3 = Math.max(tp3, price + minTp3Dist);
  } else if (isSell) {
    const sup = a.zones.support.map((r) => r.price).filter((p) => p < price - minTp1Dist).sort((x, y) => y - x);
    const sup2 = a.zones.support.map((r) => r.price).filter((p) => p < price - minTp2Dist).sort((x, y) => y - x);
    const bullOB = a.orderBlocks.find((ob) => ob.type === "bull" && !ob.mitigated && ob.top < price - minTp3Dist);
    if (sup[0] && sup[0] > tp1) tp1 = sup[0];
    if (sup2[0] && sup2[0] > tp2) tp2 = sup2[0];
    if (bullOB && bullOB.top > tp3) tp3 = bullOB.top;
    // Enforce minimum distances
    tp1 = Math.min(tp1, price - minTp1Dist);
    tp2 = Math.min(tp2, price - minTp2Dist);
    tp3 = Math.min(tp3, price - minTp3Dist);
  }

  const rr = Math.abs(tp1 - entry) / Math.max(Math.abs(entry - sl), 1e-9);
  let state: SignalState = "NEUTRAL";
  const conf = verdict.confidence;
  const adxLast = a.indicators.adx[a.indicators.adx.length - 1] || 0;
  const rsiLast = a.indicators.rsi[a.indicators.rsi.length - 1] || 50;

  if (direction === "NEUTRAL") state = "WAIT";
  else if (rr < preset.minRR) state = "INVALID";
  else if (adxLast < preset.adxThreshold - 5) state = isBuy ? "PENDING_BUY" : "PENDING_SELL";
  else if (conf < 35) state = "WAIT";
  else if ((isBuy && rsiLast > 78) || (isSell && rsiLast < 22)) state = "HIGH_RISK";
  else state = direction;

  const reasons: ReasonKey[] = [];
  for (const r of a.readings) {
    if (r.verdict === direction && direction !== "NEUTRAL") {
      if (r.key === "ema_trend" || r.key === "ema_cross" || r.key === "sma" || r.key === "hma") reasons.push("trend_aligned");
      else if (r.key === "rsi") reasons.push(rsiLast > 50 ? "rsi_overbought" : "rsi_oversold");
      else if (r.key === "adx") reasons.push("adx_strong");
    }
  }
  if (a.patterns.includes("fvg_bull") || a.patterns.includes("fvg_bear")) reasons.push("fvg_present");
  if (a.patterns.includes("bos_up") || a.patterns.includes("bos_down")) reasons.push("bos_confirmed");
  if (a.patterns.includes("ob_bull") && isBuy) reasons.push("ob_demand_zone");
  if (a.patterns.includes("ob_bear") && isSell) reasons.push("ob_supply_zone");
  if (a.premiumDiscount?.currentZone === "discount" && isBuy) reasons.push("discount_zone");
  if (a.premiumDiscount?.currentZone === "premium" && isSell) reasons.push("premium_zone");
  if (a.killZones.some((kz) => kz.active)) reasons.push("kill_zone_active");
  if (a.zones.support[0] && Math.abs(price - a.zones.support[0]!.price) < atrLast * 1.2) reasons.push("near_support");
  if (a.zones.resistance[0] && Math.abs(price - a.zones.resistance[0]!.price) < atrLast * 1.2) reasons.push("near_resistance");
  reasons.push(rr >= preset.minRR ? "rr_acceptable" : "rr_low");

  return {
    id: `${args.symbol}-${args.tf}-${String(args.mode).replace(/\s+/g, "")}-${last.time}`,
    symbol: args.symbol, timeframe: args.tf, mode: args.mode,
    state, direction, confidence: clamp(conf, 0, 100),
    entry, sl, tp1, tp2, tp3,
    rr: Number(rr.toFixed(2)),
    invalidationPrice: sl, invalidationKey: "structure_break",
    reasons: Array.from(new Set(reasons)),
    factorScores: a.readings.slice(0, 9).map((r, idx) => ({
      name: (["trend", "structure", "momentum", "volatility", "liquidity", "volume", "support_resistance", "mtf_confluence", "pattern"] as const)[idx]!,
      score: r.verdict === "BUY" ? 2 : r.verdict === "SELL" ? -2 : 0,
    })),
    patterns: a.patterns,
    timestamp: last.time,
  };
}

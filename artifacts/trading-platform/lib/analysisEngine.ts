import {
  buildIndicators,
  detectFVGs,
  detectLiquidity,
  detectSR,
  detectStructure,
  ema,
  sma,
  swings,
} from "./indicators";
import {
  IndicatorReading,
  IndicatorVerdict,
  aggregateConfidence,
  cci,
  detectCandlePatterns,
  fibonacci,
  hma,
  ichimoku,
  indicatorReadings,
  mfi,
  obv,
  pivotPoints,
  stochastic,
  williamsR,
} from "./indicators_advanced";
import { generateCandles } from "./mockData";
import { getModePreset } from "./modeSettings";
import { symbolMeta } from "./symbols";
import {
  Analysis,
  Candle,
  Direction,
  MarketSymbol,
  PatternKey,
  ReasonKey,
  Signal,
  SignalState,
  Timeframe,
  TradingMode,
} from "./types";

export interface DeepAnalysis extends Analysis {
  readings: IndicatorReading[];
  reversalProb: number;
  fib: ReturnType<typeof fibonacci>;
  pivots: ReturnType<typeof pivotPoints>;
  reliability: number; // 0..100
}

export function analyzeDeep(args: {
  symbol: MarketSymbol;
  tf: Timeframe;
  mode: TradingMode;
  candles?: Candle[];
}): DeepAnalysis {
  const preset = getModePreset(args.mode);
  const candles = args.candles && args.candles.length > 30 ? args.candles : generateCandles(args.symbol, args.tf, 240);
  const closes = candles.map((c) => c.close);
  const indicators = buildIndicators(candles, preset.rsiPeriod, preset.emaRsiPeriod);
  const sw = swings(candles, preset.swingLength);
  const zones = detectSR(candles, sw);
  const fvgs = detectFVGs(candles);
  const structure = detectStructure(sw);
  const liquidity = detectLiquidity(sw);

  // Patterns: structure + FVG + candle patterns + engulfing already captured
  const patterns: PatternKey[] = [...detectCandlePatterns(candles)];
  const lastStruct = structure[structure.length - 1];
  if (lastStruct) patterns.push(lastStruct.kind);
  const lastFvg = fvgs[fvgs.length - 1];
  if (lastFvg) patterns.push(lastFvg.type === "bull" ? "fvg_bull" : "fvg_bear");

  // Advanced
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
  // reliability: confidence dampened by reversal & by ADX weakness
  const adxFactor = Math.min(1, indicators.adx[i]! / 30);
  const reliability = Math.round(agg.confidence * (1 - agg.reversalProb / 200) * (0.6 + 0.4 * adxFactor));

  return {
    candles, indicators, zones, fvgs, structure, liquidity, patterns,
    readings, reversalProb: agg.reversalProb, fib, pivots, reliability,
  };
}

function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }

export function buildSignalFromDeep(args: {
  symbol: MarketSymbol;
  tf: Timeframe;
  mode: TradingMode;
  deep: DeepAnalysis;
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
  // Use S/R or fib levels for TPs when present
  let tp1 = isBuy ? price + atrLast * preset.tp1AtrMul : isSell ? price - atrLast * preset.tp1AtrMul : price;
  let tp2 = isBuy ? price + atrLast * preset.tp2AtrMul : isSell ? price - atrLast * preset.tp2AtrMul : price;
  let tp3 = isBuy ? price + atrLast * preset.tp3AtrMul : isSell ? price - atrLast * preset.tp3AtrMul : price;

  if (isBuy) {
    const res = a.zones.resistance.map((r) => r.price).sort((x, y) => x - y);
    if (res[0] && res[0] > price) tp1 = Math.min(tp1, res[0]);
    if (res[1] && res[1] > price) tp2 = Math.min(tp2, res[1]);
  } else if (isSell) {
    const sup = a.zones.support.map((r) => r.price).sort((x, y) => y - x);
    if (sup[0] && sup[0] < price) tp1 = Math.max(tp1, sup[0]);
    if (sup[1] && sup[1] < price) tp2 = Math.max(tp2, sup[1]);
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
  if (a.zones.support[0] && Math.abs(price - a.zones.support[0]!.price) < atrLast * 1.2) reasons.push("near_support");
  if (a.zones.resistance[0] && Math.abs(price - a.zones.resistance[0]!.price) < atrLast * 1.2) reasons.push("near_resistance");
  reasons.push(rr >= preset.minRR ? "rr_acceptable" : "rr_low");

  return {
    id: `${args.symbol}-${args.tf}-${String(args.mode).replace(/\s+/g, "")}-${last.time}`,
    symbol: args.symbol,
    timeframe: args.tf,
    mode: args.mode,
    state,
    direction,
    confidence: clamp(conf, 0, 100),
    entry, sl, tp1, tp2, tp3,
    rr: Number(rr.toFixed(2)),
    invalidationPrice: sl,
    invalidationKey: "structure_break",
    reasons: Array.from(new Set(reasons)),
    factorScores: a.readings.slice(0, 9).map((r, idx) => ({
      name: (["trend", "structure", "momentum", "volatility", "liquidity", "volume", "support_resistance", "mtf_confluence", "pattern"] as const)[idx]!,
      score: r.verdict === "BUY" ? 2 : r.verdict === "SELL" ? -2 : 0,
    })),
    patterns: a.patterns,
    timestamp: last.time,
  };
}

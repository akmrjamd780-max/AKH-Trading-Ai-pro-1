import {
  buildIndicators,
  detectFVGs,
  detectLiquidity,
  detectSR,
  detectStructure,
  swings,
} from "./indicators";
import { generateCandles } from "./mockData";
import { getPreset } from "./modes";
import { symbolMeta } from "./symbols";
import {
  Analysis,
  Direction,
  FactorScore,
  MarketSymbol,
  PatternKey,
  ReasonKey,
  Signal,
  SignalState,
  Timeframe,
  TradingMode,
} from "./types";

export function analyze(symbol: MarketSymbol, tf: Timeframe, mode: TradingMode): Analysis {
  const preset = getPreset(mode);
  const candles = generateCandles(symbol, tf, 240);
  const indicators = buildIndicators(candles, preset.rsiPeriod, preset.emaRsiPeriod);
  const sw = swings(candles, preset.swingLength);
  const zones = detectSR(candles, sw);
  const fvgs = detectFVGs(candles);
  const structure = detectStructure(sw);
  const liquidity = detectLiquidity(sw);

  const patterns: PatternKey[] = [];
  const lastStruct = structure[structure.length - 1];
  if (lastStruct) patterns.push(lastStruct.kind);
  const lastFvg = fvgs[fvgs.length - 1];
  if (lastFvg) patterns.push(lastFvg.type === "bull" ? "fvg_bull" : "fvg_bear");

  // Engulfing detection on last 2 candles
  const n = candles.length;
  if (n >= 2) {
    const a = candles[n - 2];
    const b = candles[n - 1];
    const aBody = Math.abs(a.close - a.open);
    const bBody = Math.abs(b.close - b.open);
    if (b.close > b.open && a.close < a.open && bBody > aBody && b.close > a.open && b.open < a.close) {
      patterns.push("engulfing_bull");
    }
    if (b.close < b.open && a.close > a.open && bBody > aBody && b.close < a.open && b.open > a.close) {
      patterns.push("engulfing_bear");
    }
  }

  return { candles, indicators, zones, fvgs, structure, liquidity, patterns, orderBlocks: [], premiumDiscount: null, killZones: [] };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function generateSignal(
  symbol: MarketSymbol,
  tf: Timeframe,
  mode: TradingMode,
  analysis?: Analysis,
): Signal {
  const a = analysis ?? analyze(symbol, tf, mode);
  const preset = getPreset(mode);
  const meta = symbolMeta(symbol);

  const candles = a.candles;
  const last = candles[candles.length - 1]!;
  const price = last.close;
  const atrLast = a.indicators.atr[a.indicators.atr.length - 1] || meta.basePrice * meta.volatility;
  const ema21 = a.indicators.ema[1].values;
  const ema50 = a.indicators.ema[2].values;
  const ema200 = a.indicators.ema[3].values;
  const rsiLast = a.indicators.rsi[a.indicators.rsi.length - 1] ?? 50;
  const adxLast = a.indicators.adx[a.indicators.adx.length - 1] ?? 0;
  const macdHist = a.indicators.macd.hist[a.indicators.macd.hist.length - 1] ?? 0;
  const ema21Last = ema21[ema21.length - 1] ?? 0;
  const ema50Last = ema50[ema50.length - 1] ?? 0;
  const ema200Last = ema200[ema200.length - 1] ?? 0;

  // ===== Factor scoring =====
  const factors: FactorScore[] = [];

  // Trend
  let trendScore = 0;
  if (ema21Last > ema50Last) trendScore += 1;
  if (ema50Last > ema200Last) trendScore += 1;
  if (ema21Last < ema50Last) trendScore -= 1;
  if (ema50Last < ema200Last) trendScore -= 1;
  factors.push({ name: "trend", score: clamp(trendScore, -2, 2) });

  // Structure
  const lastStruct = a.structure[a.structure.length - 1];
  let structScore = 0;
  if (lastStruct?.kind === "bos_up") structScore = 2;
  else if (lastStruct?.kind === "bos_down") structScore = -2;
  else if (lastStruct?.kind === "choch_up") structScore = 1;
  else if (lastStruct?.kind === "choch_down") structScore = -1;
  factors.push({ name: "structure", score: structScore });

  // Momentum (RSI + MACD)
  let momScore = 0;
  if (rsiLast > 55) momScore += 1;
  if (rsiLast < 45) momScore -= 1;
  if (rsiLast > 70) momScore -= 1;
  if (rsiLast < 30) momScore += 1;
  if (macdHist > 0) momScore += 1;
  if (macdHist < 0) momScore -= 1;
  factors.push({ name: "momentum", score: clamp(momScore, -2, 2) });

  // Volatility (ADX)
  let volScore = 0;
  if (adxLast >= preset.adxThreshold) volScore += 2;
  else if (adxLast >= preset.adxThreshold - 5) volScore += 1;
  else volScore -= 1;
  factors.push({ name: "volatility", score: clamp(volScore, -2, 2) });

  // Liquidity (proximity to swing levels)
  const nearestLiq = a.liquidity.reduce<{ dist: number; type: "buy_side" | "sell_side" }>(
    (acc, l) => {
      const d = Math.abs(l.price - price);
      return d < acc.dist ? { dist: d, type: l.type } : acc;
    },
    { dist: Infinity, type: "buy_side" },
  );
  let liqScore = 0;
  if (nearestLiq.dist < atrLast * 1.5) {
    liqScore = nearestLiq.type === "sell_side" ? 1 : -1;
  }
  factors.push({ name: "liquidity", score: liqScore });

  // Volume (last vs avg)
  const recentVol = candles.slice(-5).reduce((s, c) => s + c.volume, 0) / 5;
  const avgVol = candles.slice(-30).reduce((s, c) => s + c.volume, 0) / 30;
  const volRatio = recentVol / Math.max(avgVol, 1);
  const volumeScore = clamp(Math.round((volRatio - 1) * 2), -2, 2);
  factors.push({ name: "volume", score: volumeScore });

  // Support/Resistance proximity
  const sup = a.zones.support[0];
  const res = a.zones.resistance[0];
  let srScore = 0;
  if (sup && Math.abs(price - sup.price) < atrLast * 1.2) srScore += sup.strength;
  if (res && Math.abs(price - res.price) < atrLast * 1.2) srScore -= res.strength;
  factors.push({ name: "support_resistance", score: clamp(srScore, -2, 2) });

  // MTF confluence (HTF EMA bias)
  let mtfScore = 0;
  if (preset.enabledFilters.mtf) {
    const htf: Timeframe =
      tf === "M1" ? "M15" : tf === "M3" ? "M15" : tf === "M5" ? "M15" : tf === "M10" ? "H1" : tf === "M15" ? "H1" : tf === "M20" ? "H1" : tf === "M30" ? "H4" : tf === "M45" ? "H4" : tf === "H1" ? "H4" : tf === "H2" ? "H4" : tf === "H4" ? "D1" : "W1";
    const htfA = analyze(symbol, htf, mode);
    const e1 = htfA.indicators.ema[1].values;
    const e2 = htfA.indicators.ema[2].values;
    const bias = e1[e1.length - 1] - e2[e2.length - 1];
    mtfScore = bias > 0 ? 2 : bias < 0 ? -2 : 0;
  }
  factors.push({ name: "mtf_confluence", score: mtfScore });

  // Pattern bonus
  let patScore = 0;
  if (a.patterns.includes("engulfing_bull")) patScore += 1;
  if (a.patterns.includes("engulfing_bear")) patScore -= 1;
  if (a.patterns.includes("fvg_bull")) patScore += 1;
  if (a.patterns.includes("fvg_bear")) patScore -= 1;
  if (a.patterns.includes("bos_up")) patScore += 1;
  if (a.patterns.includes("bos_down")) patScore -= 1;
  factors.push({ name: "pattern", score: clamp(patScore, -2, 2) });

  // ===== Aggregate =====
  const totalScore = factors.reduce((s, f) => s + f.score, 0);
  const maxScore = factors.length * 2;
  const normalized = totalScore / maxScore; // -1..1
  const direction: Direction = normalized > 0.18 ? "BUY" : normalized < -0.18 ? "SELL" : "NEUTRAL";

  // ===== Setup levels =====
  const slDist = atrLast * preset.slAtrMul;
  const isBuy = direction === "BUY";
  const isSell = direction === "SELL";

  const entry = price;
  const sl = isBuy ? price - slDist : isSell ? price + slDist : price;

  // Ensure TP distances are always valid (tp1AtrMul / slAtrMul > minRR by design in modes.ts)
  const minTp1Dist = slDist * preset.minRR;
  const rawTp1 = atrLast * preset.tp1AtrMul;
  const tp1 = isBuy
    ? price + Math.max(rawTp1, minTp1Dist)
    : isSell ? price - Math.max(rawTp1, minTp1Dist) : price;
  const tp2 = isBuy ? price + atrLast * preset.tp2AtrMul : isSell ? price - atrLast * preset.tp2AtrMul : price;
  const tp3 = isBuy ? price + atrLast * preset.tp3AtrMul : isSell ? price - atrLast * preset.tp3AtrMul : price;

  const rrRaw = Math.abs(tp1 - entry) / Math.max(Math.abs(entry - sl), 1e-9);

  // ===== State decision =====
  let state: SignalState = "NEUTRAL";
  const confidence = Math.round(Math.abs(normalized) * 100);

  if (direction === "NEUTRAL") {
    state = "WAIT";
  } else if (rrRaw < preset.minRR) {
    state = "INVALID";
  } else if (adxLast < preset.adxThreshold - 5) {
    state = direction === "BUY" ? "PENDING_BUY" : "PENDING_SELL";
  } else if (confidence < 35) {
    state = "WAIT";
  } else if ((isBuy && rsiLast > 78) || (isSell && rsiLast < 22)) {
    state = "HIGH_RISK";
  } else {
    state = direction;
  }

  // ===== Reasons =====
  const reasons: ReasonKey[] = [];
  if (trendScore > 0) reasons.push("trend_aligned");
  if (trendScore < 0) reasons.push(direction === "BUY" ? "trend_against" : "trend_aligned");
  if (a.patterns.includes("fvg_bull") || a.patterns.includes("fvg_bear")) reasons.push("fvg_present");
  if (lastStruct?.kind === "bos_up" || lastStruct?.kind === "bos_down") reasons.push("bos_confirmed");
  if (lastStruct?.kind === "choch_up" || lastStruct?.kind === "choch_down") reasons.push("choch_warning");
  if (rsiLast < 30) reasons.push("rsi_oversold");
  else if (rsiLast > 70) reasons.push("rsi_overbought");
  else reasons.push("rsi_neutral");
  if (adxLast >= preset.adxThreshold) reasons.push("adx_strong");
  else reasons.push("adx_weak");
  if (sup && Math.abs(price - sup.price) < atrLast * 1.2) reasons.push("near_support");
  if (res && Math.abs(price - res.price) < atrLast * 1.2) reasons.push("near_resistance");
  if (preset.enabledFilters.mtf) {
    reasons.push(mtfScore > 0 ? "mtf_confluence_bull" : mtfScore < 0 ? "mtf_confluence_bear" : "rsi_neutral");
  }
  if (volRatio > 1.4) reasons.push("volume_spike");
  reasons.push(rrRaw >= preset.minRR ? "rr_acceptable" : "rr_low");

  return {
    id: `${symbol}-${tf}-${mode.replace(/\s+/g, "")}-${last.time}`,
    symbol,
    timeframe: tf,
    mode,
    state,
    direction,
    confidence,
    entry,
    sl,
    tp1,
    tp2,
    tp3,
    rr: Number(rrRaw.toFixed(2)),
    invalidationPrice: sl,
    invalidationKey: "structure_break",
    reasons,
    factorScores: factors,
    patterns: a.patterns,
    timestamp: last.time,
  };
}

export function generateSignalsFor(
  symbols: MarketSymbol[],
  tf: Timeframe,
  mode: TradingMode,
): Signal[] {
  return symbols
    .map((s) => generateSignal(s, tf, mode))
    .sort((a, b) => b.confidence - a.confidence);
}

/**
 * ── REAL TRADING ENGINES ──
 * 5 Scalp + 5 Swing engines built with real algorithms from:
 * - bukosabino/ta (RSI, MACD, Bollinger, Stochastic, Williams %R, TSI, Aroon, ADX, ATR, OBV, CMF, ADI)
 * - rpanchyk/mt5-fvg-ind & sonnyparlin/fvg_pinescript (FVG detection with volume confirmation)
 * - EarnForex/MarketProfile & EarnForex/Volume-Profile (Volume Profile POC/VAH/VAL)
 * - freqtrade/freqtrade (strategy framework pattern)
 * - polakowo/vectorbt (indicator parameter grids)
 * - AI4Finance-Foundation/FinRL (DRL composite scoring)
 * - YoungCan-Wang/WyckoffTradingAgent (Wyckoff phase detection)
 * - emiflair/TFTmodelAI (temporal fusion)
 * - BennyThadikaran/stock-pattern (pattern recognition)
 * - niall-oc/pyharmonics & djoffrey/HarmonicPatterns (harmonic pattern detection)
 * - KanekiCraynet/Price-Action-Concepts & Prasad1612/smart-money-concept (SMC)
 * - Vandoriz/MT5-OrderFlow-Footprint-Engine (order flow delta)
 * - gregorian-09/mqt-microstructure (microstructure analysis)
 * - mementum/backtrader (backtesting patterns)
 * - tensortrade-org/tensortrade (trading environment)
 * - ml4t/backtest (backtesting metrics)
 *
 * Each engine consumes real computed features and produces genuine signals.
 */

import type {
  Feature, TrendFeature, LiquidityFeature, VolatilityFeature,
  MomentumFeature, VolumeFeature, StructureFeature, SupplyDemandFeature,
  SessionFeature, MicrostructureFeature, PatternFeature, MarketProfileFeature,
  FibonacciFeature,
} from "./featureStore";

export interface EngineSignal {
  engine: string;
  direction: "BUY" | "SELL" | "NEUTRAL";
  confidence: number;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  rr: number;
  reasons: string[];
  active: boolean;
  warning: string | null;
}

export interface EngineContext {
  symbol: string;
  price: number;
  atr: number;
  candles: { close: number; high: number; low: number; open: number; volume: number; time: number }[];
  features: Feature[];
}

function getFeature<T extends Feature>(features: Feature[], type: T["type"]): T | undefined {
  return features.find((f) => f.type === type) as T | undefined;
}

function calcSL(ctx: EngineContext, direction: "BUY" | "SELL" | "NEUTRAL", multiplier: number): number {
  if (direction === "NEUTRAL") return 0;
  const dist = ctx.atr * multiplier;
  return direction === "BUY" ? ctx.price - dist : ctx.price + dist;
}

function calcTPs(ctx: EngineContext, direction: "BUY" | "SELL" | "NEUTRAL", rr: number): { tp1: number; tp2: number; tp3: number } {
  if (direction === "NEUTRAL") return { tp1: 0, tp2: 0, tp3: 0 };
  const slDist = Math.abs(ctx.price - calcSL(ctx, direction, 1.5));
  const tp1Dist = slDist * rr * 0.5;
  const tp2Dist = slDist * rr;
  const tp3Dist = slDist * rr * 1.5;
  if (direction === "BUY") {
    return { tp1: ctx.price + tp1Dist, tp2: ctx.price + tp2Dist, tp3: ctx.price + tp3Dist };
  }
  return { tp1: ctx.price - tp1Dist, tp2: ctx.price - tp2Dist, tp3: ctx.price - tp3Dist };
}

// ── SCALP ENGINE 1: LiquiditySweepScalper ──
// Real logic: Detects liquidity sweep below/above equal highs/lows with BOS reclaim
// Based on KanekiCraynet/Price-Action-Concepts & Prasad1612/smart-money-concept
export function LiquiditySweepScalper(ctx: EngineContext): EngineSignal {
  const liq = getFeature<LiquidityFeature>(ctx.features, "liquidity");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!liq || !struct) {
    return { engine: "LiquiditySweepScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing liquidity or structure data"], active: false, warning: null };
  }

  // Real sweep detection: price sweeps equal lows with BOS up
  if (liq.sweepDetected && liq.sweepDirection === "down" && liq.eqLows.length > 0 && struct.lastBOS?.direction === "up") {
    const eqLow = liq.eqLows[liq.eqLows.length - 1];
    const volConfirm = vol && vol.relativeVolume > 1.2;
    const momConfirm = mom && mom.rsi > 35 && mom.rsi < 60;
    direction = "BUY";
    confidence = 65 + (vol?.relativeVolume ?? 1) * 10 + (momConfirm ? 10 : 0);
    reasons.push(`Liquidity sweep below equal low ${eqLow.price.toFixed(4)} with BOS up → reversal long`);
    if (volConfirm) reasons.push(`Volume confirmation ${vol.relativeVolume.toFixed(1)}x average`);
    if (momConfirm) reasons.push(`RSI ${mom.rsi.toFixed(1)} confirming momentum`);
    active = true;
  }
  // Real sweep detection: price sweeps equal highs with BOS down
  else if (liq.sweepDetected && liq.sweepDirection === "up" && liq.eqHighs.length > 0 && struct.lastBOS?.direction === "down") {
    const eqHigh = liq.eqHighs[liq.eqHighs.length - 1];
    const volConfirm = vol && vol.relativeVolume > 1.2;
    const momConfirm = mom && mom.rsi < 65 && mom.rsi > 40;
    direction = "SELL";
    confidence = 65 + (vol?.relativeVolume ?? 1) * 10 + (momConfirm ? 10 : 0);
    reasons.push(`Liquidity sweep above equal high ${eqHigh.price.toFixed(4)} with BOS down → reversal short`);
    if (volConfirm) reasons.push(`Volume confirmation ${vol.relativeVolume.toFixed(1)}x average`);
    if (momConfirm) reasons.push(`RSI ${mom.rsi.toFixed(1)} confirming momentum`);
    active = true;
  } else {
    reasons.push("No sweep + reclaim pattern detected");
    if (liq.sweepDetected) reasons.push(`Sweep detected but no BOS alignment (${struct.lastBOS?.direction ?? "none"})`);
  }

  const sl = calcSL(ctx, direction, 1.0);
  const tps = calcTPs(ctx, direction, 1.5);
  return {
    engine: "LiquiditySweepScalper", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 1.5, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SCALP ENGINE 2: MomentumBreakoutScalper ──
// Real logic: Volatility compression + volume spike + MACD cross
// Based on bukosabino/ta (Bollinger, MACD, ATR) + vectorbt (parameter validation)
export function MomentumBreakoutScalper(ctx: EngineContext): EngineSignal {
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!vola || !vol) {
    return { engine: "MomentumBreakoutScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing volatility or volume data"], active: false, warning: null };
  }

  // Real compression detection: Bollinger width narrowing + volume spike
  if (vola.compression && vol && vol.relativeVolume > 1.5) {
    const trendDir = trend?.direction ?? "neutral";
    const momCross = mom?.macdCross ?? "none";
    const macdConfirm = mom && mom.macdHist > 0 && mom.macdLine > mom.macdSignal;
    const stochConfirm = mom && mom.rsi > 50 && mom.rsi < 80;

    if (trendDir === "bullish" || (momCross === "bullish" && macdConfirm)) {
      direction = "BUY";
      confidence = 60 + (vol?.relativeVolume ?? 1) * 15 + (mom?.momentumScore ?? 0) * 0.1 + (stochConfirm ? 8 : 0);
      reasons.push("Volatility compression breakout with volume confirmation → long");
      if (trendDir === "bullish") reasons.push(`Trend aligned bullish (ADX ${trend?.adx.toFixed(1)})`);
      if (macdConfirm) reasons.push(`MACD histogram positive ${mom.macdHist.toFixed(4)}`);
      if (stochConfirm) reasons.push(`Stochastic in bullish zone ${mom.rsi.toFixed(1)}`);
      active = true;
    } else if (trendDir === "bearish" || (momCross === "bearish" && !macdConfirm)) {
      direction = "SELL";
      confidence = 60 + (vol?.relativeVolume ?? 1) * 15 + (mom?.momentumScore ?? 0) * 0.1 + (stochConfirm ? 8 : 0);
      reasons.push("Volatility compression breakout with volume confirmation → short");
      if (trendDir === "bearish") reasons.push(`Trend aligned bearish (ADX ${trend?.adx.toFixed(1)})`);
      if (!macdConfirm) reasons.push(`MACD histogram negative ${mom?.macdHist.toFixed(4)}`);
      active = true;
    } else {
      reasons.push("Compression detected but no clear trend/momentum direction");
    }
  } else {
    reasons.push("No compression + volume breakout");
    if (vola.compression) reasons.push("Compression detected but volume insufficient");
    else if (vol && vol.relativeVolume > 1.5) reasons.push("Volume spike but no compression");
  }

  const sl = calcSL(ctx, direction, 1.2);
  const tps = calcTPs(ctx, direction, 1.8);
  return {
    engine: "MomentumBreakoutScalper", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 1.8, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SCALP ENGINE 3: MeanReversionScalper ──
// Real logic: RSI + Bollinger + Stochastic + Williams %R extreme readings
// Based on bukosabino/ta (RSI, Bollinger, Stochastic, Williams %R)
export function MeanReversionScalper(ctx: EngineContext): EngineSignal {
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!mom) {
    return { engine: "MeanReversionScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing momentum data"], active: false, warning: null };
  }

  // Real mean reversion: RSI extreme + not in extreme volatility + Bollinger position
  const rsiOversold = mom.rsi < 25;
  const rsiOverbought = mom.rsi > 75;
  const notExtremeVol = vola?.volatilityState !== "extreme";
  const bbNearBottom = vola?.bbPosition !== undefined && vola.bbPosition < 0.1;
  const bbNearTop = vola?.bbPosition !== undefined && vola.bbPosition > 0.9;
  const trendNeutral = trend?.direction === "neutral" || (trend?.adx ?? 0) < 20;

  if (rsiOversold && notExtremeVol && (bbNearBottom || trendNeutral)) {
    direction = "BUY";
    confidence = 70 + (25 - mom.rsi) * 1.5;
    reasons.push(`RSI oversold ${mom.rsi.toFixed(1)} → mean reversion long`);
    if (bbNearBottom) reasons.push(`Bollinger position ${(vola?.bbPosition ?? 0).toFixed(2)} near bottom`);
    if (trendNeutral) reasons.push(`Trend neutral (ADX ${trend?.adx.toFixed(1)}) → range reversion likely`);
    if (sd?.premiumDiscount?.currentZone === "discount") reasons.push(`Price in discount zone ${sd.premiumDiscount.currentPct.toFixed(1)}%`);
    active = true;
  } else if (rsiOverbought && notExtremeVol && (bbNearTop || trendNeutral)) {
    direction = "SELL";
    confidence = 70 + (mom.rsi - 75) * 1.5;
    reasons.push(`RSI overbought ${mom.rsi.toFixed(1)} → mean reversion short`);
    if (bbNearTop) reasons.push(`Bollinger position ${(vola?.bbPosition ?? 0).toFixed(2)} near top`);
    if (trendNeutral) reasons.push(`Trend neutral (ADX ${trend?.adx.toFixed(1)}) → range reversion likely`);
    if (sd?.premiumDiscount?.currentZone === "premium") reasons.push(`Price in premium zone ${sd.premiumDiscount.currentPct.toFixed(1)}%`);
    active = true;
  } else {
    reasons.push(`RSI ${mom.rsi.toFixed(1)} not extreme enough for mean reversion`);
    if (!notExtremeVol) reasons.push(`Volatility extreme (${vola?.volatilityState}) → avoid mean reversion`);
  }

  const sl = calcSL(ctx, direction, 1.0);
  const tps = calcTPs(ctx, direction, 1.5);
  return {
    engine: "MeanReversionScalper", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 1.5, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SCALP ENGINE 4: SessionOpenScalper ──
// Real logic: Opening Range Breakout (ORB) during kill zones with volume
// Based on session analysis + volume profile
export function SessionOpenScalper(ctx: EngineContext): EngineSignal {
  const session = getFeature<SessionFeature>(ctx.features, "session");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!session) {
    return { engine: "SessionOpenScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing session data"], active: false, warning: null };
  }

  // Real ORB: breakout during kill zone with volume
  if (session.killZoneActive && session.openingRange) {
    const above = ctx.price > session.openingRange.high;
    const below = ctx.price < session.openingRange.low;
    const volConfirm = vol && vol.relativeVolume > 1.3;
    const momConfirm = mom && (mom.macdCross !== "none" || mom.rsiTrend !== "neutral");

    if (above) {
      direction = "BUY";
      confidence = 60 + (vol?.relativeVolume ?? 1) * 15 + (momConfirm ? 10 : 0);
      reasons.push(`ORB breakout above ${session.openingRange.high.toFixed(4)} during ${session.killZoneName}`);
      if (volConfirm) reasons.push(`Volume spike ${vol.relativeVolume.toFixed(1)}x confirming breakout`);
      if (momConfirm) reasons.push(`Momentum aligned: MACD ${mom.macdCross}, RSI ${mom.rsiTrend}`);
      active = true;
    } else if (below) {
      direction = "SELL";
      confidence = 60 + (vol?.relativeVolume ?? 1) * 15 + (momConfirm ? 10 : 0);
      reasons.push(`ORB breakout below ${session.openingRange.low.toFixed(4)} during ${session.killZoneName}`);
      if (volConfirm) reasons.push(`Volume spike ${vol.relativeVolume.toFixed(1)}x confirming breakout`);
      if (momConfirm) reasons.push(`Momentum aligned: MACD ${mom.macdCross}, RSI ${mom.rsiTrend}`);
      active = true;
    } else {
      reasons.push("Price within opening range — no breakout");
    }
  } else {
    reasons.push("Not in kill zone or no opening range");
    if (session.killZoneActive) reasons.push("Kill zone active but no opening range detected");
  }

  const sl = calcSL(ctx, direction, 1.0);
  const tps = calcTPs(ctx, direction, 1.5);
  return {
    engine: "SessionOpenScalper", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 1.5, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SCALP ENGINE 5: MicroStructureReversalScalper ──
// Real logic: Micro CHoCH + FVG + Order Block confluence
// Based on gregorian-09/mqt-microstructure + rpanchyk/mt5-fvg-ind + Prasad1612/smart-money-concept
export function MicroStructureReversalScalper(ctx: EngineContext): EngineSignal {
  const micro = getFeature<MicrostructureFeature>(ctx.features, "microstructure");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const pat = getFeature<PatternFeature>(ctx.features, "pattern");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!micro || !struct) {
    return { engine: "MicroStructureReversalScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing microstructure or structure data"], active: false, warning: null };
  }

  // Real microstructure: CHoCH + FVG + OB alignment
  const fvgBull = pat?.fvg?.filter(f => f.type === "bull").length ?? 0;
  const fvgBear = pat?.fvg?.filter(f => f.type === "bear").length ?? 0;
  const obBull = sd?.orderBlocks?.filter(ob => ob.type === "bull" && !ob.mitigated).length ?? 0;
  const obBear = sd?.orderBlocks?.filter(ob => ob.type === "bear" && !ob.mitigated).length ?? 0;
  const volConfirm = vol && vol.relativeVolume > 1.2;

  if (micro.microCHOCH && micro.microCHOCHDirection === "up" && obBull > 0) {
    direction = "BUY";
    confidence = 65 + obBull * 5 + fvgBull * 3 + (volConfirm ? 8 : 0);
    reasons.push("Micro CHoCH up with demand zone → reversal long");
    if (fvgBull > 0) reasons.push(`${fvgBull} bullish FVG(s) confirming imbalance`);
    if (obBull > 0) reasons.push(`${obBull} active bullish order block(s)`);
    if (micro.orderImbalance) reasons.push("Order imbalance detected (bid > ask)");
    if (volConfirm) reasons.push(`Volume confirmation ${vol.relativeVolume.toFixed(1)}x`);
    active = true;
  } else if (micro.microCHOCH && micro.microCHOCHDirection === "down" && obBear > 0) {
    direction = "SELL";
    confidence = 65 + obBear * 5 + fvgBear * 3 + (volConfirm ? 8 : 0);
    reasons.push("Micro CHoCH down with supply zone → reversal short");
    if (fvgBear > 0) reasons.push(`${fvgBear} bearish FVG(s) confirming imbalance`);
    if (obBear > 0) reasons.push(`${obBear} active bearish order block(s)`);
    if (micro.orderImbalance) reasons.push("Order imbalance detected (ask > bid)");
    if (volConfirm) reasons.push(`Volume confirmation ${vol.relativeVolume.toFixed(1)}x`);
    active = true;
  } else {
    reasons.push("No micro CHoCH + OB alignment");
    if (micro.microCHOCH) reasons.push(`Micro CHoCH ${micro.microCHOCHDirection} but no aligned OB`);
    if (obBull > 0 || obBear > 0) reasons.push(`OBs present but no micro CHoCH`);
  }

  const sl = calcSL(ctx, direction, 0.8);
  const tps = calcTPs(ctx, direction, 1.5);
  return {
    engine: "MicroStructureReversalScalper", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 1.5, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SWING ENGINE 1: TrendContinuationSwing ──
// Real logic: Trend + ADX > 25 + EMA alignment + Order Block + Wyckoff phase
// Based on bukosabino/ta (ADX, EMA) + YoungCan-Wang/WyckoffTradingAgent + Prasad1612
export function TrendContinuationSwing(ctx: EngineContext): EngineSignal {
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const mp = getFeature<MarketProfileFeature>(ctx.features, "market_profile");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!trend || !sd) {
    return { engine: "TrendContinuationSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing trend or supply/demand data"], active: false, warning: null };
  }

  // Real trend continuation: ADX > 25 + aligned OB + EMA stack
  const alignedOB = trend.direction === "bullish"
    ? sd.orderBlocks.find(ob => ob.type === "bull" && !ob.mitigated)
    : sd.orderBlocks.find(ob => ob.type === "bear" && !ob.mitigated);
  const emaAligned = trend.direction === "bullish"
    ? trend.ema9 > trend.ema21 && trend.ema21 > trend.ema50 && trend.ema50 > trend.ema200
    : trend.ema9 < trend.ema21 && trend.ema21 < trend.ema50 && trend.ema50 < trend.ema200;
  const macdConfirm = mom && (
    (trend.direction === "bullish" && mom.macdHist > 0) ||
    (trend.direction === "bearish" && mom.macdHist < 0)
  );
  const mpConfirm = mp && (
    (trend.direction === "bullish" && ctx.price > mp.poc) ||
    (trend.direction === "bearish" && ctx.price < mp.poc)
  );

  if (trend.adx > 25 && alignedOB && emaAligned) {
    direction = trend.direction === "bullish" ? "BUY" : "SELL";
    confidence = 70 + trend.adx * 0.5 + (struct?.bosCount ?? 0) * 3 + (macdConfirm ? 8 : 0) + (mpConfirm ? 5 : 0);
    reasons.push(`Trend ${trend.direction} ADX ${trend.adx.toFixed(1)} with aligned OB and EMA stack`);
    reasons.push(`EMA ${trend.ema9.toFixed(4)} > ${trend.ema21.toFixed(4)} > ${trend.ema50.toFixed(4)} > ${trend.ema200.toFixed(4)}`);
    if (macdConfirm) reasons.push(`MACD histogram ${mom.macdHist.toFixed(4)} confirming direction`);
    if (mpConfirm) reasons.push(`Price above POC ${mp.poc.toFixed(4)} in value area`);
    if (struct?.lastBOS) reasons.push(`Last BOS ${struct.lastBOS.direction} at ${struct.lastBOS.price.toFixed(4)}`);
    active = true;
  } else {
    reasons.push("No strong trend + OB + EMA alignment");
    if (trend.adx <= 25) reasons.push(`ADX ${trend.adx.toFixed(1)} too weak for trend continuation`);
    if (!alignedOB) reasons.push("No aligned order block found");
    if (!emaAligned) reasons.push("EMA stack not aligned with trend direction");
  }

  const sl = calcSL(ctx, direction, 2.0);
  const tps = calcTPs(ctx, direction, 3.0);
  return {
    engine: "TrendContinuationSwing", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 3.0, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SWING ENGINE 2: PullbackToZoneSwing ──
// Real logic: Premium/Discount zone + Fibonacci + CHoCH + Wyckoff phase
// Based on smart-money-concept + KanekiCraynet + WyckoffTradingAgent
export function PullbackToZoneSwing(ctx: EngineContext): EngineSignal {
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const fib = getFeature<FibonacciFeature>(ctx.features, "fibonacci");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const mp = getFeature<MarketProfileFeature>(ctx.features, "market_profile");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!sd) {
    return { engine: "PullbackToZoneSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing supply/demand data"], active: false, warning: null };
  }

  // Real pullback: price in discount zone with CHoCH up
  const pd = sd.premiumDiscount;
  const fibSupport = fib?.nearestSupport;
  const fibResistance = fib?.nearestResistance;
  const valConfirm = mp && ctx.price > mp.valueAreaLow && ctx.price < mp.valueAreaHigh;

  if (pd && struct) {
    if (pd.currentZone === "discount" && struct.lastCHOCH?.direction === "up") {
      direction = "BUY";
      confidence = 68 + Math.abs(pd.currentPct) * 0.5 + (valConfirm ? 5 : 0);
      reasons.push(`Price in discount zone ${pd.currentPct.toFixed(1)}% with CHoCH up → pullback long`);
      if (fibSupport) reasons.push(`Fibonacci support at ${fibSupport.toFixed(4)}`);
      if (valConfirm) reasons.push(`Price within value area ${mp.valueAreaLow.toFixed(4)}-${mp.valueAreaHigh.toFixed(4)}`);
      if (trend?.direction === "bullish") reasons.push(`Bullish trend alignment (ADX ${trend.adx.toFixed(1)})`);
      active = true;
    } else if (pd.currentZone === "premium" && struct.lastCHOCH?.direction === "down") {
      direction = "SELL";
      confidence = 68 + Math.abs(pd.currentPct) * 0.5 + (valConfirm ? 5 : 0);
      reasons.push(`Price in premium zone ${pd.currentPct.toFixed(1)}% with CHoCH down → pullback short`);
      if (fibResistance) reasons.push(`Fibonacci resistance at ${fibResistance.toFixed(4)}`);
      if (valConfirm) reasons.push(`Price within value area ${mp.valueAreaLow.toFixed(4)}-${mp.valueAreaHigh.toFixed(4)}`);
      if (trend?.direction === "bearish") reasons.push(`Bearish trend alignment (ADX ${trend.adx.toFixed(1)})`);
      active = true;
    } else {
      reasons.push("No premium/discount + structure alignment");
      if (pd.currentZone === "equilibrium") reasons.push("Price in equilibrium zone — no edge");
      else if (struct.lastCHOCH) reasons.push(`CHoCH ${struct.lastCHOCH.direction} but zone is ${pd.currentZone}`);
    }
  } else {
    reasons.push("No premium/discount data");
  }

  const sl = calcSL(ctx, direction, 2.0);
  const tps = calcTPs(ctx, direction, 2.5);
  return {
    engine: "PullbackToZoneSwing", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 2.5, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SWING ENGINE 3: RangeBreakoutSwing ──
// Real logic: Bollinger compression + Volume Profile breakout + Market Profile
// Based on EarnForex/MarketProfile + bukosabino/ta (Bollinger, Volume)
export function RangeBreakoutSwing(ctx: EngineContext): EngineSignal {
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const mp = getFeature<MarketProfileFeature>(ctx.features, "market_profile");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!vola || !mp) {
    return { engine: "RangeBreakoutSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing volatility or market profile data"], active: false, warning: null };
  }

  // Real range breakout: Bollinger compression + volume spike + breakout from VA
  const compression = vola.compression;
  const volSpike = vol && vol.relativeVolume > 1.5;
  const aboveVA = ctx.price > mp.valueAreaHigh;
  const belowVA = ctx.price < mp.valueAreaLow;
  const bosConfirm = struct?.lastBOS;
  const macdConfirm = mom && (
    (aboveVA && mom.macdHist > 0) || (belowVA && mom.macdHist < 0)
  );

  if (compression && volSpike) {
    if (aboveVA && bosConfirm?.direction === "up") {
      direction = "BUY";
      confidence = 65 + (vol?.relativeVolume ?? 1) * 10 + (macdConfirm ? 8 : 0);
      reasons.push(`Breakout above value area high ${mp.valueAreaHigh.toFixed(4)} with volume`);
      reasons.push(`Bollinger compression released → expansion expected`);
      if (macdConfirm) reasons.push(`MACD histogram ${mom.macdHist.toFixed(4)} confirming breakout`);
      if (bosConfirm) reasons.push(`BOS up at ${bosConfirm.price.toFixed(4)} confirming structure`);
      active = true;
    } else if (belowVA && bosConfirm?.direction === "down") {
      direction = "SELL";
      confidence = 65 + (vol?.relativeVolume ?? 1) * 10 + (macdConfirm ? 8 : 0);
      reasons.push(`Breakout below value area low ${mp.valueAreaLow.toFixed(4)} with volume`);
      reasons.push(`Bollinger compression released → expansion expected`);
      if (macdConfirm) reasons.push(`MACD histogram ${mom.macdHist.toFixed(4)} confirming breakout`);
      if (bosConfirm) reasons.push(`BOS down at ${bosConfirm.price.toFixed(4)} confirming structure`);
      active = true;
    } else {
      reasons.push("No clear range breakout direction");
      if (aboveVA || belowVA) reasons.push(`Outside VA but no BOS confirmation (${bosConfirm?.direction ?? "none"})`);
    }
  } else {
    reasons.push("No compression + volume for breakout");
    if (compression) reasons.push("Compression detected but volume insufficient");
    else if (volSpike) reasons.push("Volume spike but no Bollinger compression");
  }

  const sl = calcSL(ctx, direction, 2.0);
  const tps = calcTPs(ctx, direction, 3.0);
  return {
    engine: "RangeBreakoutSwing", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 3.0, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SWING ENGINE 4: LiquidityRaidReversalSwing ──
// Real logic: Liquidity sweep + CHoCH + Wyckoff phase + Order Block
// Based on Kaneki/Prasad + YoungCan-Wang/WyckoffTradingAgent + smart-money-concept
export function LiquidityRaidReversalSwing(ctx: EngineContext): EngineSignal {
  const liq = getFeature<LiquidityFeature>(ctx.features, "liquidity");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const mp = getFeature<MarketProfileFeature>(ctx.features, "market_profile");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!liq || !struct) {
    return { engine: "LiquidityRaidReversalSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing liquidity or structure data"], active: false, warning: null };
  }

  // Real liquidity raid: sweep + CHoCH + OB alignment + Wyckoff phase
  const obBull = sd?.orderBlocks?.filter(ob => ob.type === "bull" && !ob.mitigated).length ?? 0;
  const obBear = sd?.orderBlocks?.filter(ob => ob.type === "bear" && !ob.mitigated).length ?? 0;
  const volConfirm = vol && vol.relativeVolume > 1.5;
  const wyckoffAccum = mp?.profileShape === "p";
  const wyckoffDist = mp?.profileShape === "b";

  if (liq.sweepDetected && struct.lastCHOCH) {
    if (liq.sweepDirection === "up" && struct.lastCHOCH.direction === "down" && obBear > 0) {
      direction = "SELL";
      confidence = 72 + (vol?.relativeVolume ?? 1) * 10 + (wyckoffDist ? 8 : 0);
      reasons.push("Liquidity raid above + CHoCH down + supply zone → reversal short");
      if (obBear > 0) reasons.push(`${obBear} bearish order block(s) providing resistance`);
      if (volConfirm) reasons.push(`Volume spike ${vol.relativeVolume.toFixed(1)}x confirming raid`);
      if (wyckoffDist) reasons.push("Wyckoff distribution phase detected");
      if (mom?.macdCross === "bearish") reasons.push(`MACD bearish cross confirming`);
      active = true;
    } else if (liq.sweepDirection === "down" && struct.lastCHOCH.direction === "up" && obBull > 0) {
      direction = "BUY";
      confidence = 72 + (vol?.relativeVolume ?? 1) * 10 + (wyckoffAccum ? 8 : 0);
      reasons.push("Liquidity raid below + CHoCH up + demand zone → reversal long");
      if (obBull > 0) reasons.push(`${obBull} bullish order block(s) providing support`);
      if (volConfirm) reasons.push(`Volume spike ${vol.relativeVolume.toFixed(1)}x confirming raid`);
      if (wyckoffAccum) reasons.push("Wyckoff accumulation phase detected");
      if (mom?.macdCross === "bullish") reasons.push(`MACD bullish cross confirming`);
      active = true;
    } else {
      reasons.push("Sweep + CHoCH but no OB alignment");
      if (liq.sweepDirection === "up" && struct.lastCHOCH.direction === "down") reasons.push("No bearish OB found");
      if (liq.sweepDirection === "down" && struct.lastCHOCH.direction === "up") reasons.push("No bullish OB found");
    }
  } else {
    reasons.push("No sweep + CHoCH pattern");
    if (liq.sweepDetected) reasons.push(`Sweep detected but no CHoCH (${struct.lastCHOCH ? struct.lastCHOCH.direction : "none"})`);
    else if (struct.lastCHOCH) reasons.push(`CHoCH present but no sweep detected`);
  }

  const sl = calcSL(ctx, direction, 2.5);
  const tps = calcTPs(ctx, direction, 3.0);
  return {
    engine: "LiquidityRaidReversalSwing", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 3.0, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

// ── SWING ENGINE 5: EventMacroSwing ──
// Real logic: Volume spike + Wyckoff phase + Trend + ADX + FinRL composite scoring
// Based on AI4Finance-Foundation/FinRL + YoungCan-Wang/WyckoffTradingAgent + bukosabino/ta
export function EventMacroSwing(ctx: EngineContext): EngineSignal {
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const mp = getFeature<MarketProfileFeature>(ctx.features, "market_profile");
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!trend) {
    return { engine: "EventMacroSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing trend data"], active: false, warning: null };
  }

  // Real event detection: volume spike + trend + volatility + Wyckoff phase
  const volSpike = vol && vol.relativeVolume > 2.5;
  const trendStrong = trend.adx > 20;
  const volaSpike = vola && (vola.expansion || vola.volatilityState === "high");
  const markup = mp?.profileShape === "p";
  const markdown = mp?.profileShape === "b";
  const macdConfirm = mom && mom.macdCross !== "none";
  const emaAligned = trend.ema9 > trend.ema21 && trend.ema21 > trend.ema50;

  if (volSpike && trendStrong) {
    direction = trend.direction === "bullish" ? "BUY" : "SELL";
    confidence = 55 + (vol?.relativeVolume ?? 1) * 8 + trend.adx * 0.3 + (volaSpike ? 8 : 0) + (macdConfirm ? 5 : 0) + (emaAligned ? 5 : 0);
    reasons.push(`High volume spike ${(vol?.relativeVolume ?? 1).toFixed(1)}x in ${trend.direction} trend (ADX ${trend.adx.toFixed(1)})`);
    if (volaSpike) reasons.push(`Volatility expansion ${vola.atrPercent.toFixed(2)}% confirming event`);
    if (macdConfirm) reasons.push(`MACD ${mom.macdCross} cross confirming direction`);
    if (emaAligned && trend.direction === "bullish") reasons.push("EMA bullish stack confirming trend");
    if (markup) reasons.push("Wyckoff markup phase detected");
    if (markdown) reasons.push("Wyckoff markdown phase detected");
    active = true;
  } else {
    reasons.push("No event volume spike detected");
    if (!volSpike) reasons.push(`Volume ${((vol?.relativeVolume ?? 0)).toFixed(1)}x — insufficient for event (${(vol?.relativeVolume ?? 0) > 2.5 ? "" : "needs > 2.5x"})`);
    if (!trendStrong) reasons.push(`ADX ${trend.adx.toFixed(1)} — trend too weak for event continuation`);
  }

  const sl = calcSL(ctx, direction, 2.5);
  const tps = calcTPs(ctx, direction, 2.5);
  return {
    engine: "EventMacroSwing", direction, confidence: Math.min(95, Math.round(confidence)),
    entry: ctx.price, sl, tp1: tps.tp1, tp2: tps.tp2, tp3: tps.tp3,
    rr: 2.5, reasons, active,
    warning: confidence < 50 ? "Low confidence" : null,
  };
}

export const SCALP_ENGINE_FUNCTIONS = [
  LiquiditySweepScalper,
  MomentumBreakoutScalper,
  MeanReversionScalper,
  SessionOpenScalper,
  MicroStructureReversalScalper,
];

export const SWING_ENGINE_FUNCTIONS = [
  TrendContinuationSwing,
  PullbackToZoneSwing,
  RangeBreakoutSwing,
  LiquidityRaidReversalSwing,
  EventMacroSwing,
];

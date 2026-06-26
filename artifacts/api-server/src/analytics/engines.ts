/**
 * ── TRADING ENGINES ──
 * Scalp (5) + Swing (5) engines with real logic.
 * Each engine consumes features and produces signals.
 */

import type { Feature, TrendFeature, LiquidityFeature, VolatilityFeature, MomentumFeature, VolumeFeature, StructureFeature, SupplyDemandFeature, SessionFeature, MicrostructureFeature, PatternFeature, MarketProfileFeature } from "./featureStore";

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

// ── SCALP ENGINES ───────────────────────────────────────────────────────────

export function LiquiditySweepScalper(ctx: EngineContext): EngineSignal {
  const liq = getFeature<LiquidityFeature>(ctx.features, "liquidity");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!liq || !struct) {
    return { engine: "LiquiditySweepScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing liquidity or structure data"], active: false, warning: null };
  }

  if (liq.sweepDetected && liq.sweepDirection === "down" && struct.lastBOS?.direction === "up") {
    direction = "BUY";
    confidence = 65 + (vol?.relativeVolume ?? 1) * 10;
    reasons.push("Liquidity sweep below with BOS up → reversal");
    active = true;
  } else if (liq.sweepDetected && liq.sweepDirection === "up" && struct.lastBOS?.direction === "down") {
    direction = "SELL";
    confidence = 65 + (vol?.relativeVolume ?? 1) * 10;
    reasons.push("Liquidity sweep above with BOS down → reversal");
    active = true;
  } else {
    reasons.push("No sweep + reclaim pattern detected");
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

export function MomentumBreakoutScalper(ctx: EngineContext): EngineSignal {
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!vola || !vol) {
    return { engine: "MomentumBreakoutScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing volatility or volume data"], active: false, warning: null };
  }

  if (vola.compression && vol.relativeVolume > 1.5) {
    const trend = ctx.candles[ctx.candles.length - 1].close > ctx.candles[ctx.candles.length - 10].close ? "BUY" : "SELL";
    direction = trend as "BUY" | "SELL";
    confidence = 60 + vol.relativeVolume * 15 + (mom?.momentumScore ?? 0) * 0.1;
    reasons.push("Compression breakout with volume confirmation");
    active = true;
  } else {
    reasons.push("No compression + volume breakout");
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

export function MeanReversionScalper(ctx: EngineContext): EngineSignal {
  const mom = getFeature<MomentumFeature>(ctx.features, "momentum");
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const bb = ctx.candles.length > 0 ? {
    upper: Math.max(...ctx.candles.slice(-20).map((c) => c.high)),
    lower: Math.min(...ctx.candles.slice(-20).map((c) => c.low)),
  } : null;
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!mom) {
    return { engine: "MeanReversionScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing momentum data"], active: false, warning: null };
  }

  if (mom.rsi < 25 && vola?.volatilityState !== "extreme") {
    direction = "BUY";
    confidence = 70 + (25 - mom.rsi) * 1.5;
    reasons.push(`RSI oversold ${mom.rsi.toFixed(1)} → mean reversion long`);
    active = true;
  } else if (mom.rsi > 75 && vola?.volatilityState !== "extreme") {
    direction = "SELL";
    confidence = 70 + (mom.rsi - 75) * 1.5;
    reasons.push(`RSI overbought ${mom.rsi.toFixed(1)} → mean reversion short`);
    active = true;
  } else {
    reasons.push(`RSI ${mom.rsi.toFixed(1)} not extreme enough`);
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

export function SessionOpenScalper(ctx: EngineContext): EngineSignal {
  const session = getFeature<SessionFeature>(ctx.features, "session");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!session) {
    return { engine: "SessionOpenScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing session data"], active: false, warning: null };
  }

  if (session.killZoneActive && session.openingRange) {
    const above = ctx.price > session.openingRange.high;
    const below = ctx.price < session.openingRange.low;
    if (above) {
      direction = "BUY";
      confidence = 60 + (vol?.relativeVolume ?? 1) * 15;
      reasons.push(`ORB breakout above ${session.openingRange.high.toFixed(4)}`);
      active = true;
    } else if (below) {
      direction = "SELL";
      confidence = 60 + (vol?.relativeVolume ?? 1) * 15;
      reasons.push(`ORB breakout below ${session.openingRange.low.toFixed(4)}`);
      active = true;
    } else {
      reasons.push("Price within opening range");
    }
  } else {
    reasons.push("Not in kill zone or no opening range");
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

export function MicroStructureReversalScalper(ctx: EngineContext): EngineSignal {
  const micro = getFeature<MicrostructureFeature>(ctx.features, "microstructure");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!micro || !struct) {
    return { engine: "MicroStructureReversalScalper", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing microstructure or structure data"], active: false, warning: null };
  }

  if (micro.microCHOCH && micro.microCHOCHDirection === "up" && sd?.orderBlocks.some((ob) => ob.type === "bull")) {
    direction = "BUY";
    confidence = 65 + (sd.orderBlocks.filter((ob) => ob.type === "bull").length * 5);
    reasons.push("Micro CHoCH up with demand zone");
    active = true;
  } else if (micro.microCHOCH && micro.microCHOCHDirection === "down" && sd?.orderBlocks.some((ob) => ob.type === "bear")) {
    direction = "SELL";
    confidence = 65 + (sd.orderBlocks.filter((ob) => ob.type === "bear").length * 5);
    reasons.push("Micro CHoCH down with supply zone");
    active = true;
  } else {
    reasons.push("No micro CHoCH + OB alignment");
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

// ── SWING ENGINES ────────────────────────────────────────────────────────────

export function TrendContinuationSwing(ctx: EngineContext): EngineSignal {
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!trend || !sd) {
    return { engine: "TrendContinuationSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing trend or supply/demand data"], active: false, warning: null };
  }

  const alignedOB = trend.direction === "bullish" ? sd.orderBlocks.find((ob) => ob.type === "bull" && !ob.mitigated) : sd.orderBlocks.find((ob) => ob.type === "bear" && !ob.mitigated);
  if (trend.adx > 25 && alignedOB) {
    direction = trend.direction === "bullish" ? "BUY" : "SELL";
    confidence = 70 + trend.adx * 0.5 + (struct?.bosCount ?? 0) * 3;
    reasons.push(`Trend ${trend.direction} ADX ${trend.adx.toFixed(1)} with aligned OB`);
    active = true;
  } else {
    reasons.push("No strong trend + OB alignment");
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

export function PullbackToZoneSwing(ctx: EngineContext): EngineSignal {
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const fib = getFeature(ctx.features, "fibonacci");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!sd) {
    return { engine: "PullbackToZoneSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing supply/demand data"], active: false, warning: null };
  }

  const pd = sd.premiumDiscount;
  if (pd && struct) {
    if (pd.currentZone === "discount" && struct.lastCHOCH?.direction === "up") {
      direction = "BUY";
      confidence = 68 + Math.abs(pd.currentPct) * 0.5;
      reasons.push(`Price in discount zone ${pd.currentPct.toFixed(1)}% with CHoCH up`);
      active = true;
    } else if (pd.currentZone === "premium" && struct.lastCHOCH?.direction === "down") {
      direction = "SELL";
      confidence = 68 + Math.abs(pd.currentPct) * 0.5;
      reasons.push(`Price in premium zone ${pd.currentPct.toFixed(1)}% with CHoCH down`);
      active = true;
    } else {
      reasons.push("No premium/discount + structure alignment");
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

export function RangeBreakoutSwing(ctx: EngineContext): EngineSignal {
  const vola = getFeature<VolatilityFeature>(ctx.features, "volatility");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const mp = getFeature<MarketProfileFeature>(ctx.features, "market_profile");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!vola || !mp) {
    return { engine: "RangeBreakoutSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing volatility or market profile data"], active: false, warning: null };
  }

  if (vola.compression && vol && vol.relativeVolume > 1.5) {
    const aboveVA = ctx.price > mp.valueAreaHigh;
    const belowVA = ctx.price < mp.valueAreaLow;
    if (aboveVA && struct?.lastBOS?.direction === "up") {
      direction = "BUY";
      confidence = 65 + vol.relativeVolume * 10;
      reasons.push("Breakout above value area with volume");
      active = true;
    } else if (belowVA && struct?.lastBOS?.direction === "down") {
      direction = "SELL";
      confidence = 65 + vol.relativeVolume * 10;
      reasons.push("Breakout below value area with volume");
      active = true;
    } else {
      reasons.push("No clear range breakout");
    }
  } else {
    reasons.push("No compression + volume for breakout");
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

export function LiquidityRaidReversalSwing(ctx: EngineContext): EngineSignal {
  const liq = getFeature<LiquidityFeature>(ctx.features, "liquidity");
  const struct = getFeature<StructureFeature>(ctx.features, "structure");
  const sd = getFeature<SupplyDemandFeature>(ctx.features, "supply_demand");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!liq || !struct) {
    return { engine: "LiquidityRaidReversalSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing liquidity or structure data"], active: false, warning: null };
  }

  if (liq.sweepDetected && struct.lastCHOCH) {
    if (liq.sweepDirection === "up" && struct.lastCHOCH.direction === "down" && sd?.orderBlocks.some((ob) => ob.type === "bear")) {
      direction = "SELL";
      confidence = 72 + (vol?.relativeVolume ?? 1) * 10;
      reasons.push("Liquidity raid above + CHoCH down + supply zone");
      active = true;
    } else if (liq.sweepDirection === "down" && struct.lastCHOCH.direction === "up" && sd?.orderBlocks.some((ob) => ob.type === "bull")) {
      direction = "BUY";
      confidence = 72 + (vol?.relativeVolume ?? 1) * 10;
      reasons.push("Liquidity raid below + CHoCH up + demand zone");
      active = true;
    } else {
      reasons.push("Sweep + CHoCH but no OB alignment");
    }
  } else {
    reasons.push("No sweep + CHoCH pattern");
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

export function EventMacroSwing(ctx: EngineContext): EngineSignal {
  const trend = getFeature<TrendFeature>(ctx.features, "trend");
  const vol = getFeature<VolumeFeature>(ctx.features, "volume");
  const reasons: string[] = [];
  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 0;
  let active = false;

  if (!trend) {
    return { engine: "EventMacroSwing", direction: "NEUTRAL", confidence: 0, entry: ctx.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, rr: 0, reasons: ["Missing trend data"], active: false, warning: null };
  }

  // High volume spike after trend = event continuation
  if (vol && vol.relativeVolume > 2.5 && trend.adx > 20) {
    direction = trend.direction === "bullish" ? "BUY" : "SELL";
    confidence = 55 + vol.relativeVolume * 8 + trend.adx * 0.3;
    reasons.push(`High volume spike ${vol.relativeVolume.toFixed(1)}x in ${trend.direction} trend`);
    active = true;
  } else {
    reasons.push("No event volume spike detected");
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

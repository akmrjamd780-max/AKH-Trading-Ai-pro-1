/**
 * ── ANALYSIS ORCHESTRATOR ──
 * Central coordinator for the analytical pipeline.
 * Pipeline: Raw Data → Normalization → Feature Extraction → Registry →
 * Analyzers → Engines → Regime → Timeframe Arbitration → Confluence →
 * Confidence → Validation → Output
 *
 * All analyzers run ONLY through this orchestrator.
 */

import {
  analyzeTrend,
  analyzeStructure,
  analyzeLiquidity,
  analyzeVolume,
  analyzeMomentum,
  analyzeVolatility,
  analyzeSupplyDemand,
  analyzeOrderFlow,
  analyzePatterns,
  analyzeMicrostructure,
  analyzeSession,
  analyzeMarketProfile,
  fibonacciLevels,
  swings,
} from "./analyzers";
import type { Feature, FeatureType } from "./featureStore";
import { globalFeatureStore } from "./featureStore";
import { globalFeatureRegistry } from "./featureRegistry";
import { classifyRegime, type RegimeResult } from "./regimeClassifier";
import {
  SCALP_ENGINE_FUNCTIONS,
  SWING_ENGINE_FUNCTIONS,
  type EngineSignal,
  type EngineContext,
} from "./engines";
import { getEnginesByMode } from "./engineRegistry";

export interface Candle {
  time: number; open: number; high: number; low: number; close: number; volume: number;
}

export interface TimeframeArbitration {
  htf: { timeframe: string; bias: string; score: number };
  mtf: { timeframe: string; bias: string; score: number };
  ltf: { timeframe: string; bias: string; score: number };
  final_score: number;
  alignment: string;
  veto: boolean;
}

export interface ConfluenceScores {
  structure: number;
  trend: number;
  zone: number;
  liquidity: number;
  volume: number;
  mtf: number;
  price_action: number;
  overall: number;
}

export interface DecisionOutput {
  action: "BUY" | "SELL" | "WAIT";
  confidence: number;
  quality: "excellent" | "good" | "fair" | "poor";
}

export interface ExecutionPlan {
  entry_type: "market" | "limit";
  entry_price: number;
  stop_loss: number;
  take_profits: [number, number, number];
  risk_reward: number;
}

export interface ValidationResult {
  valid: boolean;
  warnings: string[];
  errors: string[];
}

export interface UnifiedOutput {
  symbol: string;
  timestamp: string;
  trade_mode: "scalp" | "swing";
  market_regime: { name: string; score: number; confidence: number };
  timeframe_arbitration: TimeframeArbitration;
  engines: {
    scalp: { enabled: boolean; selected_engine: string | null; alternatives: string[]; signals: EngineSignal[] };
    swing: { enabled: boolean; selected_engine: string | null; alternatives: string[]; signals: EngineSignal[] };
  };
  confluence: ConfluenceScores;
  decision: DecisionOutput;
  execution: ExecutionPlan;
  validation: ValidationResult;
  output: { summary: string; reasons: string[]; report_type: "professional" };
}

export class AnalysisOrchestrator {
  private symbol: string;
  private tf: string;
  private mode: "scalp" | "swing";
  private candles: Candle[];

  constructor(symbol: string, tf: string, mode: "scalp" | "swing", candles: Candle[]) {
    this.symbol = symbol;
    this.tf = tf;
    this.mode = mode;
    this.candles = candles;
  }

  async run(): Promise<UnifiedOutput> {
    const start = Date.now();

    // Step 1: Extract all features
    const features = this.extractFeatures();

    // Step 2: Store features
    for (const f of features) {
      globalFeatureStore.set(this.symbol, this.tf, f);
    }

    // Step 3: Classify regime
    const regime = classifyRegime(features);

    // Step 4: Run engines
    const ctx = this.buildContext(features);
    const scalpSignals = SCALP_ENGINE_FUNCTIONS.map((fn) => fn(ctx));
    const swingSignals = SWING_ENGINE_FUNCTIONS.map((fn) => fn(ctx));

    // Step 5: Timeframe arbitration (simulated multi-TF)
    const tfArb = this.timeframeArbitration(features);

    // Step 6: Confluence scoring
    const confluence = this.scoreConfluence(features, scalpSignals, swingSignals, tfArb);

    // Step 7: Decision
    const decision = this.makeDecision(scalpSignals, swingSignals, confluence, regime);

    // Step 8: Execution plan
    const execution = this.buildExecution(decision, ctx);

    // Step 9: Validation
    const validation = this.validate(decision, execution, features);

    // Step 10: Format output
    const output = this.formatOutput(regime, decision, scalpSignals, swingSignals, confluence, validation, tfArb, execution);

    console.log(`[Orchestrator] ${this.symbol} ${this.tf} ${this.mode} completed in ${Date.now() - start}ms`);
    return output;
  }

  private extractFeatures(): Feature[] {
    const requiredTypes = this.mode === "scalp"
      ? ["trend", "structure", "liquidity", "volume", "momentum", "volatility", "supply_demand", "pattern", "microstructure", "session", "market_profile"]
      : ["trend", "structure", "liquidity", "volume", "momentum", "volatility", "supply_demand", "pattern", "session", "market_profile"];

    const features: Feature[] = [];
    features.push(analyzeTrend(this.candles, this.tf));
    features.push(analyzeStructure(this.candles, this.tf));
    features.push(analyzeLiquidity(this.candles, this.tf));
    features.push(analyzeVolume(this.candles, this.tf));
    features.push(analyzeMomentum(this.candles, this.tf));
    features.push(analyzeVolatility(this.candles, this.tf));
    features.push(analyzeSupplyDemand(this.candles, this.tf));
    features.push(analyzeOrderFlow(this.candles, this.tf));
    features.push(analyzePatterns(this.candles, this.tf));
    features.push(analyzeMicrostructure(this.candles, this.tf));
    features.push(analyzeSession(this.candles, this.tf));
    features.push(analyzeMarketProfile(this.candles, this.tf));
    const sw = swings(this.candles, 3);
    features.push(fibonacciLevels(this.candles, sw, this.tf));

    // Only compute what registry requires
    const order = globalFeatureRegistry.resolveOrder(requiredTypes);
    return features.filter((f) => order.includes(f.type));
  }

  private buildContext(features: Feature[]): EngineContext {
    const last = this.candles[this.candles.length - 1];
    const vola = features.find((f) => f.type === "volatility") as any;
    return {
      symbol: this.symbol,
      price: last.close,
      atr: vola?.atr ?? last.close * 0.001,
      candles: this.candles,
      features,
    };
  }

  private timeframeArbitration(features: Feature[]): TimeframeArbitration {
    const trend = features.find((f) => f.type === "trend") as any;
    const struct = features.find((f) => f.type === "structure") as any;
    const mom = features.find((f) => f.type === "momentum") as any;

    const htfBias = trend?.direction ?? "neutral";
    const mtfBias = struct?.lastBOS?.direction === "up" ? "bullish" : struct?.lastBOS?.direction === "down" ? "bearish" : "neutral";
    const ltfBias = mom?.macdCross === "bullish" ? "bullish" : mom?.macdCross === "bearish" ? "bearish" : "neutral";

    const htfScore = Math.round((trend?.adx ?? 20) * (trend?.direction === "bullish" ? 1 : 0.8));
    const mtfScore = Math.round((struct?.bosCount ?? 0) * 10 + 50);
    const ltfScore = Math.round((mom?.momentumScore ?? 30) + 40);

    const aligned = htfBias === mtfBias && mtfBias === ltfBias;
    const partial = htfBias === mtfBias || mtfBias === ltfBias || htfBias === ltfBias;
    const alignment = aligned ? "full_alignment" : partial ? "partial_alignment" : "conflict";
    const veto = htfBias !== "neutral" && ltfBias !== "neutral" && htfBias !== ltfBias;

    return {
      htf: { timeframe: "H4", bias: htfBias, score: Math.min(100, htfScore) },
      mtf: { timeframe: "H1", bias: mtfBias, score: Math.min(100, mtfScore) },
      ltf: { timeframe: "M15", bias: ltfBias, score: Math.min(100, ltfScore) },
      final_score: Math.round((htfScore + mtfScore + ltfScore) / 3),
      alignment,
      veto,
    };
  }

  private scoreConfluence(features: Feature[], scalp: EngineSignal[], swing: EngineSignal[], tfArb: TimeframeArbitration): ConfluenceScores {
    const struct = features.find((f) => f.type === "structure") as any;
    const trend = features.find((f) => f.type === "trend") as any;
    const sd = features.find((f) => f.type === "supply_demand") as any;
    const liq = features.find((f) => f.type === "liquidity") as any;
    const vol = features.find((f) => f.type === "volume") as any;
    const pat = features.find((f) => f.type === "pattern") as any;

    const activeScalp = scalp.filter((s) => s.active);
    const activeSwing = swing.filter((s) => s.active);
    const allSignals = [...activeScalp, ...activeSwing];

    const structureScore = Math.min(100, (struct?.bosCount ?? 0) * 12 + (struct?.chochCount ?? 0) * 8 + 40);
    const trendScore = Math.min(100, (trend?.adx ?? 20) * 2 + (trend?.strength ?? 0) * 0.3);
    const zoneScore = Math.min(100, (sd?.orderBlocks?.length ?? 0) * 12 + (sd?.premiumDiscount ? 20 : 0) + 30);
    const liquidityScore = Math.min(100, (liq?.buySideLiquidity?.length ?? 0) * 10 + (liq?.sellSideLiquidity?.length ?? 0) * 10 + (liq?.sweepDetected ? 25 : 0) + 30);
    const volumeScore = Math.min(100, (vol?.relativeVolume ?? 1) * 25 + 40);
    const mtfScore = tfArb.final_score;
    const priceActionScore = Math.min(100, (pat?.detected?.length ?? 0) * 12 + (pat?.fvg?.length ?? 0) * 8 + 40);
    const overall = Math.round((structureScore + trendScore + zoneScore + liquidityScore + volumeScore + mtfScore + priceActionScore) / 7);

    return {
      structure: structureScore,
      trend: trendScore,
      zone: zoneScore,
      liquidity: liquidityScore,
      volume: volumeScore,
      mtf: mtfScore,
      price_action: priceActionScore,
      overall,
    };
  }

  private makeDecision(scalp: EngineSignal[], swing: EngineSignal[], confluence: ConfluenceScores, regime: RegimeResult): DecisionOutput {
    const active = this.mode === "scalp" ? scalp.filter((s) => s.active) : swing.filter((s) => s.active);
    const best = active.sort((a, b) => b.confidence - a.confidence)[0];

    if (!best || confluence.overall < 40) {
      return { action: "WAIT", confidence: Math.round(confluence.overall), quality: "poor" };
    }

    const buyCount = active.filter((s) => s.direction === "BUY").length;
    const sellCount = active.filter((s) => s.direction === "SELL").length;

    let action: "BUY" | "SELL" | "WAIT";
    if (buyCount > sellCount && buyCount > 0) action = "BUY";
    else if (sellCount > buyCount && sellCount > 0) action = "SELL";
    else action = "WAIT";

    const confidence = Math.round(best.confidence * 0.6 + confluence.overall * 0.4);
    const quality = confidence >= 80 ? "excellent" : confidence >= 65 ? "good" : confidence >= 45 ? "fair" : "poor";

    return { action, confidence, quality };
  }

  private buildExecution(decision: DecisionOutput, ctx: EngineContext): ExecutionPlan {
    if (decision.action === "WAIT") {
      return { entry_type: "market", entry_price: 0, stop_loss: 0, take_profits: [0, 0, 0], risk_reward: 0 };
    }
    const sl = calcSL(ctx, decision.action, this.mode === "scalp" ? 1.5 : 2.5);
    const tps = calcTPs(ctx, decision.action, this.mode === "scalp" ? 1.5 : 3.0);
    const rr = Math.abs((tps.tp2 - ctx.price) / (ctx.price - sl));
    return {
      entry_type: "market",
      entry_price: ctx.price,
      stop_loss: sl,
      take_profits: [tps.tp1, tps.tp2, tps.tp3],
      risk_reward: Math.round(rr * 10) / 10,
    };
  }

  private validate(decision: DecisionOutput, execution: ExecutionPlan, features: Feature[]): ValidationResult {
    const warnings: string[] = [];
    const errors: string[] = [];
    const vola = features.find((f) => f.type === "volatility") as any;
    const vol = features.find((f) => f.type === "volume") as any;

    if (vola?.volatilityState === "extreme") warnings.push("Extreme volatility - reduce position size");
    if (vol?.relativeVolume < 0.5) warnings.push("Low volume - weak signal confirmation");
    if (decision.confidence < 50) warnings.push("Low confidence signal");
    if (execution.risk_reward < 1.0 && decision.action !== "WAIT") warnings.push("Risk:Reward below 1:1");
    if (this.candles.length < 50) errors.push("Insufficient data for analysis");

    return { valid: errors.length === 0, warnings, errors };
  }

  private formatOutput(regime: RegimeResult, decision: DecisionOutput, scalp: EngineSignal[], swing: EngineSignal[], confluence: ConfluenceScores, validation: ValidationResult, tfArb: TimeframeArbitration, execution: ExecutionPlan): UnifiedOutput {
    const bestScalp = scalp.filter((s) => s.active).sort((a, b) => b.confidence - a.confidence)[0];
    const bestSwing = swing.filter((s) => s.active).sort((a, b) => b.confidence - a.confidence)[0];

    const summary = decision.action === "WAIT"
      ? `${this.symbol} ${this.tf}: No clear setup. Regime: ${regime.name}. Confluence: ${confluence.overall}/100.`
      : `${this.symbol} ${this.tf}: ${decision.action} signal via ${this.mode === "scalp" ? bestScalp?.engine : bestSwing?.engine}. Confidence ${decision.confidence}%. R:R ${execution.risk_reward}.`;

    const reasons: string[] = [];
    if (bestScalp) reasons.push(...bestScalp.reasons);
    if (bestSwing) reasons.push(...bestSwing.reasons);
    reasons.push(...regime.evidence);

    return {
      symbol: this.symbol,
      timestamp: new Date().toISOString(),
      trade_mode: this.mode,
      market_regime: { name: regime.name, score: regime.score, confidence: regime.confidence },
      timeframe_arbitration: tfArb,
      engines: {
        scalp: {
          enabled: this.mode === "scalp",
          selected_engine: bestScalp?.engine ?? null,
          alternatives: scalp.filter((s) => s.active && s.engine !== bestScalp?.engine).map((s) => s.engine),
          signals: scalp,
        },
        swing: {
          enabled: this.mode === "swing",
          selected_engine: bestSwing?.engine ?? null,
          alternatives: swing.filter((s) => s.active && s.engine !== bestSwing?.engine).map((s) => s.engine),
          signals: swing,
        },
      },
      confluence,
      decision,
      execution,
      validation,
      output: { summary, reasons, report_type: "professional" },
    };
  }
}

// Helpers
function calcSL(ctx: EngineContext, direction: "BUY" | "SELL" | "WAIT", multiplier: number): number {
  if (direction === "WAIT") return 0;
  const dist = ctx.atr * multiplier;
  return direction === "BUY" ? ctx.price - dist : ctx.price + dist;
}

function calcTPs(ctx: EngineContext, direction: "BUY" | "SELL" | "WAIT", rr: number): { tp1: number; tp2: number; tp3: number } {
  if (direction === "WAIT") return { tp1: 0, tp2: 0, tp3: 0 };
  const slDist = Math.abs(ctx.price - calcSL(ctx, direction, 1.5));
  const tp1Dist = slDist * rr * 0.5;
  const tp2Dist = slDist * rr;
  const tp3Dist = slDist * rr * 1.5;
  if (direction === "BUY") {
    return { tp1: ctx.price + tp1Dist, tp2: ctx.price + tp2Dist, tp3: ctx.price + tp3Dist };
  }
  return { tp1: ctx.price - tp1Dist, tp2: ctx.price - tp2Dist, tp3: ctx.price - tp3Dist };
}

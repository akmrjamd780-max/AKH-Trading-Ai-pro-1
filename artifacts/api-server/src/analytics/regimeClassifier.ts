/**
 * ── MARKET REGIME CLASSIFIER ──
 * 8 regimes: Trending Up/Down, Range/Balance, Compression, Expansion,
 * Liquidity Hunt, News-Driven, Mean-Reversion.
 */

import type { Feature, TrendFeature, VolatilityFeature, LiquidityFeature, MomentumFeature, VolumeFeature, PatternFeature } from "./featureStore";

export type MarketRegime =
  | "trending_up" | "trending_down"
  | "range_balance"
  | "compression"
  | "expansion"
  | "liquidity_hunt"
  | "news_driven"
  | "mean_reversion";

export interface RegimeResult {
  name: MarketRegime;
  score: number;
  confidence: number;
  evidence: string[];
}

export function classifyRegime(features: Feature[]): RegimeResult {
  const trend = features.find((f) => f.type === "trend") as TrendFeature | undefined;
  const vol = features.find((f) => f.type === "volatility") as VolatilityFeature | undefined;
  const liq = features.find((f) => f.type === "liquidity") as LiquidityFeature | undefined;
  const mom = features.find((f) => f.type === "momentum") as MomentumFeature | undefined;
  const volume = features.find((f) => f.type === "volume") as VolumeFeature | undefined;
  const pattern = features.find((f) => f.type === "pattern") as PatternFeature | undefined;

  const scores: Record<MarketRegime, number> = {
    trending_up: 0, trending_down: 0,
    range_balance: 0, compression: 0, expansion: 0,
    liquidity_hunt: 0, news_driven: 0, mean_reversion: 0,
  };
  const evidence: Record<MarketRegime, string[]> = {
    trending_up: [], trending_down: [],
    range_balance: [], compression: [], expansion: [],
    liquidity_hunt: [], news_driven: [], mean_reversion: [],
  };

  // Trend scoring
  if (trend) {
    if (trend.direction === "bullish" && trend.adx > 25) {
      scores.trending_up += trend.strength * 0.4 + trend.adx * 0.3;
      evidence.trending_up.push(`ADX ${trend.adx.toFixed(1)} with bullish EMA alignment`);
    }
    if (trend.direction === "bearish" && trend.adx > 25) {
      scores.trending_down += trend.strength * 0.4 + trend.adx * 0.3;
      evidence.trending_down.push(`ADX ${trend.adx.toFixed(1)} with bearish EMA alignment`);
    }
    if (trend.adx < 20) {
      scores.range_balance += (20 - trend.adx) * 2;
      evidence.range_balance.push(`Low ADX ${trend.adx.toFixed(1)} indicates ranging market`);
    }
  }

  // Volatility scoring
  if (vol) {
    if (vol.compression) {
      scores.compression += 50 + (vol.atrPercent < 0.2 ? 30 : 0);
      evidence.compression.push(`Bollinger compression detected, ATR% ${vol.atrPercent.toFixed(2)}`);
    }
    if (vol.expansion) {
      scores.expansion += 50 + (vol.atrPercent > 1.0 ? 30 : 0);
      evidence.expansion.push(`Volatility expansion, ATR% ${vol.atrPercent.toFixed(2)}`);
    }
    if (vol.volatilityState === "high" || vol.volatilityState === "extreme") {
      scores.news_driven += 30;
      evidence.news_driven.push(`High volatility state: ${vol.volatilityState}`);
    }
  }

  // Liquidity scoring
  if (liq) {
    if (liq.sweepDetected) {
      scores.liquidity_hunt += 70;
      evidence.liquidity_hunt.push(`Liquidity sweep detected ${liq.sweepDirection}`);
    }
    if (liq.buySideLiquidity.length > 2 || liq.sellSideLiquidity.length > 2) {
      scores.liquidity_hunt += 20;
      evidence.liquidity_hunt.push(`Multiple liquidity pools: ${liq.buySideLiquidity.length + liq.sellSideLiquidity.length}`);
    }
  }

  // Momentum / Mean Reversion
  if (mom) {
    if (mom.rsi > 70 || mom.rsi < 30) {
      scores.mean_reversion += Math.abs(mom.rsi - 50) * 1.5;
      evidence.mean_reversion.push(`RSI extreme: ${mom.rsi.toFixed(1)}`);
    }
    if (mom.macdCross !== "none") {
      const regime = mom.macdCross === "bullish" ? "trending_up" : "trending_down";
      scores[regime] += 20;
      evidence[regime].push(`MACD ${mom.macdCross} cross`);
    }
  }

  // Volume
  if (volume) {
    if (volume.relativeVolume > 2.0) {
      scores.news_driven += 30;
      scores.expansion += 20;
      evidence.news_driven.push(`Volume spike: ${volume.relativeVolume.toFixed(1)}x average`);
    }
  }

  // Pattern
  if (pattern) {
    if (pattern.doubleTop || pattern.doubleBottom) {
      scores.range_balance += 30;
      evidence.range_balance.push(`Double ${pattern.doubleTop ? "top" : "bottom"} pattern detected`);
    }
    if (pattern.fvg.length > 0) {
      const fvgRegime = trend?.direction === "bullish" ? "trending_up" : trend?.direction === "bearish" ? "trending_down" : "range_balance";
      scores[fvgRegime] += 15;
      evidence[fvgRegime].push(`${pattern.fvg.length} FVG zones present`);
    }
  }

  const best = (Object.entries(scores) as [MarketRegime, number][])
    .sort((a, b) => b[1] - a[1])[0];

  const confidence = Math.min(0.95, best[1] / 150);

  return {
    name: best[0],
    score: Math.round(best[1]),
    confidence: Math.round(confidence * 100) / 100,
    evidence: evidence[best[0]] || [],
  };
}

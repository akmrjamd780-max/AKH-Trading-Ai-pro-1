import { MarketSymbol, Timeframe, TradingMode, Signal, SymbolMeta } from "./types";
import { SYMBOL_META } from "./symbols";
import { generateCandles } from "./mockData";
import { analyze } from "./strategy";
import { generateSignal } from "./strategy";

export interface ScanCriteria {
  minConfidence?: number;
  direction?: "BUY" | "SELL";
  minVolatility?: number;
  maxSpread?: number;
  timeframes?: Timeframe[];
  modes?: TradingMode[];
  categories?: ("metals" | "fx" | "crypto" | "indices" | "energy")[];
  onlyActiveSignals?: boolean;
  minRr?: number;
}

export interface ScanResult {
  symbol: MarketSymbol;
  meta: SymbolMeta;
  signals: Signal[];
  bestSignal: Signal | null;
  volatility: number;
  trend: "bullish" | "bearish" | "neutral";
  trendStrength: number;
  volumeChange: number;
  score: number;
}

export function scanMarkets(criteria: ScanCriteria = {}): ScanResult[] {
  const symbols = Object.keys(SYMBOL_META) as MarketSymbol[];
  const results: ScanResult[] = [];

  for (const symbol of symbols) {
    const meta = SYMBOL_META[symbol];

    if (criteria.categories && !criteria.categories.includes(meta.category)) continue;
    if (criteria.maxSpread && meta.spread > criteria.maxSpread) continue;
    if (criteria.minVolatility && meta.volatility < criteria.minVolatility) continue;

    const tf = criteria.timeframes?.[0] || "M15";
    const candles = generateCandles(symbol, tf, 100);
    const analysis = analyze(symbol, tf, "Balanced");

    const signals: Signal[] = [];
    const modes = criteria.modes || ["Balanced"];
    for (const mode of modes) {
      const signal = generateSignal(symbol, tf, mode, analysis);
      if (signal) signals.push(signal);
    }

    if (criteria.onlyActiveSignals && signals.length === 0) continue;

    const bestSignal = signals.length > 0
      ? signals.reduce((a, b) => (a.confidence > b.confidence ? a : b))
      : null;

    if (criteria.minConfidence && bestSignal && bestSignal.confidence < criteria.minConfidence) continue;
    if (criteria.direction && bestSignal && bestSignal.direction !== criteria.direction) continue;
    if (criteria.minRr && bestSignal && bestSignal.rr < criteria.minRr) continue;

    const rsi = analysis.indicators.rsi;
    const lastRsi = rsi[rsi.length - 1] ?? 50;
    const trend = lastRsi > 60 ? "bullish" : lastRsi < 40 ? "bearish" : "neutral";
    const trendStrength = Math.abs(lastRsi - 50) / 50;

    const volumes = candles.slice(-20).map((c) => c.volume);
    const avgVolume = volumes.reduce((a, b) => a + b, 0) / volumes.length;
    const lastVolume = candles[candles.length - 1]?.volume ?? avgVolume;
    const volumeChange = avgVolume > 0 ? ((lastVolume - avgVolume) / avgVolume) * 100 : 0;

    let score = 0;
    if (bestSignal) score += bestSignal.confidence * 0.5;
    score += trendStrength * 30;
    score += Math.abs(volumeChange) * 0.2;
    score += meta.volatility * 1000;

    results.push({
      symbol,
      meta,
      signals,
      bestSignal,
      volatility: meta.volatility,
      trend,
      trendStrength,
      volumeChange,
      score,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

export function getTopMovers(symbols: MarketSymbol[] = Object.keys(SYMBOL_META) as MarketSymbol[], limit: number = 5): { symbol: MarketSymbol; change: number; direction: "up" | "down" }[] {
  const results = symbols.map((symbol) => {
    const candles = generateCandles(symbol, "M15", 100);
    const last = candles[candles.length - 1]!;
    const prev = candles[Math.max(0, candles.length - 20)]!;
    const change = ((last.close - prev.close) / prev.close) * 100;
    return {
      symbol,
      change,
      direction: change > 0 ? "up" as const : "down" as const,
    };
  });

  return results
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, limit);
}

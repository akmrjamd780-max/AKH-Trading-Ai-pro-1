import { MarketSymbol } from "./types";
import { SYMBOL_META } from "./symbols";
import { generateCandles } from "./mockData";

export interface HeatmapCell {
  symbol: MarketSymbol;
  display: string;
  category: string;
  change1h: number;
  change4h: number;
  change1d: number;
  change1w: number;
  volatility: number;
  volume: number;
  trend: "bullish" | "bearish" | "neutral";
  strength: number;
  color: string;
}

export function generateMarketHeatmap(): HeatmapCell[] {
  const symbols = Object.keys(SYMBOL_META) as MarketSymbol[];
  const cells: HeatmapCell[] = [];

  for (const symbol of symbols) {
    const meta = SYMBOL_META[symbol];
    const candles1h = generateCandles(symbol, "H1", 50);
    const candles4h = generateCandles(symbol, "H4", 50);
    const candlesD1 = generateCandles(symbol, "D1", 20);
    const candlesW1 = generateCandles(symbol, "W1", 10);

    const last1h = candles1h[candles1h.length - 1]!.close;
    const prev1h = candles1h[candles1h.length - 2]!.close;
    const change1h = ((last1h - prev1h) / prev1h) * 100;

    const last4h = candles4h[candles4h.length - 1]!.close;
    const prev4h = candles4h[candles4h.length - 2]!.close;
    const change4h = ((last4h - prev4h) / prev4h) * 100;

    const lastD1 = candlesD1[candlesD1.length - 1]!.close;
    const prevD1 = candlesD1[candlesD1.length - 2]!.close;
    const change1d = ((lastD1 - prevD1) / prevD1) * 100;

    const lastW1 = candlesW1[candlesW1.length - 1]!.close;
    const prevW1 = candlesW1[candlesW1.length - 2]!.close;
    const change1w = ((lastW1 - prevW1) / prevW1) * 100;

    const trend = change1d > 0.5 ? "bullish" : change1d < -0.5 ? "bearish" : "neutral";
    const strength = Math.abs(change1d) + Math.abs(change4h) * 0.5 + Math.abs(change1h) * 0.3;

    const color = trend === "bullish"
      ? `rgba(34, 197, 94, ${Math.min(0.1 + strength / 10, 0.9)})`
      : trend === "bearish"
      ? `rgba(239, 68, 68, ${Math.min(0.1 + strength / 10, 0.9)})`
      : `rgba(156, 163, 175, 0.3)`;

    cells.push({
      symbol,
      display: meta.display,
      category: meta.category,
      change1h,
      change4h,
      change1d,
      change1w,
      volatility: meta.volatility,
      volume: candles1h[candles1h.length - 1]!.volume,
      trend,
      strength,
      color,
    });
  }

  return cells.sort((a, b) => b.strength - a.strength);
}

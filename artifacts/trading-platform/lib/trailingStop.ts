import { symbolMeta } from "./symbols";
import type { MarketSymbol } from "./types";

export interface TrailingStopResult {
  atr: number;
  trailDistance: number;
  trailStopPrice: number;
  breakevenPrice: number;
  breakevenPercent: number;
  levels: { label: string; price: number }[];
}

export function calculateTrailingStop(
  symbol: MarketSymbol,
  direction: "BUY" | "SELL",
  entryPrice: number,
  slPrice: number,
  atrMultiplier: number = 1.5,
  highPrice?: number,
  lowPrice?: number,
): TrailingStopResult {
  const meta = symbolMeta(symbol);
  const atr = meta.volatility * 0.1;
  const trailDistance = atr * atrMultiplier;

  const currentHigh = highPrice ?? entryPrice + atr * 2;
  const currentLow = lowPrice ?? entryPrice - atr * 2;

  const trailStopPrice =
    direction === "BUY"
      ? Math.max(entryPrice - trailDistance, currentHigh - trailDistance)
      : Math.min(entryPrice + trailDistance, currentLow + trailDistance);

  const breakevenPrice = direction === "BUY" ? entryPrice + meta.spread * 2 : entryPrice - meta.spread * 2;
  const breakevenPercent = Math.abs((breakevenPrice - entryPrice) / entryPrice) * 100;

  const levels = [
    { label: "BE", price: breakevenPrice },
    { label: "1x ATR", price: direction === "BUY" ? entryPrice + trailDistance : entryPrice - trailDistance },
    { label: "2x ATR", price: direction === "BUY" ? entryPrice + trailDistance * 2 : entryPrice - trailDistance * 2 },
    { label: "3x ATR", price: direction === "BUY" ? entryPrice + trailDistance * 3 : entryPrice - trailDistance * 3 },
  ];

  return { atr, trailDistance, trailStopPrice, breakevenPrice, breakevenPercent, levels };
}

export function shouldMoveToBreakeven(
  direction: "BUY" | "SELL",
  entryPrice: number,
  currentPrice: number,
  minDistancePercent: number = 1,
): boolean {
  const movePercent = Math.abs((currentPrice - entryPrice) / entryPrice) * 100;
  const profitable = direction === "BUY" ? currentPrice > entryPrice : currentPrice < entryPrice;
  return profitable && movePercent >= minDistancePercent;
}

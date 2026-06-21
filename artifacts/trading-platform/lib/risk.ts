import { symbolMeta } from "./symbols";
import { MarketSymbol, PositionSizing, RiskParams } from "./types";

export function calculateSize(
  symbol: MarketSymbol,
  entry: number,
  sl: number,
  tp: number,
  params: RiskParams,
): PositionSizing {
  const meta = symbolMeta(symbol);
  const stopDist = Math.abs(entry - sl);
  const riskAmount = params.accountSize * (params.riskPercent / 100);
  const moneyPerUnit = stopDist * meta.contractSize;
  const lotSize = moneyPerUnit > 0 ? riskAmount / moneyPerUnit : 0;
  const units = lotSize * meta.contractSize;
  const potentialReward = Math.abs(tp - entry) * units;
  return {
    lotSize: Math.max(0, lotSize),
    units: Math.max(0, units),
    stopDistance: stopDist,
    riskAmount,
    potentialReward,
    contractSize: meta.contractSize,
    pipSize: meta.pipSize,
  };
}

export function trailingStopPrice(
  direction: "BUY" | "SELL",
  currentPrice: number,
  highestSinceEntry: number,
  lowestSinceEntry: number,
  trailDistance: number,
): number {
  if (direction === "BUY") {
    return Math.max(currentPrice - trailDistance, highestSinceEntry - trailDistance);
  }
  return Math.min(currentPrice + trailDistance, lowestSinceEntry + trailDistance);
}

export function shouldMoveToBreakEven(
  direction: "BUY" | "SELL",
  entry: number,
  currentPrice: number,
  tp1: number,
): boolean {
  if (direction === "BUY") return currentPrice >= entry + (tp1 - entry) * 0.5;
  return currentPrice <= entry - (entry - tp1) * 0.5;
}

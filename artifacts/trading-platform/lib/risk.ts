import { RiskParams } from "./types";

export function calculatePositionSize(
  accountSize: number,
  riskPercent: number,
  entry: number,
  sl: number,
  symbol: string
): number {
  const riskAmount = accountSize * (riskPercent / 100);
  const stopDistance = Math.abs(entry - sl);
  
  if (stopDistance === 0) return 0;

  // Simplified lot size calculation (mocked for demo)
  // For FX: 1 lot = 100,000 units. Pip value roughly $10 per pip (varies by pair).
  // For Gold: 1 lot = 100 oz.
  // For BTC: 1 lot = 1 BTC.
  
  let valuePerUnit = 1;
  if (symbol.includes("USD")) {
    if (symbol === "BTCUSD") valuePerUnit = 1;
    else if (symbol === "XAUUSD") valuePerUnit = 100;
    else valuePerUnit = 100000;
  }

  const riskPerUnit = stopDistance;
  const units = riskAmount / riskPerUnit;
  const lots = units / valuePerUnit;

  return lots;
}

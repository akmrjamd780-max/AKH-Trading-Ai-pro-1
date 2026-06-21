import { MarketSymbol, SymbolMeta } from "./types";
import { SYMBOL_META } from "./symbols";

export interface PipValueResult {
  symbol: MarketSymbol;
  pipValue: number;
  pipValuePerLot: number;
  lotSize: number;
  contractSize: number;
  decimals: number;
  pipSize: number;
}

export interface MarginResult {
  symbol: MarketSymbol;
  lotSize: number;
  leverage: number;
  marginRequired: number;
  marginCurrency: string;
}

export interface SwapResult {
  symbol: MarketSymbol;
  lotSize: number;
  longSwap: number;
  shortSwap: number;
  dailyLong: number;
  dailyShort: number;
  weeklyLong: number;
  weeklyShort: number;
  monthlyLong: number;
  monthlyShort: number;
}

export interface PositionSizeResult {
  symbol: MarketSymbol;
  accountSize: number;
  riskPercent: number;
  riskAmount: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  stopDistance: number;
  stopDistancePips: number;
  pipValue: number;
  lotSize: number;
  units: number;
  maxPositionValue: number;
  leverageRequired: number;
  marginRequired: number;
  rr: number;
  potentialProfit: number;
  potentialLoss: number;
  breakevenPrice: number;
  breakEvenAfterSpread: number;
  isViable: boolean;
  warnings: string[];
}

export interface FibonacciResult {
  levels: { level: number; price: number; label: string }[];
  high: number;
  low: number;
  direction: "up" | "down";
}

export interface PivotPointResult {
  pivot: number;
  r1: number; r2: number; r3: number;
  s1: number; s2: number; s3: number;
  type: "classic" | "cam" | "woodie" | "demark";
}

export interface CorrelationResult {
  symbolA: MarketSymbol;
  symbolB: MarketSymbol;
  correlation: number;
  strength: "strong" | "moderate" | "weak";
  direction: "positive" | "negative";
}

export function calculatePipValue(symbol: MarketSymbol, lotSize: number = 1.0): PipValueResult {
  const meta = SYMBOL_META[symbol];
  const pipValue = meta.pipSize * meta.contractSize * lotSize;
  return {
    symbol,
    pipValue,
    pipValuePerLot: meta.pipSize * meta.contractSize,
    lotSize,
    contractSize: meta.contractSize,
    decimals: meta.decimals,
    pipSize: meta.pipSize,
  };
}

export function calculateMargin(
  symbol: MarketSymbol,
  lotSize: number,
  leverage: number = 100,
  price?: number
): MarginResult {
  const meta = SYMBOL_META[symbol];
  const currentPrice = price ?? meta.basePrice;
  const units = lotSize * meta.contractSize;
  const marginRequired = (units * currentPrice) / leverage;
  const marginCurrency = symbol.includes("USD") && symbol.startsWith("USD")
    ? symbol.replace("USD", "")
    : "USD";
  return {
    symbol,
    lotSize,
    leverage,
    marginRequired,
    marginCurrency,
  };
}

export function calculateSwap(
  symbol: MarketSymbol,
  lotSize: number,
  longRate?: number,
  shortRate?: number
): SwapResult {
  const meta = SYMBOL_META[symbol];
  const units = lotSize * meta.contractSize;
  const baseLong = longRate ?? (symbol.includes("USD") ? -2.5 : 1.5);
  const baseShort = shortRate ?? (symbol.includes("USD") ? 1.5 : -2.5);
  const longSwap = (units * baseLong) / 100;
  const shortSwap = (units * baseShort) / 100;
  return {
    symbol,
    lotSize,
    longSwap,
    shortSwap,
    dailyLong: longSwap,
    dailyShort: shortSwap,
    weeklyLong: longSwap * 7,
    weeklyShort: shortSwap * 7,
    monthlyLong: longSwap * 30,
    monthlyShort: shortSwap * 30,
  };
}

export function calculatePositionSize(
  symbol: MarketSymbol,
  accountSize: number,
  riskPercent: number,
  entryPrice: number,
  stopLoss: number,
  takeProfit?: number,
  spread: number = 0
): PositionSizeResult {
  const meta = SYMBOL_META[symbol];
  const riskAmount = accountSize * (riskPercent / 100);
  const stopDistance = Math.abs(entryPrice - stopLoss);
  const stopDistancePips = stopDistance / meta.pipSize;
  const pipValue = meta.pipSize * meta.contractSize;
  const warnings: string[] = [];

  let lotSize = 0;
  let units = 0;
  let isViable = true;

  if (stopDistance === 0) {
    warnings.push("Stop loss must be different from entry price");
    isViable = false;
  } else {
    units = riskAmount / stopDistance;
    lotSize = units / meta.contractSize;
  }

  if (lotSize < 0.01) {
    warnings.push("Lot size too small (minimum 0.01)");
  }

  if (lotSize > 100) {
    warnings.push("Lot size too large (over 100 lots)");
  }

  const rr = takeProfit && stopDistance > 0
    ? Math.abs(takeProfit - entryPrice) / stopDistance
    : 0;

  if (rr > 0 && rr < 1) {
    warnings.push("Risk/Reward ratio below 1:1");
  }

  const maxPositionValue = units * entryPrice;
  const leverageRequired = maxPositionValue / accountSize;
  const marginRequired = maxPositionValue / 100;

  if (leverageRequired > 500) {
    warnings.push("Leverage required exceeds 500:1");
  }

  const potentialProfit = takeProfit ? units * Math.abs(takeProfit - entryPrice) : 0;
  const potentialLoss = riskAmount;
  const breakevenPrice = entryPrice + (spread > 0 ? spread * (entryPrice > stopLoss ? 1 : -1) : 0);
  const breakEvenAfterSpread = spread > 0 ? entryPrice + spread * (entryPrice > stopLoss ? 1 : -1) : entryPrice;

  return {
    symbol,
    accountSize,
    riskPercent,
    riskAmount,
    entryPrice,
    stopLoss,
    takeProfit: takeProfit ?? 0,
    stopDistance,
    stopDistancePips,
    pipValue,
    lotSize,
    units,
    maxPositionValue,
    leverageRequired,
    marginRequired,
    rr,
    potentialProfit,
    potentialLoss,
    breakevenPrice,
    breakEvenAfterSpread,
    isViable,
    warnings,
  };
}

export function calculateFibonacci(
  high: number,
  low: number,
  direction: "up" | "down" = "down"
): FibonacciResult {
  const range = high - low;
  const levels = [
    { level: 0, price: direction === "down" ? high : low, label: "0%" },
    { level: 0.236, price: direction === "down" ? high - range * 0.236 : low + range * 0.236, label: "23.6%" },
    { level: 0.382, price: direction === "down" ? high - range * 0.382 : low + range * 0.382, label: "38.2%" },
    { level: 0.5, price: direction === "down" ? high - range * 0.5 : low + range * 0.5, label: "50%" },
    { level: 0.618, price: direction === "down" ? high - range * 0.618 : low + range * 0.618, label: "61.8%" },
    { level: 0.786, price: direction === "down" ? high - range * 0.786 : low + range * 0.786, label: "78.6%" },
    { level: 1, price: direction === "down" ? low : high, label: "100%" },
    { level: 1.272, price: direction === "down" ? high - range * 1.272 : low + range * 1.272, label: "127.2%" },
    { level: 1.618, price: direction === "down" ? high - range * 1.618 : low + range * 1.618, label: "161.8%" },
  ];

  return {
    levels,
    high,
    low,
    direction,
  };
}

export function calculatePivotPoints(
  high: number,
  low: number,
  close: number,
  type: "classic" | "cam" | "woodie" | "demark" = "classic"
): PivotPointResult {
  let pivot = 0;
  let r1 = 0, r2 = 0, r3 = 0;
  let s1 = 0, s2 = 0, s3 = 0;

  switch (type) {
    case "classic":
      pivot = (high + low + close) / 3;
      r1 = 2 * pivot - low;
      r2 = pivot + (high - low);
      r3 = high + 2 * (pivot - low);
      s1 = 2 * pivot - high;
      s2 = pivot - (high - low);
      s3 = low - 2 * (high - pivot);
      break;
    case "cam":
      pivot = (high + low + close) / 3;
      r1 = pivot + (high - low) * 0.382;
      r2 = pivot + (high - low) * 0.618;
      r3 = pivot + (high - low);
      s1 = pivot - (high - low) * 0.382;
      s2 = pivot - (high - low) * 0.618;
      s3 = pivot - (high - low);
      break;
    case "woodie":
      pivot = (high + low + 2 * close) / 4;
      r1 = 2 * pivot - low;
      r2 = pivot + (high - low);
      r3 = high + 2 * (pivot - low);
      s1 = 2 * pivot - high;
      s2 = pivot - (high - low);
      s3 = low - 2 * (high - pivot);
      break;
    case "demark": {
      const x = high + 2 * low + close;
      pivot = x / 4;
      r1 = x / 2 - low;
      s1 = x / 2 - high;
      r2 = r1 + (pivot - r1);
      s2 = s1 - (s1 - pivot);
      r3 = r2 + (pivot - r1);
      s3 = s2 - (s1 - pivot);
      break;
    }
  }

  return { pivot, r1, r2, r3, s1, s2, s3, type };
}

export function calculateCorrelation(
  symbolA: MarketSymbol,
  symbolB: MarketSymbol,
  period: number = 20
): CorrelationResult {
  const { generateCandles } = require("./mockData");
  const candlesA = generateCandles(symbolA, "H1", period + 5);
  const candlesB = generateCandles(symbolB, "H1", period + 5);

  const returnsA = candlesA.slice(-period).map((c: any, i: number) =>
    i === 0 ? 0 : (c.close - candlesA[candlesA.length - period + i - 1].close) / candlesA[candlesA.length - period + i - 1].close
  );
  const returnsB = candlesB.slice(-period).map((c: any, i: number) =>
    i === 0 ? 0 : (c.close - candlesB[candlesB.length - period + i - 1].close) / candlesB[candlesB.length - period + i - 1].close
  );

  const meanA = returnsA.reduce((a: number, b: number) => a + b, 0) / returnsA.length;
  const meanB = returnsB.reduce((a: number, b: number) => a + b, 0) / returnsB.length;

  let numerator = 0;
  let denomA = 0;
  let denomB = 0;

  for (let i = 0; i < returnsA.length; i++) {
    const diffA = returnsA[i] - meanA;
    const diffB = returnsB[i] - meanB;
    numerator += diffA * diffB;
    denomA += diffA * diffA;
    denomB += diffB * diffB;
  }

  const correlation = denomA > 0 && denomB > 0
    ? numerator / Math.sqrt(denomA * denomB)
    : 0;

  const absCorr = Math.abs(correlation);
  const strength = absCorr > 0.7 ? "strong" : absCorr > 0.4 ? "moderate" : "weak";
  const direction = correlation > 0 ? "positive" : "negative";

  return { symbolA, symbolB, correlation, strength, direction };
}

export function generateCorrelationMatrix(
  symbols: MarketSymbol[] = Object.keys(SYMBOL_META) as MarketSymbol[]
): CorrelationResult[] {
  const results: CorrelationResult[] = [];
  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      results.push(calculateCorrelation(symbols[i], symbols[j]));
    }
  }
  return results;
}

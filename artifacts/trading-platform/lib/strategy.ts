import { Candle, Signal, TradingMode, MarketSymbol, Timeframe } from "./types";
import { calculateEMA, calculateRSI } from "./indicators";
import { MODES } from "./modes";

export function generateSignal(symbol: MarketSymbol, timeframe: Timeframe, mode: TradingMode, candles: Candle[]): Signal {
  if (candles.length < 50) return createNeutralSignal(symbol, timeframe, mode);

  const modeParams = MODES[mode];
  const emaFast = calculateEMA(candles, modeParams.emaFast);
  const emaSlow = calculateEMA(candles, modeParams.emaSlow);
  const rsi = calculateRSI(candles, modeParams.rsiPeriod);

  const current = candles[candles.length - 1];
  const currentEmaFast = emaFast[emaFast.length - 1];
  const currentEmaSlow = emaSlow[emaSlow.length - 1];
  const currentRsi = rsi[rsi.length - 1];

  let direction: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
  let confidence = 50;

  if (currentEmaFast > currentEmaSlow && currentRsi > 50 && currentRsi < 70) {
    direction = "BUY";
    confidence = 70 + (currentRsi - 50);
  } else if (currentEmaFast < currentEmaSlow && currentRsi < 50 && currentRsi > 30) {
    direction = "SELL";
    confidence = 70 + (50 - currentRsi);
  }

  if (direction === "NEUTRAL") {
    return createNeutralSignal(symbol, timeframe, mode);
  }

  const atr = current.close * 0.005; // mock ATR
  const entry = current.close;
  const sl = direction === "BUY" ? entry - atr * 2 : entry + atr * 2;
  const tp1 = direction === "BUY" ? entry + atr * 2 : entry - atr * 2;
  const tp2 = direction === "BUY" ? entry + atr * 4 : entry - atr * 4;
  const tp3 = direction === "BUY" ? entry + atr * 6 : entry - atr * 6;

  return {
    id: `${symbol}-${timeframe}-${Date.now()}`,
    symbol,
    timeframe,
    mode,
    state: direction,
    direction,
    confidence: Math.min(Math.round(confidence), 99),
    entry,
    sl,
    tp1,
    tp2,
    tp3,
    invalidation: `Close ${direction === "BUY" ? "below" : "above"} ${sl.toFixed(5)}`,
    reasons: ["Trend alignment", "Momentum continuation"],
    factorScores: [
      { name: "Trend", score: direction === "BUY" ? 1.5 : -1.5 },
      { name: "Momentum", score: direction === "BUY" ? 1 : -1 }
    ],
    patterns: ["EMA Crossover"],
    timestamp: Date.now()
  };
}

function createNeutralSignal(symbol: MarketSymbol, timeframe: Timeframe, mode: TradingMode): Signal {
  return {
    id: `${symbol}-${timeframe}-${Date.now()}`,
    symbol,
    timeframe,
    mode,
    state: "NEUTRAL",
    direction: "NEUTRAL",
    confidence: 0,
    entry: 0,
    sl: 0,
    tp1: 0,
    tp2: 0,
    tp3: 0,
    invalidation: "N/A",
    reasons: ["Market ranging", "No clear setup"],
    factorScores: [],
    patterns: [],
    timestamp: Date.now()
  };
}

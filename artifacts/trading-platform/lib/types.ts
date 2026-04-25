export type MarketSymbol = "XAUUSD" | "EURUSD" | "GBPUSD" | "USDJPY" | "BTCUSD" | "ETHUSD" | "US30" | "NAS100";
export type Timeframe = "M1" | "M5" | "M15" | "M30" | "H1" | "H4" | "D1" | "W1";
export type Direction = "BUY" | "SELL" | "NEUTRAL";
export type SignalState = "BUY" | "SELL" | "NEUTRAL" | "PENDING BUY" | "PENDING SELL" | "WAIT" | "INVALID" | "HIGH RISK";
export type TradingMode = "Scalp Fast" | "Balanced" | "Institutional" | "Swing" | "Day" | "Medium" | "Long";

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface FactorScore {
  name: string; // e.g., "Trend", "Structure"
  score: number; // -2 to +2
}

export interface Signal {
  id: string;
  symbol: MarketSymbol;
  timeframe: Timeframe;
  mode: TradingMode;
  state: SignalState;
  direction: Direction;
  confidence: number; // 0-100
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  invalidation: string;
  reasons: string[]; // Keys for i18n
  factorScores: FactorScore[];
  patterns: string[]; // Keys for i18n
  timestamp: number;
}

export interface RiskParams {
  accountSize: number;
  riskPercent: number;
}

export interface PaperTrade {
  id: string;
  signalId: string;
  symbol: MarketSymbol;
  direction: Direction;
  entry: number;
  sl: number;
  tp: number;
  size: number;
  status: "OPEN" | "CLOSED";
  pnl?: number;
  openTime: number;
  closeTime?: number;
}

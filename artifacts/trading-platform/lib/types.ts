export type MarketSymbol =
  | "XAUUSD" | "XAGUSD" | "EURUSD" | "GBPUSD" | "USDJPY" | "USDCHF"
  | "AUDUSD" | "USDCAD" | "BTCUSD" | "ETHUSD" | "SOLUSD"
  | "US30" | "NAS100" | "SPX500" | "USOIL";

export type SymbolCategory = "metals" | "fx" | "crypto" | "indices" | "energy";

export interface SymbolMeta {
  symbol: MarketSymbol;
  display: string;
  category: SymbolCategory;
  decimals: number;
  pipSize: number;
  contractSize: number;
  basePrice: number;
  volatility: number;
  spread: number;
}

export type Timeframe = "M1" | "M3" | "M5" | "M10" | "M15" | "M20" | "M30" | "M45" | "H1" | "H2" | "H4" | "D1" | "W1" | "MN";
export type Direction = "BUY" | "SELL" | "NEUTRAL";

export type SignalState =
  | "BUY" | "SELL" | "NEUTRAL" | "PENDING_BUY" | "PENDING_SELL"
  | "WAIT" | "INVALID" | "HIGH_RISK";

export type TradingMode =
  | "Scalp Fast" | "Balanced" | "Institutional" | "Swing" | "Day" | "Medium" | "Long";

export type ThemeMode = "system" | "light" | "dark" | "medium";
export type Language = "en" | "ar";

export interface Candle {
  time: number; open: number; high: number; low: number; close: number; volume: number;
}

export type FactorName =
  | "trend" | "structure" | "momentum" | "volatility" | "liquidity"
  | "volume" | "support_resistance" | "mtf_confluence" | "pattern";

export interface FactorScore { name: FactorName; score: number; note?: string; }

export type PatternKey =
  | "bos_up" | "bos_down" | "choch_up" | "choch_down"
  | "fvg_bull" | "fvg_bear" | "engulfing_bull" | "engulfing_bear"
  | "pin_bull" | "pin_bear" | "double_top" | "double_bottom"
  | "liquidity_sweep_high" | "liquidity_sweep_low"
  | "ob_bull" | "ob_bear" | "eqh" | "eql";

export type ReasonKey =
  | "trend_aligned" | "trend_against" | "fvg_present" | "bos_confirmed"
  | "choch_warning" | "rsi_oversold" | "rsi_overbought" | "rsi_neutral"
  | "adx_strong" | "adx_weak" | "near_support" | "near_resistance"
  | "liquidity_below" | "liquidity_above" | "mtf_confluence_bull" | "mtf_confluence_bear"
  | "volatility_high" | "volatility_low" | "volume_spike"
  | "rr_acceptable" | "rr_low" | "ob_demand_zone" | "ob_supply_zone"
  | "premium_zone" | "discount_zone" | "kill_zone_active";

export interface SupportResistance {
  price: number; strength: number; touches: number; type: "support" | "resistance";
}

export interface FVGZone {
  top: number; bottom: number; startTime: number; endTime: number; type: "bull" | "bear";
}

export interface StructurePoint {
  time: number; price: number; kind: "bos_up" | "bos_down" | "choch_up" | "choch_down";
}

export interface LiquidityLevel {
  price: number; type: "buy_side" | "sell_side"; strength: number;
}

// SMC Order Block
export interface OrderBlock {
  top: number;
  bottom: number;
  mid: number;
  startTime: number;
  type: "bull" | "bear";         // bull = demand zone, bear = supply zone
  strength: number;              // 1..5 stars
  mitigated: boolean;
  sweepOB: boolean;              // formed after liquidity sweep
  kind: "internal" | "swing";   // internal = small, swing = major
}

// Premium / Discount zones (based on last major swing)
export interface PremiumDiscountZone {
  swingHigh: number;
  swingLow: number;
  eq: number;          // 50% equilibrium
  premiumTop: number;
  discountBottom: number;
  currentZone: "premium" | "discount" | "equilibrium";
  currentPct: number;  // % from equilibrium
}

// Session Kill Zones
export interface KillZone {
  name: string;
  startHour: number; // UTC
  endHour: number;
  high: number;
  low: number;
  active: boolean;
  color: string;
}

export interface IndicatorValues {
  ema: { period: number; values: number[] }[];
  rsi: number[];
  rsiPeriod: number;
  emaRsi: number[];
  atr: number[];
  adx: number[];
  macd: { line: number[]; signal: number[]; hist: number[] };
  bb: { upper: number[]; middle: number[]; lower: number[] };
  vwap: number[];
}

export interface Analysis {
  candles: Candle[];
  indicators: IndicatorValues;
  zones: { support: SupportResistance[]; resistance: SupportResistance[] };
  fvgs: FVGZone[];
  structure: StructurePoint[];
  liquidity: LiquidityLevel[];
  patterns: PatternKey[];
  orderBlocks: OrderBlock[];
  premiumDiscount: PremiumDiscountZone | null;
  killZones: KillZone[];
}

export interface Signal {
  id: string; symbol: MarketSymbol; timeframe: Timeframe; mode: TradingMode;
  state: SignalState; direction: Direction;
  confidence: number; entry: number; sl: number;
  tp1: number; tp2: number; tp3: number; rr: number;
  invalidationPrice: number; invalidationKey: ReasonKey | "structure_break";
  reasons: ReasonKey[]; factorScores: FactorScore[]; patterns: PatternKey[];
  timestamp: number;
}

export interface RiskParams { accountSize: number; riskPercent: number; }

export interface PositionSizing {
  lotSize: number; units: number; stopDistance: number; riskAmount: number; potentialReward: number;
  contractSize: number;
  pipSize: number;
}

export interface PaperTrade {
  id: string; signalId?: string; symbol: MarketSymbol; direction: Direction;
  entry: number; sl: number; tp1: number; tp2: number; tp3: number;
  size: number; status: "OPEN" | "CLOSED"; pnl?: number; pnlPercent?: number;
  closedReason?: "tp1" | "tp2" | "tp3" | "sl" | "manual";
  openTime: number; closeTime?: number; mode: TradingMode;
}

export type AlertType = "price_above" | "price_below" | "signal_buy" | "signal_sell" | "structure_break";

export interface Alert {
  id: string; symbol: MarketSymbol; type: AlertType;
  threshold?: number; note?: string; active: boolean;
  triggered: boolean; triggeredAt?: number; createdAt: number;
}

export interface StrategyTemplate {
  id: string; nameKey: string; descKey: string;
  preferredMode: TradingMode; preferredSymbols: MarketSymbol[]; preferredTimeframes: Timeframe[];
}

export interface Trade {
  id: string; entryTime: number; exitTime: number; direction: Direction;
  entry: number; exit: number; pnl: number; pnlR: number; reason: "tp" | "sl" | "timeout";
}

export interface BacktestResult {
  trades: Trade[];
  equityCurve: { time: number; equity: number }[];
  metrics: {
    totalTrades: number; wins: number; losses: number; winRate: number;
    profitFactor: number; expectancy: number; avgR: number;
    sharpe: number; maxDrawdown: number; totalPnL: number; avgHoldBars: number;
  };
}

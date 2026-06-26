/**
 * ── FEATURE STORE ──
 * Centralized store for normalized feature objects.
 * No analyzer may consume raw OHLC directly.
 */

export interface FeatureBase {
  source: string;
  timeframe: string;
  timestamp: number;
  confidence: number;
  completeness: number;
  metadata: Record<string, unknown>;
}

export interface TrendFeature extends FeatureBase {
  type: "trend";
  direction: "bullish" | "bearish" | "neutral";
  strength: number;
  ema9: number;
  ema21: number;
  ema50: number;
  ema200: number;
  adx: number;
  slope: number;
  duration: number;
}

export interface StructureFeature extends FeatureBase {
  type: "structure";
  lastBOS: { time: number; price: number; direction: "up" | "down" } | null;
  lastCHOCH: { time: number; price: number; direction: "up" | "down" } | null;
  swingHighs: { time: number; price: number }[];
  swingLows: { time: number; price: number }[];
  bosCount: number;
  chochCount: number;
}

export interface LiquidityFeature extends FeatureBase {
  type: "liquidity";
  buySideLiquidity: { price: number; strength: number }[];
  sellSideLiquidity: { price: number; strength: number }[];
  eqHighs: { price: number; time: number }[];
  eqLows: { price: number; time: number }[];
  sweepDetected: boolean;
  sweepDirection: "up" | "down" | null;
}

export interface VolumeFeature extends FeatureBase {
  type: "volume";
  currentVolume: number;
  avgVolume: number;
  relativeVolume: number;
  volumeTrend: "increasing" | "decreasing" | "neutral";
  volumeProfile: { price: number; volume: number }[];
  delta: number;
}

export interface MomentumFeature extends FeatureBase {
  type: "momentum";
  rsi: number;
  rsiTrend: "rising" | "falling" | "neutral";
  macdLine: number;
  macdSignal: number;
  macdHist: number;
  macdCross: "bullish" | "bearish" | "none";
  momentumScore: number;
}

export interface VolatilityFeature extends FeatureBase {
  type: "volatility";
  atr: number;
  atrPercent: number;
  bbWidth: number;
  bbPosition: number;
  volatilityState: "low" | "normal" | "high" | "extreme";
  compression: boolean;
  expansion: boolean;
}

export interface SupplyDemandFeature extends FeatureBase {
  type: "supply_demand";
  orderBlocks: {
    top: number; bottom: number; mid: number;
    type: "bull" | "bear";
    strength: number; mitigated: boolean;
    sweepOB: boolean; kind: "internal" | "swing";
  }[];
  premiumDiscount: {
    swingHigh: number; swingLow: number; eq: number;
    premiumTop: number; discountBottom: number;
    currentZone: "premium" | "discount" | "equilibrium";
    currentPct: number;
  } | null;
}

export interface OrderFlowFeature extends FeatureBase {
  type: "order_flow";
  bidVolume: number;
  askVolume: number;
  delta: number;
  deltaPercent: number;
  imbalance: boolean;
  footprint: { price: number; bid: number; ask: number }[];
}

export interface PatternFeature extends FeatureBase {
  type: "pattern";
  detected: string[];
  fvg: { top: number; bottom: number; type: "bull" | "bear" }[];
  engulfing: "bull" | "bear" | null;
  pinBar: "bull" | "bear" | null;
  doubleTop: boolean;
  doubleBottom: boolean;
  harmonicPattern: string | null;
  patternConfidence: number;
}

export interface WyckoffFeature extends FeatureBase {
  type: "wyckoff";
  phase: "accumulation" | "markup" | "distribution" | "markdown" | "unknown";
  ps: boolean;
  sc: boolean;
  spring: boolean;
  upthrust: boolean;
  lastSpring: { price: number; time: number } | null;
  lastUpthrust: { price: number; time: number } | null;
}

export interface ElliottFeature extends FeatureBase {
  type: "elliott";
  waveCount: number;
  currentWave: string | null;
  waveConfidence: number;
  fibTargets: { level: number; price: number }[];
}

export interface FibonacciFeature extends FeatureBase {
  type: "fibonacci";
  swingHigh: number;
  swingLow: number;
  levels: { level: number; price: number; tested: boolean }[];
  nearestSupport: number | null;
  nearestResistance: number | null;
}

export interface SessionFeature extends FeatureBase {
  type: "session";
  currentSession: string;
  killZoneActive: boolean;
  killZoneName: string | null;
  sessionHigh: number;
  sessionLow: number;
  openingRange: { high: number; low: number } | null;
  asianRange: { high: number; low: number } | null;
  londonRange: { high: number; low: number } | null;
  nyRange: { high: number; low: number } | null;
}

export interface SentimentFeature extends FeatureBase {
  type: "sentiment";
  overall: "bullish" | "bearish" | "neutral";
  score: number;
  fearGreed: number;
  newsSentiment: number;
  socialSentiment: number;
  institutionalFlow: number;
  contrarianSignal: boolean;
}

export interface MarketProfileFeature extends FeatureBase {
  type: "market_profile";
  poc: number;
  valueAreaHigh: number;
  valueAreaLow: number;
  profileShape: "d" | "b" | "p" | "neutral";
  tpoCount: number;
  initialBalance: { high: number; low: number };
}

export interface MicrostructureFeature extends FeatureBase {
  type: "microstructure";
  microCHOCH: boolean;
  microCHOCHDirection: "up" | "down" | null;
  lastMicroCHOCH: { price: number; time: number } | null;
  orderImbalance: boolean;
  stopRun: boolean;
  spoofing: boolean;
  icebergs: boolean;
}

export type Feature =
  | TrendFeature | StructureFeature | LiquidityFeature | VolumeFeature
  | MomentumFeature | VolatilityFeature | SupplyDemandFeature | OrderFlowFeature
  | PatternFeature | WyckoffFeature | ElliottFeature | FibonacciFeature
  | SessionFeature | SentimentFeature | MarketProfileFeature | MicrostructureFeature;

export type FeatureType = Feature["type"];

export class FeatureStore {
  private store = new Map<string, Map<string, Feature>>(); // symbol -> tf -> feature

  set(symbol: string, tf: string, feature: Feature): void {
    if (!this.store.has(symbol)) this.store.set(symbol, new Map());
    const key = `${feature.type}:${tf}`;
    this.store.get(symbol)!.set(key, feature);
  }

  get(symbol: string, tf: string, type: FeatureType): Feature | undefined {
    return this.store.get(symbol)?.get(`${type}:${tf}`);
  }

  getAll(symbol: string, tf: string): Feature[] {
    const m = this.store.get(symbol);
    if (!m) return [];
    const out: Feature[] = [];
    for (const [key, f] of m) {
      if (key.endsWith(`:${tf}`)) out.push(f);
    }
    return out;
  }

  has(symbol: string, tf: string, type: FeatureType): boolean {
    return this.store.get(symbol)?.has(`${type}:${tf}`) ?? false;
  }

  clear(symbol?: string): void {
    if (symbol) this.store.delete(symbol);
    else this.store.clear();
  }

  keys(): string[] {
    return Array.from(this.store.keys());
  }
}

export const globalFeatureStore = new FeatureStore();

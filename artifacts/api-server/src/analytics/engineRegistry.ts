/**
 * ── ENGINE REGISTRY ──
 * Central registry for all analytical engines with metadata,
 * capability matrix, and lifecycle management.
 */

export interface EngineMetadata {
  name: string;
  version: string;
  description: string;
  inputs: string[];
  outputs: string[];
  dependencies: string[];
  supportedSymbols: string[];
  supportedMarkets: string[];
  supportedTimeframes: string[];
  requiredFeatures: string[];
  confidenceWeight: number;
  latency: number;
  priority: number;
  executionCost: number;
  enabled: boolean;
  experimental: boolean;
}

export type EngineLifecycle =
  | "registered" | "initialized" | "ready" | "running" | "completed" | "validated" | "archived";

export interface EngineInstance {
  metadata: EngineMetadata;
  lifecycle: EngineLifecycle;
  errors: string[];
  metrics: {
    executionTime: number;
    memoryUsage: number;
    lastRun: number;
    runs: number;
  };
  result: unknown | null;
}

// ── Scalp Engines ───────────────────────────────────────────────────────────

export const SCALP_ENGINES: EngineMetadata[] = [
  {
    name: "LiquiditySweepScalper",
    version: "1.0.0",
    description: "Detects liquidity sweep followed by reclaim/reversal for quick scalps",
    inputs: ["candles", "liquidity", "structure"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["LiquidityAnalyzer", "StructureAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD", "NAS100"],
    supportedMarkets: ["forex", "metals", "crypto", "indices"],
    supportedTimeframes: ["M1", "M3", "M5", "M15", "M30"],
    requiredFeatures: ["liquidity", "structure", "volume"],
    confidenceWeight: 0.22,
    latency: 50,
    priority: 1,
    executionCost: 1,
    enabled: true,
    experimental: false,
  },
  {
    name: "MomentumBreakoutScalper",
    version: "1.0.0",
    description: "Breakout after compression with relative volume confirmation",
    inputs: ["candles", "volume", "volatility", "momentum"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["VolatilityAnalyzer", "VolumeProfileAnalyzer", "MomentumAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "ETHUSD", "NAS100"],
    supportedMarkets: ["forex", "metals", "crypto", "indices"],
    supportedTimeframes: ["M5", "M15", "M30"],
    requiredFeatures: ["volatility", "volume", "momentum"],
    confidenceWeight: 0.20,
    latency: 60,
    priority: 2,
    executionCost: 1,
    enabled: true,
    experimental: false,
  },
  {
    name: "MeanReversionScalper",
    version: "1.0.0",
    description: "Mean reversion after overextension with RSI extreme",
    inputs: ["candles", "rsi", "atr", "bollinger"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["VolatilityAnalyzer", "TrendAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD"],
    supportedMarkets: ["forex", "metals", "crypto"],
    supportedTimeframes: ["M1", "M5", "M15"],
    requiredFeatures: ["rsi", "atr", "bollinger"],
    confidenceWeight: 0.18,
    latency: 40,
    priority: 3,
    executionCost: 1,
    enabled: true,
    experimental: false,
  },
  {
    name: "SessionOpenScalper",
    version: "1.0.0",
    description: "Opening Range Breakout (ORB) for session open momentum",
    inputs: ["candles", "session", "volume", "atr"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["SessionAnalyzer", "VolatilityAnalyzer", "VolumeProfileAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "NAS100", "US30"],
    supportedMarkets: ["forex", "metals", "indices"],
    supportedTimeframes: ["M1", "M5", "M15"],
    requiredFeatures: ["session", "volume", "atr"],
    confidenceWeight: 0.20,
    latency: 45,
    priority: 2,
    executionCost: 1,
    enabled: true,
    experimental: false,
  },
  {
    name: "MicroStructureReversalScalper",
    version: "1.0.0",
    description: "Micro CHoCH (Change of Character) on LTF for reversal scalps",
    inputs: ["candles", "structure", "fvg", "order_blocks"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["StructureAnalyzer", "LiquidityAnalyzer", "SupplyDemandAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD"],
    supportedMarkets: ["forex", "metals", "crypto"],
    supportedTimeframes: ["M1", "M3", "M5"],
    requiredFeatures: ["structure", "fvg", "order_blocks"],
    confidenceWeight: 0.20,
    latency: 55,
    priority: 1,
    executionCost: 1,
    enabled: true,
    experimental: false,
  },
];

// ── Swing Engines ─────────────────────────────────────────────────────────

export const SWING_ENGINES: EngineMetadata[] = [
  {
    name: "TrendContinuationSwing",
    version: "1.0.0",
    description: "Pullback to trend-aligned zone with continuation setup",
    inputs: ["candles", "trend", "zones", "order_blocks", "structure"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["TrendAnalyzer", "SupplyDemandAnalyzer", "StructureAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "NAS100", "US30", "SPX500"],
    supportedMarkets: ["forex", "metals", "crypto", "indices"],
    supportedTimeframes: ["H1", "H4", "D1"],
    requiredFeatures: ["trend", "zones", "order_blocks", "structure"],
    confidenceWeight: 0.22,
    latency: 80,
    priority: 1,
    executionCost: 2,
    enabled: true,
    experimental: false,
  },
  {
    name: "PullbackToZoneSwing",
    version: "1.0.0",
    description: "Deep pullback to premium/discount or OB zone with reversal",
    inputs: ["candles", "premium_discount", "order_blocks", "fibonacci", "structure"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["SupplyDemandAnalyzer", "FibonacciAnalyzer", "StructureAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD"],
    supportedMarkets: ["forex", "metals", "crypto"],
    supportedTimeframes: ["H1", "H4", "D1"],
    requiredFeatures: ["premium_discount", "order_blocks", "fibonacci", "structure"],
    confidenceWeight: 0.20,
    latency: 90,
    priority: 2,
    executionCost: 2,
    enabled: true,
    experimental: false,
  },
  {
    name: "RangeBreakoutSwing",
    version: "1.0.0",
    description: "Breakout from extended range/balance area with volume",
    inputs: ["candles", "bollinger", "volume", "atr", "structure"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["VolatilityAnalyzer", "VolumeProfileAnalyzer", "StructureAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "NAS100", "US30"],
    supportedMarkets: ["forex", "metals", "crypto", "indices"],
    supportedTimeframes: ["H4", "D1", "W1"],
    requiredFeatures: ["bollinger", "volume", "atr", "structure"],
    confidenceWeight: 0.18,
    latency: 85,
    priority: 3,
    executionCost: 2,
    enabled: true,
    experimental: false,
  },
  {
    name: "LiquidityRaidReversalSwing",
    version: "1.0.0",
    description: "Major liquidity raid above/below swing high/low with reversal",
    inputs: ["candles", "liquidity", "structure", "order_blocks", "volume"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["LiquidityAnalyzer", "StructureAnalyzer", "SupplyDemandAnalyzer", "VolumeProfileAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD"],
    supportedMarkets: ["forex", "metals", "crypto"],
    supportedTimeframes: ["H4", "D1", "W1"],
    requiredFeatures: ["liquidity", "structure", "order_blocks", "volume"],
    confidenceWeight: 0.20,
    latency: 95,
    priority: 1,
    executionCost: 2,
    enabled: true,
    experimental: false,
  },
  {
    name: "EventMacroSwing",
    version: "1.0.0",
    description: "Macro event-driven swing based on calendar and sentiment",
    inputs: ["candles", "sentiment", "calendar", "correlation", "trend"],
    outputs: ["signal", "confidence", "entry", "sl", "tp"],
    dependencies: ["SentimentAnalyzer", "ContextAnalyzer", "TrendAnalyzer"],
    supportedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD", "NAS100", "US30"],
    supportedMarkets: ["forex", "metals", "crypto", "indices"],
    supportedTimeframes: ["H4", "D1", "W1"],
    requiredFeatures: ["sentiment", "calendar", "correlation", "trend"],
    confidenceWeight: 0.20,
    latency: 100,
    priority: 4,
    executionCost: 3,
    enabled: true,
    experimental: true,
  },
];

export const ALL_ENGINES = [...SCALP_ENGINES, ...SWING_ENGINES];

export function getEngine(name: string): EngineMetadata | undefined {
  return ALL_ENGINES.find((e) => e.name === name);
}

export function getEnginesByMode(mode: "scalp" | "swing"): EngineMetadata[] {
  return mode === "scalp" ? SCALP_ENGINES : SWING_ENGINES;
}

export function getEnabledEngines(): EngineMetadata[] {
  return ALL_ENGINES.filter((e) => e.enabled);
}

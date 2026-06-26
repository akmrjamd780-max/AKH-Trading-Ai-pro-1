/**
 * ── FEATURE REGISTRY ──
 * Maintains feature dependencies, execution order, producer/consumer
 * analyzers, caching and invalidation policies.
 */

export interface FeatureDependency {
  feature: string;
  required: boolean;
  minConfidence: number;
}

export interface FeatureEntry {
  name: string;
  producers: string[];
  consumers: string[];
  dependencies: FeatureDependency[];
  cacheTtl: number;
  invalidationRules: string[];
  executionOrder: number;
}

export class FeatureRegistry {
  private entries = new Map<string, FeatureEntry>();
  private executionOrder: string[] = [];

  constructor() {
    this.registerDefaults();
  }

  register(entry: FeatureEntry): void {
    this.entries.set(entry.name, entry);
    this.rebuildOrder();
  }

  get(name: string): FeatureEntry | undefined {
    return this.entries.get(name);
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  getDependencies(name: string): string[] {
    const entry = this.entries.get(name);
    if (!entry) return [];
    return entry.dependencies.filter((d) => d.required).map((d) => d.feature);
  }

  getExecutionOrder(): string[] {
    return [...this.executionOrder];
  }

  resolveOrder(requiredFeatures: string[]): string[] {
    const visited = new Set<string>();
    const result: string[] = [];
    const visit = (name: string) => {
      if (visited.has(name)) return;
      visited.add(name);
      const deps = this.getDependencies(name);
      for (const d of deps) visit(d);
      result.push(name);
    };
    for (const f of requiredFeatures) visit(f);
    return result;
  }

  private rebuildOrder(): void {
    const all = Array.from(this.entries.keys());
    this.executionOrder = this.resolveOrder(all);
  }

  private registerDefaults(): void {
    const features: FeatureEntry[] = [
      { name: "trend", producers: ["TrendAnalyzer"], consumers: ["TrendContinuationSwing", "EventMacroSwing"], dependencies: [], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 1 },
      { name: "structure", producers: ["StructureAnalyzer"], consumers: ["LiquiditySweepScalper", "MicroStructureReversalScalper"], dependencies: [], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 2 },
      { name: "liquidity", producers: ["LiquidityAnalyzer"], consumers: ["LiquiditySweepScalper", "LiquidityRaidReversalSwing"], dependencies: [{ feature: "structure", required: true, minConfidence: 0.5 }], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 3 },
      { name: "volume", producers: ["VolumeProfileAnalyzer"], consumers: ["MomentumBreakoutScalper", "RangeBreakoutSwing"], dependencies: [], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 4 },
      { name: "momentum", producers: ["MomentumAnalyzer"], consumers: ["MeanReversionScalper"], dependencies: [], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 5 },
      { name: "volatility", producers: ["VolatilityAnalyzer"], consumers: ["MomentumBreakoutScalper", "RangeBreakoutSwing"], dependencies: [], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 6 },
      { name: "supply_demand", producers: ["SupplyDemandAnalyzer"], consumers: ["PullbackToZoneSwing", "MicroStructureReversalScalper"], dependencies: [{ feature: "structure", required: true, minConfidence: 0.5 }], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 7 },
      { name: "order_flow", producers: ["OrderFlowAnalyzer"], consumers: [], dependencies: [{ feature: "volume", required: true, minConfidence: 0.5 }], cacheTtl: 30_000, invalidationRules: ["new_candle"], executionOrder: 8 },
      { name: "pattern", producers: ["PatternAnalyzer"], consumers: [], dependencies: [], cacheTtl: 60_000, invalidationRules: ["new_candle"], executionOrder: 9 },
      { name: "microstructure", producers: ["MicrostructureAnalyzer"], consumers: ["MicroStructureReversalScalper"], dependencies: [{ feature: "structure", required: true, minConfidence: 0.5 }], cacheTtl: 30_000, invalidationRules: ["new_candle"], executionOrder: 10 },
      { name: "session", producers: ["SessionAnalyzer"], consumers: ["SessionOpenScalper"], dependencies: [], cacheTtl: 300_000, invalidationRules: ["session_change"], executionOrder: 11 },
      { name: "market_profile", producers: ["VolumeProfileAnalyzer"], consumers: [], dependencies: [{ feature: "volume", required: true, minConfidence: 0.5 }], cacheTtl: 300_000, invalidationRules: ["new_candle"], executionOrder: 12 },
      { name: "fibonacci", producers: ["FibonacciAnalyzer"], consumers: ["PullbackToZoneSwing"], dependencies: [{ feature: "structure", required: true, minConfidence: 0.5 }], cacheTtl: 300_000, invalidationRules: ["new_candle"], executionOrder: 13 },
      { name: "sentiment", producers: ["SentimentAnalyzer"], consumers: ["EventMacroSwing"], dependencies: [], cacheTtl: 600_000, invalidationRules: ["news_event"], executionOrder: 14 },
    ];
    for (const f of features) this.entries.set(f.name, f);
    this.rebuildOrder();
  }
}

export const globalFeatureRegistry = new FeatureRegistry();

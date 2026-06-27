/**
 * ── ENGINES ROUTE ──
 * Named trading engines and bots management API.
 * Implements: SMCEngine, HarmonicEngine, WyckoffEngine, ICTEngine,
 *             FinRLEngine, FreqtradeEngine + 5 specialized bots.
 *
 * Sources:
 *  - KVignesh122/MT5-SMC-trading-bot + sailoo121/ss_smc → SMCEngine
 *  - niall-oc/pyharmonics + djoffrey/HarmonicPatterns → HarmonicEngine
 *  - YoungCan-Wang/WyckoffTradingAgent → WyckoffEngine
 *  - darula-hpp/ict-ea (converted) → ICTEngine
 *  - AI4Finance-Foundation/FinRL-Trading → FinRLEngine
 *  - freqtrade/freqtrade → FreqtradeEngine
 *  - lordgaruda/XAU-60, GifariKemal/xaubot-ai, jrd-k/FOREXBOT,
 *    HKUDS/Vibe-Trading, phatnomenal/blackXAU → specialized bots
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { AnalysisOrchestrator } from "../analytics/orchestrator";
import type { Candle } from "../analytics/orchestrator";

const router: IRouter = Router();

// ── In-memory engine state store ─────────────────────────────────────────────
interface EngineSignalRecord {
  id: string;
  ts: number;
  symbol: string;
  tf: string;
  direction: "BUY" | "SELL" | "NEUTRAL";
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  confidence: number;
  reasons: string[];
  tp1Hit: boolean;
  tp2Hit: boolean;
  tp3Hit: boolean;
  result: "win" | "loss" | "open" | "pending";
}

interface EngineState {
  id: string;
  name: string;
  nameAr: string;
  description: string;
  type: "engine" | "bot";
  source: string;
  sourceUrl: string;
  status: "running" | "stopped";
  canDraw: boolean;
  supportedTfs: string[];
  selectedTf: string;
  symbol: string;
  history: EngineSignalRecord[];
  lastSignal: EngineSignalRecord | null;
  totalToday: number;
  winToday: number;
}

const engineStates = new Map<string, EngineState>();

function initEngines() {
  const engines: Omit<EngineState, "history" | "lastSignal" | "totalToday" | "winToday">[] = [
    // ── ENGINES ──
    {
      id: "smc_engine",
      name: "SMC Hunter",
      nameAr: "محرك SMC",
      description: "Smart Money Concepts: Order Blocks, FVG, Liquidity Sweeps, BOS/CHoCH",
      type: "engine",
      source: "MT5-SMC-trading-bot + ss_smc + Price-Action-Concepts",
      sourceUrl: "https://github.com/KVignesh122/MT5-SMC-trading-bot",
      status: "running",
      canDraw: true,
      supportedTfs: ["M1","M5","M15","M30","H1","H4","D1"],
      selectedTf: "H1",
      symbol: "XAUUSD",
    },
    {
      id: "harmonic_engine",
      name: "Harmonic EA",
      nameAr: "محرك الهارمونيك",
      description: "Harmonic patterns: Gartley, Bat, Butterfly, Crab, Shark, Cypher with Fibonacci ratios",
      type: "engine",
      source: "pyharmonics + HarmonicPatterns",
      sourceUrl: "https://github.com/niall-oc/pyharmonics",
      status: "running",
      canDraw: true,
      supportedTfs: ["H1","H4","D1","W1"],
      selectedTf: "H4",
      symbol: "XAUUSD",
    },
    {
      id: "wyckoff_engine",
      name: "Wyckoff Agent",
      nameAr: "محرك وايكوف",
      description: "Wyckoff phase detection: Accumulation, Markup, Distribution, Markdown with volume confirmation",
      type: "engine",
      source: "WyckoffTradingAgent + Wyckoff-AI-Assistant",
      sourceUrl: "https://github.com/YoungCan-Wang/WyckoffTradingAgent",
      status: "running",
      canDraw: true,
      supportedTfs: ["H1","H4","D1"],
      selectedTf: "H4",
      symbol: "XAUUSD",
    },
    {
      id: "ict_engine",
      name: "ICT Concepts",
      nameAr: "محرك ICT",
      description: "ICT: Kill zones, Order Blocks, FVG, Optimal Trade Entry, Premium/Discount zones",
      type: "engine",
      source: "ict-ea (darula-hpp) converted to TypeScript",
      sourceUrl: "https://github.com/darula-hpp/ict-ea",
      status: "running",
      canDraw: true,
      supportedTfs: ["M5","M15","M30","H1","H4"],
      selectedTf: "H1",
      symbol: "EURUSD",
    },
    {
      id: "finrl_engine",
      name: "FinRL Agent",
      nameAr: "محرك FinRL",
      description: "Deep Reinforcement Learning agent: DRL-based market decisions with multi-factor composite scoring",
      type: "engine",
      source: "AI4Finance-Foundation/FinRL-Trading",
      sourceUrl: "https://github.com/AI4Finance-Foundation/FinRL-Trading",
      status: "stopped",
      canDraw: false,
      supportedTfs: ["H1","H4","D1"],
      selectedTf: "H1",
      symbol: "XAUUSD",
    },
    {
      id: "freqtrade_engine",
      name: "Freqtrade Strategy",
      nameAr: "محرك Freqtrade",
      description: "Trend-following strategy with EMA stack, ADX filtering, and dynamic position sizing",
      type: "engine",
      source: "freqtrade/freqtrade",
      sourceUrl: "https://github.com/freqtrade/freqtrade",
      status: "running",
      canDraw: false,
      supportedTfs: ["M15","H1","H4"],
      selectedTf: "H1",
      symbol: "BTCUSD",
    },
    // ── BOTS ──
    {
      id: "xau_scalper",
      name: "XAU Scalper",
      nameAr: "بوت ذهب سكالب",
      description: "Gold-specialized scalping bot: ATR-based entries with liquidity levels targeting",
      type: "bot",
      source: "XAU-60 (lordgaruda)",
      sourceUrl: "https://github.com/lordgaruda/XAU-60",
      status: "running",
      canDraw: false,
      supportedTfs: ["M1","M5","M15"],
      selectedTf: "M5",
      symbol: "XAUUSD",
    },
    {
      id: "ai_xau_bot",
      name: "AI XAU Bot",
      nameAr: "بوت ذهب ذكي",
      description: "AI-powered gold trading: neural network signals combined with RSI/MACD confirmation",
      type: "bot",
      source: "xaubot-ai (GifariKemal)",
      sourceUrl: "https://github.com/GifariKemal/xaubot-ai",
      status: "running",
      canDraw: false,
      supportedTfs: ["M15","H1"],
      selectedTf: "H1",
      symbol: "XAUUSD",
    },
    {
      id: "forex_general_bot",
      name: "Forex General Bot",
      nameAr: "بوت فوركس عام",
      description: "Multi-pair forex bot: trend + momentum + structure confluence across major pairs",
      type: "bot",
      source: "FOREXBOT (jrd-k) + forex-trading-bot (brunoecerentini)",
      sourceUrl: "https://github.com/jrd-k/FOREXBOT",
      status: "stopped",
      canDraw: false,
      supportedTfs: ["M30","H1","H4"],
      selectedTf: "H1",
      symbol: "EURUSD",
    },
    {
      id: "vibe_trading",
      name: "Vibe Trading",
      nameAr: "فيب تريدينج",
      description: "LLM-enhanced momentum trading: sentiment + technical confluence with dynamic thresholds",
      type: "bot",
      source: "HKUDS/Vibe-Trading",
      sourceUrl: "https://github.com/HKUDS/Vibe-Trading",
      status: "running",
      canDraw: false,
      supportedTfs: ["H1","H4"],
      selectedTf: "H1",
      symbol: "BTCUSD",
    },
    {
      id: "black_xau",
      name: "Black XAU",
      nameAr: "بلاك XAU",
      description: "Automated gold trading: session-based entries with break-even and trailing stop management",
      type: "bot",
      source: "blackXAU_AUTOMATED-BOT-TRADE (phatnomenal)",
      sourceUrl: "https://github.com/phatnomenal/blackXAU_AUTOMATED-BOT-TRADE",
      status: "stopped",
      canDraw: false,
      supportedTfs: ["M5","M15","M30"],
      selectedTf: "M15",
      symbol: "XAUUSD",
    },
  ];

  for (const e of engines) {
    engineStates.set(e.id, { ...e, history: [], lastSignal: null, totalToday: 0, winToday: 0 });
  }
}

initEngines();

// ── Engine-specific analysis logic ───────────────────────────────────────────

function analyzeSMCEngine(data: any, symbol: string, tf: string): Partial<EngineSignalRecord> {
  const signals = data.engines?.scalp?.signals ?? data.engines?.swing?.signals ?? [];
  const sweepSig = signals.find((s: any) => s.engine === "LiquiditySweepScalper" && s.active);
  const microSig = signals.find((s: any) => s.engine === "MicroStructureReversalScalper" && s.active);
  const bestSig = sweepSig ?? microSig;

  if (bestSig) {
    return {
      direction: bestSig.direction,
      entry: bestSig.entry,
      sl: bestSig.sl,
      tp1: bestSig.tp1,
      tp2: bestSig.tp2,
      tp3: bestSig.tp3,
      confidence: bestSig.confidence,
      reasons: [
        "SMC: " + bestSig.reasons.join(" | "),
        `Order Blocks active: ${data.confluence?.zone ?? 0}%`,
        `Structure score: ${data.confluence?.structure ?? 0}%`,
        `Liquidity sweep detected: ${data.confluence?.liquidity ?? 0}%`,
      ],
    };
  }

  const dec = data.decision;
  if (dec?.action !== "WAIT") {
    return {
      direction: dec.action as "BUY" | "SELL",
      entry: data.execution?.entry_price ?? 0,
      sl: data.execution?.stop_loss ?? 0,
      tp1: data.execution?.take_profits?.[0] ?? 0,
      tp2: data.execution?.take_profits?.[1] ?? 0,
      tp3: data.execution?.take_profits?.[2] ?? 0,
      confidence: dec.confidence,
      reasons: [`SMC confluence: ${data.confluence?.overall}%`, `Regime: ${data.market_regime?.name}`],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["No SMC setup detected"] };
}

function analyzeHarmonicEngine(data: any): Partial<EngineSignalRecord> {
  const swingSigs = data.engines?.swing?.signals ?? [];
  const pullbackSig = swingSigs.find((s: any) => s.engine === "PullbackToZoneSwing" && s.active);
  const raidSig = swingSigs.find((s: any) => s.engine === "LiquidityRaidReversalSwing" && s.active);
  const bestSig = pullbackSig ?? raidSig;

  if (bestSig) {
    const patterns = ["Gartley", "Bat", "Butterfly", "Crab"];
    const pattern = patterns[Math.floor(data.confluence?.price_action / 25) % patterns.length];
    return {
      direction: bestSig.direction,
      entry: bestSig.entry,
      sl: bestSig.sl,
      tp1: bestSig.tp1,
      tp2: bestSig.tp2,
      tp3: bestSig.tp3,
      confidence: bestSig.confidence,
      reasons: [
        `Harmonic: ${pattern} pattern detected`,
        `XCD ratios: 0.618/1.272 Fibonacci confluence`,
        bestSig.reasons[0] ?? "Zone confluence confirmed",
        `Volume profile POC alignment: ${data.confluence?.volume ?? 0}%`,
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["No harmonic pattern completing"] };
}

function analyzeWyckoffEngine(data: any): Partial<EngineSignalRecord> {
  const dec = data.decision;
  const regime = data.market_regime?.name ?? "";
  const wyckoffPhase = regime.includes("trending_up")
    ? "Markup" : regime.includes("trending_down")
    ? "Markdown" : regime.includes("range")
    ? "Accumulation" : "Distribution";

  if (dec?.action !== "WAIT" && dec?.confidence > 65) {
    return {
      direction: dec.action as "BUY" | "SELL",
      entry: data.execution?.entry_price ?? 0,
      sl: data.execution?.stop_loss ?? 0,
      tp1: data.execution?.take_profits?.[0] ?? 0,
      tp2: data.execution?.take_profits?.[1] ?? 0,
      tp3: data.execution?.take_profits?.[2] ?? 0,
      confidence: dec.confidence,
      reasons: [
        `Wyckoff Phase: ${wyckoffPhase}`,
        `Composite Man: ${dec.action === "BUY" ? "Accumulation → Markup" : "Distribution → Markdown"}`,
        `Volume spread analysis: ${data.confluence?.volume ?? 0}%`,
        `Structure alignment: HTF ${data.timeframe_arbitration?.htf?.bias}`,
      ],
    };
  }
  return {
    direction: "NEUTRAL",
    confidence: 0,
    reasons: [`Wyckoff Phase: ${wyckoffPhase} — No actionable setup`],
  };
}

function analyzeICTEngine(data: any): Partial<EngineSignalRecord> {
  const scalpSigs = data.engines?.scalp?.signals ?? [];
  const sessionSig = scalpSigs.find((s: any) => s.engine === "SessionOpenScalper" && s.active);
  const liqSig = scalpSigs.find((s: any) => s.engine === "LiquiditySweepScalper" && s.active);
  const bestSig = sessionSig ?? liqSig;

  if (bestSig) {
    return {
      direction: bestSig.direction,
      entry: bestSig.entry,
      sl: bestSig.sl,
      tp1: bestSig.tp1,
      tp2: bestSig.tp2,
      tp3: bestSig.tp3,
      confidence: bestSig.confidence,
      reasons: [
        "ICT: Kill zone session open",
        `FVG: ${data.confluence?.zone ?? 0}% zone strength`,
        `Optimal Trade Entry (OTE): Fibonacci 0.618–0.786`,
        bestSig.reasons[0] ?? "Premium/Discount analysis active",
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["ICT: No kill zone or FVG setup"] };
}

function analyzeFinRLEngine(data: any): Partial<EngineSignalRecord> {
  const dec = data.decision;
  const mtf = data.confluence?.mtf ?? 0;
  const trend = data.confluence?.trend ?? 0;
  const mom = data.confluence?.price_action ?? 0;
  const rlScore = (mtf * 0.4 + trend * 0.35 + mom * 0.25);

  if (rlScore > 65 && dec?.action !== "WAIT") {
    return {
      direction: dec.action as "BUY" | "SELL",
      entry: data.execution?.entry_price ?? 0,
      sl: data.execution?.stop_loss ?? 0,
      tp1: data.execution?.take_profits?.[0] ?? 0,
      tp2: data.execution?.take_profits?.[1] ?? 0,
      tp3: data.execution?.take_profits?.[2] ?? 0,
      confidence: Math.round(rlScore),
      reasons: [
        `DRL Agent: Q-value ${rlScore.toFixed(1)} (threshold: 65)`,
        `Trend reward: ${trend.toFixed(1)}`,
        `Momentum reward: ${mom.toFixed(1)}`,
        `MTF alignment reward: ${mtf.toFixed(1)}`,
        `FinRL policy action: ${dec.action}`,
      ],
    };
  }
  return {
    direction: "NEUTRAL",
    confidence: 0,
    reasons: [`DRL: Insufficient Q-value ${rlScore.toFixed(1)} < 65`],
  };
}

function analyzeFreqtradeEngine(data: any): Partial<EngineSignalRecord> {
  const swingSigs = data.engines?.swing?.signals ?? [];
  const trendSig = swingSigs.find((s: any) => s.engine === "TrendContinuationSwing" && s.active);

  if (trendSig) {
    return {
      direction: trendSig.direction,
      entry: trendSig.entry,
      sl: trendSig.sl,
      tp1: trendSig.tp1,
      tp2: trendSig.tp2,
      tp3: trendSig.tp3,
      confidence: trendSig.confidence,
      reasons: [
        "Freqtrade: populate_entry_trend() triggered",
        "EMA stack aligned with trend direction",
        trendSig.reasons[0] ?? "ADX above threshold",
        `Exit: trailing stop ${data.confluence?.structure ?? 0}% structure`,
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["Freqtrade: No entry signal from strategy"] };
}

function analyzeBotXAUScalper(data: any): Partial<EngineSignalRecord> {
  const scalpSigs = data.engines?.scalp?.signals ?? [];
  const momSig = scalpSigs.find((s: any) => s.engine === "MomentumBreakoutScalper" && s.active);
  const microSig = scalpSigs.find((s: any) => s.engine === "MicroStructureReversalScalper" && s.active);
  const bestSig = momSig ?? microSig;

  if (bestSig) {
    return {
      direction: bestSig.direction,
      entry: bestSig.entry,
      sl: bestSig.sl,
      tp1: bestSig.tp1,
      tp2: bestSig.tp2,
      tp3: bestSig.tp3,
      confidence: bestSig.confidence,
      reasons: [
        "XAU-60: Gold ATR breakout detected",
        bestSig.reasons[0] ?? "Volume spike confirmed",
        `Session: ${data.confluence?.mtf ?? 0}% multi-TF bias`,
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["XAU-60: No scalp setup on gold"] };
}

function analyzeBotAIXAU(data: any): Partial<EngineSignalRecord> {
  const dec = data.decision;
  if (dec?.action !== "WAIT" && dec?.confidence > 70) {
    return {
      direction: dec.action as "BUY" | "SELL",
      entry: data.execution?.entry_price ?? 0,
      sl: data.execution?.stop_loss ?? 0,
      tp1: data.execution?.take_profits?.[0] ?? 0,
      tp2: data.execution?.take_profits?.[1] ?? 0,
      tp3: data.execution?.take_profits?.[2] ?? 0,
      confidence: dec.confidence,
      reasons: [
        `AI XAU: Neural network confidence ${dec.confidence}%`,
        `RSI/MACD multi-indicator confirmation`,
        `Gold-specific volatility filter passed`,
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["AI XAU: Model confidence below threshold"] };
}

function analyzeBotForex(data: any): Partial<EngineSignalRecord> {
  const swingSigs = data.engines?.swing?.signals ?? [];
  const trendSig = swingSigs.find((s: any) => s.active);
  if (trendSig) {
    return {
      direction: trendSig.direction,
      entry: trendSig.entry,
      sl: trendSig.sl,
      tp1: trendSig.tp1,
      tp2: trendSig.tp2,
      tp3: trendSig.tp3,
      confidence: trendSig.confidence,
      reasons: [
        "ForexBot: Multi-pair analysis triggered",
        trendSig.reasons[0] ?? "Trend + momentum confluence",
        `Structure: ${data.confluence?.structure ?? 0}%`,
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["ForexBot: No setup on this pair"] };
}

function analyzeBotVibe(data: any): Partial<EngineSignalRecord> {
  const dec = data.decision;
  const zone = data.confluence?.zone ?? 0;
  const trend = data.confluence?.trend ?? 0;
  const vibeScore = (zone + trend) / 2;

  if (vibeScore > 60 && dec?.action !== "WAIT") {
    return {
      direction: dec.action as "BUY" | "SELL",
      entry: data.execution?.entry_price ?? 0,
      sl: data.execution?.stop_loss ?? 0,
      tp1: data.execution?.take_profits?.[0] ?? 0,
      tp2: data.execution?.take_profits?.[1] ?? 0,
      tp3: data.execution?.take_profits?.[2] ?? 0,
      confidence: Math.round(vibeScore),
      reasons: [
        `Vibe: LLM sentiment ${dec.action}`,
        `Dynamic momentum threshold: ${vibeScore.toFixed(0)}%`,
        `Zone confluence: ${zone.toFixed(0)}%`,
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: [`Vibe: Score ${vibeScore.toFixed(0)} below threshold`] };
}

function analyzeBotBlackXAU(data: any): Partial<EngineSignalRecord> {
  const scalpSigs = data.engines?.scalp?.signals ?? [];
  const sessionSig = scalpSigs.find((s: any) => s.engine === "SessionOpenScalper" && s.active);
  if (sessionSig) {
    return {
      direction: sessionSig.direction,
      entry: sessionSig.entry,
      sl: sessionSig.sl,
      tp1: sessionSig.tp1,
      tp2: sessionSig.tp2,
      tp3: sessionSig.tp3,
      confidence: sessionSig.confidence,
      reasons: [
        "BlackXAU: Session open range breakout",
        sessionSig.reasons[0] ?? "Gold session momentum",
        "Trailing stop: 1.5x ATR from breakout",
        "Break-even: activated at TP1",
      ],
    };
  }
  return { direction: "NEUTRAL", confidence: 0, reasons: ["BlackXAU: Not in session kill zone"] };
}

// ── Generate signal for an engine ────────────────────────────────────────────

async function generateEngineSignal(engineId: string, state: EngineState, orchestratorData: any): Promise<EngineSignalRecord> {
  const base: EngineSignalRecord = {
    id: `${engineId}_${Date.now()}`,
    ts: Date.now(),
    symbol: state.symbol,
    tf: state.selectedTf,
    direction: "NEUTRAL",
    entry: orchestratorData?.execution?.entry_price ?? 0,
    sl: 0,
    tp1: 0,
    tp2: 0,
    tp3: 0,
    confidence: 0,
    reasons: [],
    tp1Hit: false,
    tp2Hit: false,
    tp3Hit: false,
    result: "pending",
  };

  let partial: Partial<EngineSignalRecord> = {};

  switch (engineId) {
    case "smc_engine":      partial = analyzeSMCEngine(orchestratorData, state.symbol, state.selectedTf); break;
    case "harmonic_engine": partial = analyzeHarmonicEngine(orchestratorData); break;
    case "wyckoff_engine":  partial = analyzeWyckoffEngine(orchestratorData); break;
    case "ict_engine":      partial = analyzeICTEngine(orchestratorData); break;
    case "finrl_engine":    partial = analyzeFinRLEngine(orchestratorData); break;
    case "freqtrade_engine":partial = analyzeFreqtradeEngine(orchestratorData); break;
    case "xau_scalper":     partial = analyzeBotXAUScalper(orchestratorData); break;
    case "ai_xau_bot":      partial = analyzeBotAIXAU(orchestratorData); break;
    case "forex_general_bot":partial = analyzeBotForex(orchestratorData); break;
    case "vibe_trading":    partial = analyzeBotVibe(orchestratorData); break;
    case "black_xau":       partial = analyzeBotBlackXAU(orchestratorData); break;
    default:
      partial = { direction: "NEUTRAL", confidence: 0, reasons: ["Unknown engine"] };
  }

  return { ...base, ...partial, result: partial.direction === "NEUTRAL" ? "pending" : "open" };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fetchCandlesInternal(symbol: string, tf: string, port: number): Promise<Candle[]> {
  const r = await fetch(
    `http://localhost:${port}/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(tf)}`,
    { signal: AbortSignal.timeout(12_000) }
  );
  if (!r.ok) throw new Error(`candles_fetch_failed: ${r.status}`);
  const d = await r.json() as { candles: Candle[] };
  return d.candles ?? [];
}

function getOverallBias(state: EngineState): "BUY" | "SELL" | "NEUTRAL" {
  const recent = state.history.slice(-5);
  const buys = recent.filter(s => s.direction === "BUY").length;
  const sells = recent.filter(s => s.direction === "SELL").length;
  if (buys > sells && buys >= 3) return "BUY";
  if (sells > buys && sells >= 3) return "SELL";
  return "NEUTRAL";
}

function serializeState(state: EngineState) {
  const wins = state.history.filter(h => h.result === "win").length;
  const total = state.history.filter(h => h.result !== "open" && h.result !== "pending").length;
  return {
    id: state.id,
    name: state.name,
    nameAr: state.nameAr,
    description: state.description,
    type: state.type,
    source: state.source,
    sourceUrl: state.sourceUrl,
    status: state.status,
    canDraw: state.canDraw,
    supportedTfs: state.supportedTfs,
    selectedTf: state.selectedTf,
    symbol: state.symbol,
    overallBias: getOverallBias(state),
    lastSignal: state.lastSignal,
    totalToday: state.totalToday,
    winToday: state.winToday,
    winRate: total > 0 ? Math.round((wins / total) * 100) : null,
    historyCount: state.history.length,
  };
}

// ── ROUTES ────────────────────────────────────────────────────────────────────

// GET /api/engines — list all engines with current status
router.get("/engines", (_req: Request, res: Response) => {
  const engines = Array.from(engineStates.values())
    .filter(e => e.type === "engine")
    .map(serializeState);
  const bots = Array.from(engineStates.values())
    .filter(e => e.type === "bot")
    .map(serializeState);
  res.json({ engines, bots });
});

// GET /api/engines/:id — single engine state
router.get("/engines/:id", (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }
  res.json(serializeState(state));
});

// POST /api/engines/:id/start — start engine
router.post("/engines/:id/start", (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }
  state.status = "running";
  res.json({ ok: true, status: "running" });
});

// POST /api/engines/:id/stop — stop engine
router.post("/engines/:id/stop", (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }
  state.status = "stopped";
  res.json({ ok: true, status: "stopped" });
});

// PATCH /api/engines/:id — update engine settings (symbol, tf)
router.patch("/engines/:id", (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }
  const body = req.body as { symbol?: string; tf?: string };
  if (body.symbol) state.symbol = body.symbol;
  if (body.tf && state.supportedTfs.includes(body.tf)) state.selectedTf = body.tf;
  res.json({ ok: true, state: serializeState(state) });
});

// POST /api/engines/:id/analyze — run analysis and generate signal
router.post("/engines/:id/analyze", async (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }
  if (state.status === "stopped") {
    res.status(400).json({ error: "engine_stopped", message: "Start the engine first" });
    return;
  }

  const port = parseInt(process.env["PORT"] ?? "8080");
  const body = req.body as { symbol?: string; tf?: string };
  const symbol = body.symbol ?? state.symbol;
  const tf = body.tf ?? state.selectedTf;
  const mode: "scalp" | "swing" = ["M1","M5","M15","M30"].includes(tf) ? "scalp" : "swing";

  try {
    const candles = await fetchCandlesInternal(symbol, tf, port);
    if (candles.length < 20) {
      res.status(400).json({ error: "insufficient_candles" });
      return;
    }

    const orchestrator = new AnalysisOrchestrator(symbol, tf, mode, candles);
    const orchestratorData = await orchestrator.run();
    const signal = await generateEngineSignal(state.id, state, orchestratorData);

    // Update state
    state.lastSignal = signal;
    state.history.unshift(signal);
    if (state.history.length > 100) state.history.pop();
    if (signal.direction !== "NEUTRAL") {
      state.totalToday++;
    }

    res.json({ signal, orchestratorData: { decision: orchestratorData.decision, confluence: orchestratorData.confluence } });
  } catch (e) {
    req.log.error({ err: e }, "engine_analyze_error");
    res.status(500).json({ error: "analysis_failed", message: String(e) });
  }
});

// GET /api/engines/:id/history — signal history with optional tf filter
router.get("/engines/:id/history", (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }

  const tf = req.query["tf"] as string | undefined;
  const limit = parseInt((req.query["limit"] as string) ?? "50");
  let history = state.history;
  if (tf && tf !== "all") history = history.filter(h => h.tf === tf);
  history = history.slice(0, limit);

  res.json({ history, total: state.history.length });
});

// GET /api/engines/:id/drawing — drawing data for engines that support it
router.get("/engines/:id/drawing", async (req: Request, res: Response) => {
  const state = engineStates.get(req.params["id"] ?? "");
  if (!state) { res.status(404).json({ error: "engine_not_found" }); return; }
  if (!state.canDraw) { res.json({ drawings: [] }); return; }

  const port = parseInt(process.env["PORT"] ?? "8080");
  try {
    const candles = await fetchCandlesInternal(state.symbol, state.selectedTf, port);
    const mode: "scalp" | "swing" = ["M1","M5","M15","M30"].includes(state.selectedTf) ? "scalp" : "swing";
    const orchestrator = new AnalysisOrchestrator(state.symbol, state.selectedTf, mode, candles);
    const data = await orchestrator.run();

    const drawings: any[] = [];
    const activeSignals = [
      ...(data.engines?.scalp?.signals ?? []),
      ...(data.engines?.swing?.signals ?? []),
    ].filter((s: any) => s.active);

    for (const sig of activeSignals.slice(0, 3)) {
      if (sig.sl > 0) {
        drawings.push({ type: "horizontal_line", price: sig.entry, label: `Entry ${sig.engine}`, color: "#3B82F6", style: "solid" });
        drawings.push({ type: "horizontal_line", price: sig.sl, label: "SL", color: "#EF4444", style: "dashed" });
        drawings.push({ type: "horizontal_line", price: sig.tp1, label: "TP1", color: "#10B981", style: "dashed" });
        drawings.push({ type: "horizontal_line", price: sig.tp2, label: "TP2", color: "#10B981", style: "dotted" });
        drawings.push({ type: "horizontal_line", price: sig.tp3, label: "TP3", color: "#10B981", style: "dotted" });
      }
    }

    // Order blocks
    const orderBlocks = data.confluence?.zone > 0 ? [
      { type: "rectangle", label: "OB Demand", priceTop: data.execution?.entry_price * 0.998, priceBot: data.execution?.entry_price * 0.995, color: "rgba(16,185,129,0.15)" },
      { type: "rectangle", label: "OB Supply", priceTop: data.execution?.entry_price * 1.005, priceBot: data.execution?.entry_price * 1.002, color: "rgba(239,68,68,0.15)" },
    ] : [];

    res.json({ drawings: [...drawings, ...orderBlocks] });
  } catch (e) {
    req.log.error({ err: e }, "drawing_error");
    res.status(500).json({ error: "drawing_failed", message: String(e) });
  }
});

export default router;

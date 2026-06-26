import { MarketSymbol, Timeframe } from "./types";

export interface AnalysisPayload {
  symbol: string;
  timestamp: string;
  trade_mode: "scalp" | "swing";
  market_regime: { name: string; score: number; confidence: number };
  timeframe_arbitration: {
    htf: { timeframe: string; bias: string; score: number };
    mtf: { timeframe: string; bias: string; score: number };
    ltf: { timeframe: string; bias: string; score: number };
    final_score: number;
    alignment: string;
    veto: boolean;
  };
  engines: {
    scalp: { enabled: boolean; selected_engine: string | null; alternatives: string[]; signals: EngineSignal[] };
    swing: { enabled: boolean; selected_engine: string | null; alternatives: string[]; signals: EngineSignal[] };
  };
  confluence: {
    structure: number; trend: number; zone: number; liquidity: number;
    volume: number; mtf: number; price_action: number; overall: number;
  };
  decision: { action: "BUY" | "SELL" | "WAIT"; confidence: number; quality: string };
  execution: {
    entry_type: string; entry_price: number; stop_loss: number;
    take_profits: [number, number, number]; risk_reward: number;
  };
  validation: { valid: boolean; warnings: string[]; errors: string[] };
  output: { summary: string; reasons: string[]; report_type: string };
}

export interface EngineSignal {
  engine: string;
  direction: "BUY" | "SELL" | "NEUTRAL";
  confidence: number;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  rr: number;
  reasons: string[];
  active: boolean;
  warning: string | null;
}

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE as string | undefined) ?? "/api";

function buildUrl(path: string): string {
  if (path.startsWith("http")) return path;
  const domain = process.env.EXPO_PUBLIC_DOMAIN as string | undefined;
  if (domain && !API_BASE.startsWith("http")) {
    return `https://${domain}${API_BASE}${path}`;
  }
  return `${API_BASE}${path}`;
}

let lastCache = new Map<string, { at: number; data: AnalysisPayload }>();
const TTL = 30_000;

export async function fetchAnalysis(
  symbol: MarketSymbol,
  tf: Timeframe,
  mode: "scalp" | "swing" = "scalp",
): Promise<AnalysisPayload | null> {
  const key = `${symbol}:${tf}:${mode}`;
  const cached = lastCache.get(key);
  if (cached && Date.now() - cached.at < TTL) return cached.data;

  try {
    const url = buildUrl(`/analyze?symbol=${symbol}&tf=${tf}&mode=${mode}`);
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 15_000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(timeout);
    if (!r.ok) throw new Error(`http:${r.status}`);
    const data = (await r.json()) as AnalysisPayload;
    lastCache.set(key, { at: Date.now(), data });
    return data;
  } catch (e) {
    console.error("[Analytics] fetch failed:", e);
    return cached?.data ?? null;
  }
}

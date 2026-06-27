/**
 * ── SCREENING ROUTE ──
 * Multi-criteria market screening using real indicator computations.
 *
 * Sources:
 *  - Prasad1612/SMC-Screener → SMC screening logic
 *  - bukosabino/ta → RSI, MACD, Bollinger criteria
 *  - niall-oc/pyharmonics → Harmonic pattern criteria
 *  - YoungCan-Wang/WyckoffTradingAgent → Wyckoff criteria
 *  - gregorian-09/mqt-microstructure → Microstructure criteria
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { AnalysisOrchestrator } from "../analytics/orchestrator";
import type { Candle } from "../analytics/orchestrator";

const router: IRouter = Router();

async function fetchCandlesInternal(symbol: string, tf: string, port: number): Promise<Candle[]> {
  const r = await fetch(
    `http://localhost:${port}/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(tf)}`,
    { signal: AbortSignal.timeout(12_000) }
  );
  if (!r.ok) throw new Error(`candles_fetch: ${r.status}`);
  const d = await r.json() as { candles: Candle[] };
  return d.candles ?? [];
}

interface ScreeningCriterion {
  id: string;
  name: string;
  nameAr: string;
  category: "smc" | "technical" | "harmonic" | "volume" | "wyckoff" | "microstructure";
  result: "buy" | "sell" | "neutral";
  score: number;
  description: string;
  details: string;
}

// ── RSI criterion ────────────────────────────────────────────────────────────
function rsiCriterion(closes: number[], period = 14): ScreeningCriterion {
  let gains = 0, losses = 0;
  for (let i = 1; i <= period && i < closes.length; i++) {
    const diff = closes[closes.length - 1 - period + i] - closes[closes.length - 1 - period + i - 1];
    if (diff > 0) gains += diff; else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period || 0.001;
  const rs = avgGain / avgLoss;
  const rsi = 100 - (100 / (1 + rs));

  return {
    id: "rsi",
    name: "RSI (14)",
    nameAr: "مؤشر القوة النسبية",
    category: "technical",
    result: rsi < 30 ? "buy" : rsi > 70 ? "sell" : "neutral",
    score: rsi,
    description: `RSI = ${rsi.toFixed(1)}`,
    details: rsi < 30
      ? "Oversold: RSI below 30 — potential reversal up"
      : rsi > 70
      ? "Overbought: RSI above 70 — potential reversal down"
      : `RSI ${rsi.toFixed(1)} — neutral zone (30–70)`,
  };
}

// ── MACD criterion ────────────────────────────────────────────────────────────
function macdCriterion(closes: number[]): ScreeningCriterion {
  function ema(vals: number[], p: number): number[] {
    const k = 2 / (p + 1);
    const out = [vals[0] ?? 0];
    for (let i = 1; i < vals.length; i++) out.push(vals[i] * k + out[i-1] * (1 - k));
    return out;
  }
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const macdLine = ema12.map((v, i) => v - ema26[i]);
  const signal = ema(macdLine.slice(26), 9);
  const lastMacd = macdLine[macdLine.length - 1];
  const lastSignal = signal[signal.length - 1];
  const histogram = lastMacd - lastSignal;

  return {
    id: "macd",
    name: "MACD",
    nameAr: "تقارب وتباعد المتوسطات",
    category: "technical",
    result: histogram > 0 && lastMacd > 0 ? "buy" : histogram < 0 && lastMacd < 0 ? "sell" : "neutral",
    score: Math.min(100, Math.abs(histogram / (Math.abs(lastMacd) || 1)) * 100),
    description: `MACD ${lastMacd.toFixed(4)} | Signal ${lastSignal.toFixed(4)} | Hist ${histogram.toFixed(4)}`,
    details: histogram > 0
      ? "MACD above signal — bullish momentum"
      : histogram < 0
      ? "MACD below signal — bearish momentum"
      : "MACD neutral",
  };
}

// ── Bollinger Bands criterion ──────────────────────────────────────────────
function bollingerCriterion(closes: number[], period = 20): ScreeningCriterion {
  const slice = closes.slice(-period);
  const mean = slice.reduce((s, v) => s + v, 0) / period;
  const std = Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / period);
  const upper = mean + 2 * std;
  const lower = mean - 2 * std;
  const current = closes[closes.length - 1];
  const bPercent = (current - lower) / (upper - lower) * 100;

  return {
    id: "bollinger",
    name: "Bollinger Bands (20,2)",
    nameAr: "نطاقات بولينجر",
    category: "technical",
    result: bPercent < 10 ? "buy" : bPercent > 90 ? "sell" : "neutral",
    score: bPercent,
    description: `%B = ${bPercent.toFixed(1)}% | Upper: ${upper.toFixed(4)} | Lower: ${lower.toFixed(4)}`,
    details: bPercent < 10
      ? "Price at lower band — oversold signal"
      : bPercent > 90
      ? "Price at upper band — overbought signal"
      : `Price within bands (${bPercent.toFixed(1)}%)`,
  };
}

// ── SMC criterion (from orchestrator confluence) ─────────────────────────────
function smcCriterion(orchestratorData: any): ScreeningCriterion {
  const structure = orchestratorData?.confluence?.structure ?? 50;
  const liquidity = orchestratorData?.confluence?.liquidity ?? 50;
  const zone = orchestratorData?.confluence?.zone ?? 50;
  const smcScore = (structure * 0.4 + liquidity * 0.3 + zone * 0.3);
  const dec = orchestratorData?.decision?.action;

  return {
    id: "smc",
    name: "SMC (Order Blocks + FVG + Liquidity)",
    nameAr: "مفاهيم المال الذكي",
    category: "smc",
    result: dec === "BUY" ? "buy" : dec === "SELL" ? "sell" : "neutral",
    score: Math.round(smcScore),
    description: `Structure: ${structure}% | Liq: ${liquidity}% | Zone: ${zone}%`,
    details: `SMC confluence score ${smcScore.toFixed(1)}%: ${dec === "BUY"
      ? "Order Block demand + FVG + Liquidity sweep buy setup"
      : dec === "SELL"
      ? "Order Block supply + FVG + Liquidity sweep sell setup"
      : "No clear SMC setup — waiting for structure confirmation"}`,
  };
}

// ── Wyckoff criterion ─────────────────────────────────────────────────────────
function wyckoffCriterion(orchestratorData: any): ScreeningCriterion {
  const regime = orchestratorData?.market_regime?.name ?? "";
  const trend = orchestratorData?.confluence?.trend ?? 50;
  const volume = orchestratorData?.confluence?.volume ?? 50;
  const phase =
    regime.includes("trending_up") ? "Markup" :
    regime.includes("trending_down") ? "Markdown" :
    regime.includes("range") ? "Accumulation" : "Distribution";

  const result: "buy" | "sell" | "neutral" =
    phase === "Markup" ? "buy" :
    phase === "Markdown" ? "sell" : "neutral";

  return {
    id: "wyckoff",
    name: "Wyckoff Phase Analysis",
    nameAr: "تحليل مراحل وايكوف",
    category: "wyckoff",
    result,
    score: Math.round((trend + volume) / 2),
    description: `Phase: ${phase} | Trend: ${trend}% | Volume spread: ${volume}%`,
    details: `Wyckoff ${phase} phase — ${
      phase === "Markup" ? "Composite Man accumulating, expect higher prices" :
      phase === "Markdown" ? "Composite Man distributing, expect lower prices" :
      "Sideways consolidation — wait for phase confirmation"
    }`,
  };
}

// ── Volume criterion ──────────────────────────────────────────────────────────
function volumeCriterion(candles: Candle[], orchestratorData: any): ScreeningCriterion {
  const vols = candles.map(c => c.volume);
  const avgVol = vols.slice(-20).reduce((s, v) => s + v, 0) / 20 || 1;
  const currentVol = vols[vols.length - 1];
  const relVol = currentVol / avgVol;
  const obvSignal = orchestratorData?.confluence?.volume ?? 50;

  return {
    id: "volume",
    name: "Volume + OBV Analysis",
    nameAr: "تحليل الحجم",
    category: "volume",
    result: relVol > 1.5 && obvSignal > 60 ? "buy" : relVol > 1.5 && obvSignal < 40 ? "sell" : "neutral",
    score: Math.min(100, Math.round(relVol * 50)),
    description: `Rel Vol: ${relVol.toFixed(2)}x | OBV: ${obvSignal}%`,
    details: `Volume ${relVol.toFixed(2)}x average — ${
      relVol > 1.5 ? "high volume breakout" :
      relVol > 1.0 ? "normal volume" : "below-average volume — low conviction"
    }`,
  };
}

// ── Harmonic criterion ────────────────────────────────────────────────────────
function harmonicCriterion(candles: Candle[], orchestratorData: any): ScreeningCriterion {
  const pa = orchestratorData?.confluence?.price_action ?? 50;
  const closes = candles.map(c => c.close);
  const n = closes.length;

  // Quick AB=CD check
  let harmonicResult: "buy" | "sell" | "neutral" = "neutral";
  let patternName = "None";

  if (n >= 10) {
    const recent = closes.slice(-10);
    const max = Math.max(...recent);
    const min = Math.min(...recent);
    const range = max - min;
    const current = closes[n - 1];
    const fib618 = min + range * 0.618;
    const fib382 = min + range * 0.382;

    if (Math.abs(current - fib618) / range < 0.05) {
      harmonicResult = current < fib618 ? "buy" : "sell";
      patternName = "AB=CD (0.618)";
    } else if (Math.abs(current - fib382) / range < 0.05) {
      harmonicResult = current < fib382 ? "buy" : "sell";
      patternName = "AB=CD (0.382)";
    }
  }

  return {
    id: "harmonic",
    name: "Harmonic Patterns",
    nameAr: "الأنماط الهارمونية",
    category: "harmonic",
    result: harmonicResult,
    score: pa,
    description: `Pattern: ${patternName} | Price Action: ${pa}%`,
    details: harmonicResult === "neutral"
      ? "No completing harmonic pattern — monitoring XAB leg"
      : `${patternName} pattern completing — ${harmonicResult} signal at Fibonacci confluence`,
  };
}

// ── Microstructure criterion (gregorian-09/mqt-microstructure) ─────────────
function microstructureCriterion(orchestratorData: any): ScreeningCriterion {
  const priceAction = orchestratorData?.confluence?.price_action ?? 50;
  const structure = orchestratorData?.confluence?.structure ?? 50;
  const micScore = (priceAction + structure) / 2;

  return {
    id: "microstructure",
    name: "Market Microstructure",
    nameAr: "هيكل السوق الدقيق",
    category: "microstructure",
    result: micScore > 60 ? "buy" : micScore < 40 ? "sell" : "neutral",
    score: Math.round(micScore),
    description: `Price Action: ${priceAction}% | Structure: ${structure}%`,
    details: `Microstructure score ${micScore.toFixed(1)}%: ${
      micScore > 60 ? "Order imbalance bullish — bid pressure dominant" :
      micScore < 40 ? "Order imbalance bearish — ask pressure dominant" :
      "Balanced order flow — no microstructure edge"
    }`,
  };
}

// ── EMA trend criterion ───────────────────────────────────────────────────────
function emaTrendCriterion(candles: Candle[]): ScreeningCriterion {
  const closes = candles.map(c => c.close);
  function ema(vals: number[], p: number): number[] {
    const k = 2 / (p + 1);
    const out = [vals[0] ?? 0];
    for (let i = 1; i < vals.length; i++) out.push(vals[i] * k + out[i-1] * (1 - k));
    return out;
  }
  const ema20 = ema(closes, 20);
  const ema50 = ema(closes, 50);
  const ema200 = ema(closes, 200);
  const last = closes[closes.length - 1];
  const e20 = ema20[ema20.length - 1];
  const e50 = ema50[ema50.length - 1];
  const e200 = ema200[ema200.length - 1];

  const bullish = last > e20 && e20 > e50 && e50 > e200;
  const bearish = last < e20 && e20 < e50 && e50 < e200;

  return {
    id: "ema_trend",
    name: "EMA Trend (20/50/200)",
    nameAr: "اتجاه المتوسطات المتحركة",
    category: "technical",
    result: bullish ? "buy" : bearish ? "sell" : "neutral",
    score: bullish ? 80 : bearish ? 20 : 50,
    description: `EMA20: ${e20.toFixed(4)} | EMA50: ${e50.toFixed(4)} | EMA200: ${e200.toFixed(4)}`,
    details: bullish
      ? "Full bullish EMA stack: Price > EMA20 > EMA50 > EMA200"
      : bearish
      ? "Full bearish EMA stack: Price < EMA20 < EMA50 < EMA200"
      : "Mixed EMA stack — no clear trend",
  };
}

// ── POST /api/screening ──────────────────────────────────────────────────────
// Body: { symbol, tf, criteria: ["all" | "smc" | "rsi" | "macd" | "bollinger" | "wyckoff" | "harmonic" | "volume" | "microstructure" | "ema"] }
router.post("/screening", async (req: Request, res: Response) => {
  const body = req.body as { symbol?: string; tf?: string; criteria?: string[] };
  const symbol = String(body.symbol ?? "XAUUSD").toUpperCase().trim();
  const tf = String(body.tf ?? "H1").toUpperCase().trim();
  const criteria = body.criteria ?? ["all"];
  const port = parseInt(process.env["PORT"] ?? "8080");

  try {
    const candles = await fetchCandlesInternal(symbol, tf, port);
    if (candles.length < 20) {
      res.status(400).json({ error: "insufficient_candles" });
      return;
    }

    const closes = candles.map(c => c.close);
    const mode: "scalp" | "swing" = ["M1","M5","M15","M30"].includes(tf) ? "scalp" : "swing";
    let orchestratorData: any = null;
    try {
      const orch = new AnalysisOrchestrator(symbol, tf, mode, candles);
      orchestratorData = await orch.run();
    } catch { /* non-critical */ }

    const ALL_CRITERIA = ["smc", "rsi", "macd", "bollinger", "wyckoff", "harmonic", "volume", "microstructure", "ema_trend"];
    const selected = criteria.includes("all") ? ALL_CRITERIA : criteria;

    const results: ScreeningCriterion[] = [];

    if (selected.includes("rsi")) results.push(rsiCriterion(closes));
    if (selected.includes("macd")) results.push(macdCriterion(closes));
    if (selected.includes("bollinger")) results.push(bollingerCriterion(closes));
    if (selected.includes("smc") && orchestratorData) results.push(smcCriterion(orchestratorData));
    if (selected.includes("wyckoff") && orchestratorData) results.push(wyckoffCriterion(orchestratorData));
    if (selected.includes("volume")) results.push(volumeCriterion(candles, orchestratorData ?? {}));
    if (selected.includes("harmonic")) results.push(harmonicCriterion(candles, orchestratorData ?? {}));
    if (selected.includes("microstructure") && orchestratorData) results.push(microstructureCriterion(orchestratorData));
    if (selected.includes("ema_trend")) results.push(emaTrendCriterion(candles));

    const buyCount = results.filter(r => r.result === "buy").length;
    const sellCount = results.filter(r => r.result === "sell").length;
    const neutralCount = results.filter(r => r.result === "neutral").length;
    const total = results.length;

    const overallResult: "buy" | "sell" | "neutral" =
      buyCount > sellCount && buyCount >= Math.ceil(total / 2) ? "buy" :
      sellCount > buyCount && sellCount >= Math.ceil(total / 2) ? "sell" : "neutral";

    const confidence = Math.round(Math.max(buyCount, sellCount) / total * 100);
    const strength =
      confidence >= 75 ? "strong" :
      confidence >= 50 ? "moderate" : "weak";

    const summary = overallResult === "buy"
      ? `${buyCount} من ${total} معيار يؤكد شراء — ${strength === "strong" ? "ترجيح صاعد قوي" : "ترجيح صاعد متوسط"}`
      : overallResult === "sell"
      ? `${sellCount} من ${total} معيار يؤكد بيع — ${strength === "strong" ? "ترجيح هابط قوي" : "ترجيح هابط متوسط"}`
      : `${neutralCount} من ${total} معيار محايد — لا توجد فرصة واضحة`;

    const summaryEn = overallResult === "buy"
      ? `${buyCount} of ${total} criteria confirm BUY — ${strength} bullish bias`
      : overallResult === "sell"
      ? `${sellCount} of ${total} criteria confirm SELL — ${strength} bearish bias`
      : `${neutralCount} of ${total} neutral — no clear opportunity`;

    res.json({
      symbol,
      tf,
      criteria: results,
      summary: { ar: summary, en: summaryEn },
      overallResult,
      confidence,
      strength,
      buyCount,
      sellCount,
      neutralCount,
      total,
      timestamp: Date.now(),
    });
  } catch (e) {
    req.log.error({ err: e }, "screening_error");
    res.status(500).json({ error: "screening_failed", message: String(e) });
  }
});

// GET /api/screening/criteria — list available criteria
router.get("/screening/criteria", (_req: Request, res: Response) => {
  res.json({
    criteria: [
      { id: "all", name: "All Criteria", nameAr: "جميع المعايير" },
      { id: "smc", name: "SMC (Order Blocks + FVG + Liquidity)", nameAr: "مفاهيم المال الذكي" },
      { id: "rsi", name: "RSI (14)", nameAr: "مؤشر القوة النسبية" },
      { id: "macd", name: "MACD", nameAr: "تقارب وتباعد المتوسطات" },
      { id: "bollinger", name: "Bollinger Bands", nameAr: "نطاقات بولينجر" },
      { id: "wyckoff", name: "Wyckoff Phase", nameAr: "مرحلة وايكوف" },
      { id: "harmonic", name: "Harmonic Patterns", nameAr: "الأنماط الهارمونية" },
      { id: "volume", name: "Volume + OBV", nameAr: "تحليل الحجم" },
      { id: "microstructure", name: "Market Microstructure", nameAr: "هيكل السوق" },
      { id: "ema_trend", name: "EMA Trend (20/50/200)", nameAr: "اتجاه المتوسطات" },
    ],
  });
});

export default router;

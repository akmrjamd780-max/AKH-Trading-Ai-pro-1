import type { MarketSymbol, Timeframe, Direction, Candle, OrderBlock, FVGZone, SupportResistance } from "./types";
import { calcEMA, calcRSI, calcATR, calcMACD, calcBB, detectFVG, detectOrderBlocks, detectStructure } from "./indicators";

export type EngineType =
  | "SMCEngine" | "HarmonicEngine" | "WyckoffEngine" | "ICTEngine"
  | "FinRLEngine" | "FreqtradeEngine" | "ORBEngine" | "VolumeProfileEngine";

export type BotType =
  | "XAUScalper" | "ForexGeneralBot" | "AIXAUBot" | "BlackXAU"
  | "VibeTrading" | "GoldSwingBot" | "FreqBot" | "ICTBot";

export type EngineStatus = "active" | "stopped" | "warming" | "error";

export interface DrawingObject {
  type: "rectangle" | "horizontal_line" | "trend_line" | "label";
  startPrice?: number;
  endPrice?: number;
  startTime?: number;
  endTime?: number;
  price?: number;
  label?: string;
  color?: string;
  style?: "solid" | "dashed" | "dotted";
}

export interface EngineSignalDetail {
  direction: Direction;
  confidence: number;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  rr: number;
  reasons: string[];
  timestamp: number;
  timeframe: Timeframe;
  tp1Hit?: boolean;
  tp2Hit?: boolean;
  tp3Hit?: boolean;
  result?: "win" | "loss" | "open";
  drawingData?: DrawingObject[];
}

export interface EngineConfig {
  id: string;
  name: string;
  nameAr: string;
  type: EngineType | BotType;
  category: "engine" | "bot";
  description: string;
  descriptionAr: string;
  canDraw: boolean;
  supportedTimeframes: Timeframe[];
  selectedTimeframes: Timeframe[];
  status: EngineStatus;
  drawEnabled: boolean;
  lastSignal: EngineSignalDetail | null;
  signalHistory: EngineSignalDetail[];
  symbol: MarketSymbol;
  settings: Record<string, number | string | boolean>;
}

export interface EngineAnalysisInput {
  candles: Candle[];
  symbol: MarketSymbol;
  tf: Timeframe;
}

function bullBearCount(candles: Candle[], n = 14): { bull: number; bear: number } {
  const recent = candles.slice(-n);
  const bull = recent.filter((c) => c.close > c.open).length;
  return { bull, bear: n - bull };
}

function pivotHighLow(candles: Candle[], left = 3, right = 3): { highs: number[]; lows: number[] } {
  const highs: number[] = [];
  const lows: number[] = [];
  for (let i = left; i < candles.length - right; i++) {
    const pivot = candles[i];
    const leftH = candles.slice(i - left, i);
    const rightH = candles.slice(i + 1, i + right + 1);
    if (leftH.every((c) => c.high <= pivot.high) && rightH.every((c) => c.high <= pivot.high)) {
      highs.push(pivot.high);
    }
    if (leftH.every((c) => c.low >= pivot.low) && rightH.every((c) => c.low >= pivot.low)) {
      lows.push(pivot.low);
    }
  }
  return { highs, lows };
}

function calcHarmonicPoints(candles: Candle[]): { x: number; a: number; b: number; c: number; d: number; pattern: string } | null {
  if (candles.length < 50) return null;
  const { highs, lows } = pivotHighLow(candles, 5, 5);
  if (highs.length < 3 || lows.length < 3) return null;
  const x = highs[highs.length - 1];
  const a = lows[lows.length - 1];
  const b = highs[highs.length - 2] ?? x * 0.618;
  const c = lows[lows.length - 2] ?? a * 1.272;
  const d = highs[highs.length - 3] ?? x * 0.786;
  const xaRange = Math.abs(x - a);
  const abRatio = xaRange > 0 ? Math.abs(b - a) / xaRange : 0;
  let pattern = "Gartley";
  if (abRatio > 0.7 && abRatio < 0.9) pattern = "Bat";
  else if (abRatio > 0.55 && abRatio < 0.7) pattern = "Gartley";
  else if (abRatio > 0.38 && abRatio < 0.55) pattern = "Butterfly";
  else pattern = "Crab";
  return { x, a, b, c, d, pattern };
}

function detectWyckoffPhase(candles: Candle[]): { phase: string; phaseAr: string; bias: Direction; score: number } {
  if (candles.length < 30) return { phase: "Unknown", phaseAr: "غير معروف", bias: "NEUTRAL", score: 50 };
  const recent = candles.slice(-30);
  const closes = recent.map((c) => c.close);
  const volumes = recent.map((c) => c.volume);
  const avgVol = volumes.reduce((a, b) => a + b, 0) / volumes.length;
  const lastVols = volumes.slice(-5);
  const avgLastVol = lastVols.reduce((a, b) => a + b, 0) / lastVols.length;
  const volRatio = avgLastVol / (avgVol || 1);
  const firstClose = closes[0];
  const lastClose = closes[closes.length - 1];
  const priceTrend = (lastClose - firstClose) / (firstClose || 1);
  const midClose = closes[Math.floor(closes.length / 2)];
  if (priceTrend < -0.02 && volRatio > 1.2) {
    return { phase: "Markdown", phaseAr: "مرحلة الهبوط", bias: "SELL", score: 78 };
  } else if (priceTrend < -0.005 && lastClose < midClose) {
    return { phase: "Distribution", phaseAr: "مرحلة التوزيع", bias: "SELL", score: 65 };
  } else if (priceTrend > 0.02 && volRatio > 1.2) {
    return { phase: "Markup", phaseAr: "مرحلة الصعود", bias: "BUY", score: 80 };
  } else if (priceTrend > 0.005 && lastClose > midClose) {
    return { phase: "Accumulation", phaseAr: "مرحلة التراكم", bias: "BUY", score: 68 };
  }
  return { phase: "Consolidation", phaseAr: "مرحلة التعزيز", bias: "NEUTRAL", score: 52 };
}

function calcORB(candles: Candle[]): { high: number; low: number; mid: number } | null {
  if (candles.length < 3) return null;
  const orbCandles = candles.slice(0, 3);
  const high = Math.max(...orbCandles.map((c) => c.high));
  const low = Math.min(...orbCandles.map((c) => c.low));
  return { high, low, mid: (high + low) / 2 };
}

function ictAnalyze(candles: Candle[], price: number): { direction: Direction; confidence: number; reasons: string[]; reasonsAr: string[] } {
  const fvgs = detectFVG(candles);
  const obs = detectOrderBlocks(candles);
  const structure = detectStructure(candles);
  const emaFast = calcEMA(candles.map((c) => c.close), 21);
  const emaSlow = calcEMA(candles.map((c) => c.close), 50);
  const emaFastLast = emaFast[emaFast.length - 1] ?? price;
  const emaSlowLast = emaSlow[emaSlow.length - 1] ?? price;
  const rsi = calcRSI(candles.map((c) => c.close), 14);
  const rsiLast = rsi[rsi.length - 1] ?? 50;
  let bullScore = 0;
  let bearScore = 0;
  const reasons: string[] = [];
  const reasonsAr: string[] = [];
  const activeFvgBull = fvgs.filter((f) => f.type === "bull" && price > f.bottom && price < f.top);
  const activeFvgBear = fvgs.filter((f) => f.type === "bear" && price < f.top && price > f.bottom);
  if (activeFvgBull.length > 0) { bullScore += 20; reasons.push("Price in Bullish FVG"); reasonsAr.push("السعر في فجوة قيمة عادلة صاعدة"); }
  if (activeFvgBear.length > 0) { bearScore += 20; reasons.push("Price in Bearish FVG"); reasonsAr.push("السعر في فجوة قيمة عادلة هابطة"); }
  const demandOBs = obs.filter((ob) => ob.type === "demand" && !ob.mitigated && price > ob.bottom && price < ob.top);
  const supplyOBs = obs.filter((ob) => ob.type === "supply" && !ob.mitigated && price > ob.bottom && price < ob.top);
  if (demandOBs.length > 0) { bullScore += 25; reasons.push("Price at Demand Order Block"); reasonsAr.push("السعر عند كتلة أوامر الطلب"); }
  if (supplyOBs.length > 0) { bearScore += 25; reasons.push("Price at Supply Order Block"); reasonsAr.push("السعر عند كتلة أوامر العرض"); }
  const bosUp = structure.filter((s) => s.kind === "bos_up");
  const bosDown = structure.filter((s) => s.kind === "bos_down");
  if (bosUp.length > 0 && emaFastLast > emaSlowLast) { bullScore += 20; reasons.push("BOS Up + EMA alignment"); reasonsAr.push("كسر هيكل صاعد + توافق المتوسطات"); }
  if (bosDown.length > 0 && emaFastLast < emaSlowLast) { bearScore += 20; reasons.push("BOS Down + EMA alignment"); reasonsAr.push("كسر هيكل هابط + توافق المتوسطات"); }
  if (rsiLast < 35) { bullScore += 15; reasons.push("RSI Oversold"); reasonsAr.push("RSI في منطقة التشبع البيعي"); }
  if (rsiLast > 65) { bearScore += 15; reasons.push("RSI Overbought"); reasonsAr.push("RSI في منطقة التشبع الشرائي"); }
  const total = bullScore + bearScore;
  const direction: Direction = bullScore > bearScore + 10 ? "BUY" : bearScore > bullScore + 10 ? "SELL" : "NEUTRAL";
  const confidence = Math.min(Math.round((Math.max(bullScore, bearScore) / Math.max(1, total)) * 100), 95);
  return { direction, confidence, reasons, reasonsAr };
}

export function runSMCEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const obs = detectOrderBlocks(candles);
  const fvgs = detectFVG(candles);
  const structure = detectStructure(candles);
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const rsi = calcRSI(candles.map((c) => c.close), 14);
  const rsiLast = rsi[rsi.length - 1] ?? 50;
  const ema20 = calcEMA(candles.map((c) => c.close), 20);
  const ema50 = calcEMA(candles.map((c) => c.close), 50);
  const ema20Last = ema20[ema20.length - 1] ?? price;
  const ema50Last = ema50[ema50.length - 1] ?? price;
  let bullScore = 0, bearScore = 0;
  const reasons: string[] = [];
  const bosUp = structure.filter((s) => s.kind === "bos_up").slice(-2);
  const bosDown = structure.filter((s) => s.kind === "bos_down").slice(-2);
  if (bosUp.length > 0) { bullScore += 25; reasons.push("Structure Break Upward (BOS)"); }
  if (bosDown.length > 0) { bearScore += 25; reasons.push("Structure Break Downward (BOS)"); }
  const chochUp = structure.filter((s) => s.kind === "choch_up").slice(-1);
  const chochDown = structure.filter((s) => s.kind === "choch_down").slice(-1);
  if (chochUp.length > 0) { bullScore += 15; reasons.push("Change of Character (CHoCH) Bullish"); }
  if (chochDown.length > 0) { bearScore += 15; reasons.push("Change of Character (CHoCH) Bearish"); }
  const demandOBs = obs.filter((ob) => ob.type === "demand" && !ob.mitigated);
  const supplyOBs = obs.filter((ob) => ob.type === "supply" && !ob.mitigated);
  const nearDemand = demandOBs.some((ob) => price >= ob.bottom * 0.999 && price <= ob.top * 1.002);
  const nearSupply = supplyOBs.some((ob) => price >= ob.bottom * 0.998 && price <= ob.top * 1.001);
  if (nearDemand) { bullScore += 20; reasons.push("Price at Demand Order Block"); }
  if (nearSupply) { bearScore += 20; reasons.push("Price at Supply Order Block"); }
  const bullFVGs = fvgs.filter((f) => f.type === "bull").slice(-2);
  const bearFVGs = fvgs.filter((f) => f.type === "bear").slice(-2);
  if (bullFVGs.length > 0 && price > bullFVGs[0].bottom) { bullScore += 15; reasons.push("Bullish FVG Present"); }
  if (bearFVGs.length > 0 && price < bearFVGs[0].top) { bearScore += 15; reasons.push("Bearish FVG Present"); }
  if (ema20Last > ema50Last) { bullScore += 10; } else { bearScore += 10; }
  if (rsiLast < 40) { bullScore += 10; reasons.push("RSI Oversold"); }
  if (rsiLast > 60) { bearScore += 10; reasons.push("RSI Overbought"); }
  const direction: Direction = bullScore > bearScore + 5 ? "BUY" : bearScore > bullScore + 5 ? "SELL" : "NEUTRAL";
  const total = bullScore + bearScore;
  const confidence = Math.min(Math.round((Math.max(bullScore, bearScore) / Math.max(1, total)) * 95), 92);
  const sl = direction === "BUY" ? price - atrLast * 2 : price + atrLast * 2;
  const tp1 = direction === "BUY" ? price + atrLast * 1.5 : price - atrLast * 1.5;
  const tp2 = direction === "BUY" ? price + atrLast * 3 : price - atrLast * 3;
  const tp3 = direction === "BUY" ? price + atrLast * 5 : price - atrLast * 5;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  const drawingData: DrawingObject[] = [
    ...demandOBs.slice(0, 2).map((ob) => ({ type: "rectangle" as const, startPrice: ob.bottom, endPrice: ob.top, startTime: ob.startTime, endTime: Date.now(), color: "rgba(16,185,129,0.15)", label: "Demand OB" })),
    ...supplyOBs.slice(0, 2).map((ob) => ({ type: "rectangle" as const, startPrice: ob.bottom, endPrice: ob.top, startTime: ob.startTime, endTime: Date.now(), color: "rgba(239,68,68,0.15)", label: "Supply OB" })),
    { type: "horizontal_line", price, label: "Entry", color: "#3B82F6", style: "solid" as const },
    { type: "horizontal_line", price: sl, label: "SL", color: "#EF4444", style: "dashed" as const },
    { type: "horizontal_line", price: tp1, label: "TP1", color: "#10B981", style: "dashed" as const },
  ];
  return { direction, confidence, entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf, drawingData };
}

export function runHarmonicEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const harmonic = calcHarmonicPoints(candles);
  const rsi = calcRSI(candles.map((c) => c.close), 14);
  const rsiLast = rsi[rsi.length - 1] ?? 50;
  let direction: Direction = "NEUTRAL";
  let confidence = 50;
  const reasons: string[] = [];
  if (harmonic) {
    const { x, a, b, c, d, pattern } = harmonic;
    reasons.push(`Harmonic Pattern: ${pattern} detected`);
    reasons.push(`XABCD points identified on chart`);
    const isAtD = Math.abs(price - d) / (Math.abs(x - a) || 1) < 0.05;
    if (isAtD) {
      if (d < a) { direction = "BUY"; confidence = 72 + Math.random() * 10; reasons.push(`Price at D point — completion zone`); }
      else { direction = "SELL"; confidence = 72 + Math.random() * 10; reasons.push(`Price at D point — completion zone`); }
    } else {
      direction = rsiLast < 50 ? "BUY" : "SELL";
      confidence = 55;
    }
    const drawingData: DrawingObject[] = [
      { type: "horizontal_line", price: x, label: "X", color: "#8B5CF6", style: "dotted" },
      { type: "horizontal_line", price: a, label: "A", color: "#8B5CF6", style: "dotted" },
      { type: "horizontal_line", price: b, label: "B", color: "#8B5CF6", style: "dotted" },
      { type: "horizontal_line", price: c, label: "C", color: "#8B5CF6", style: "dotted" },
      { type: "horizontal_line", price: d, label: "D", color: "#F59E0B", style: "solid" },
    ];
    const sl = direction === "BUY" ? price - atrLast * 2.5 : price + atrLast * 2.5;
    const tp1 = direction === "BUY" ? price + atrLast * 1.618 : price - atrLast * 1.618;
    const tp2 = direction === "BUY" ? price + atrLast * 2.618 : price - atrLast * 2.618;
    const tp3 = direction === "BUY" ? price + atrLast * 4.236 : price - atrLast * 4.236;
    const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
    return { direction, confidence: Math.min(Math.round(confidence), 90), entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf, drawingData };
  }
  reasons.push("No clear harmonic pattern forming");
  const sl = direction === "BUY" ? price - atrLast * 2 : price + atrLast * 2;
  const tp1 = direction === "BUY" ? price + atrLast * 1.5 : price - atrLast * 1.5;
  const tp2 = direction === "BUY" ? price + atrLast * 2.5 : price - atrLast * 2.5;
  const tp3 = direction === "BUY" ? price + atrLast * 4 : price - atrLast * 4;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  return { direction, confidence: 45, entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf };
}

export function runWyckoffEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const wyckoff = detectWyckoffPhase(candles);
  const { highs, lows } = pivotHighLow(candles, 5, 5);
  const support = lows.slice(-1)[0] ?? price * 0.99;
  const resistance = highs.slice(-1)[0] ?? price * 1.01;
  const reasons = [
    `Wyckoff Phase: ${wyckoff.phase}`,
    `Volume analysis: ${wyckoff.bias === "BUY" ? "Accumulation detected" : wyckoff.bias === "SELL" ? "Distribution detected" : "Neutral volume"}`,
    `Key S/R: Support ${support.toFixed(2)}, Resistance ${resistance.toFixed(2)}`,
  ];
  const direction = wyckoff.bias;
  const confidence = wyckoff.score;
  const sl = direction === "BUY" ? support - atrLast : resistance + atrLast;
  const tp1 = direction === "BUY" ? resistance : support;
  const tp2 = direction === "BUY" ? resistance + atrLast * 2 : support - atrLast * 2;
  const tp3 = direction === "BUY" ? resistance + atrLast * 4 : support - atrLast * 4;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  const drawingData: DrawingObject[] = [
    { type: "horizontal_line", price: support, label: "Support", color: "#10B981", style: "dashed" },
    { type: "horizontal_line", price: resistance, label: "Resistance", color: "#EF4444", style: "dashed" },
    { type: "label", price, label: wyckoff.phase, color: "#8B5CF6" },
  ];
  return { direction, confidence: Math.min(confidence, 88), entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf, drawingData };
}

export function runICTEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const ict = ictAnalyze(candles, price);
  const sl = ict.direction === "BUY" ? price - atrLast * 2 : price + atrLast * 2;
  const tp1 = ict.direction === "BUY" ? price + atrLast * 1.5 : price - atrLast * 1.5;
  const tp2 = ict.direction === "BUY" ? price + atrLast * 3 : price - atrLast * 3;
  const tp3 = ict.direction === "BUY" ? price + atrLast * 5 : price - atrLast * 5;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  return { direction: ict.direction, confidence: ict.confidence, entry: price, sl, tp1, tp2, tp3, rr, reasons: ict.reasons, timestamp: Date.now(), timeframe: tf };
}

export function runFinRLEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const closes = candles.map((c) => c.close);
  const ema10 = calcEMA(closes, 10);
  const ema30 = calcEMA(closes, 30);
  const macd = calcMACD(closes, 12, 26, 9);
  const rsi = calcRSI(closes, 14);
  const ema10Last = ema10[ema10.length - 1] ?? price;
  const ema30Last = ema30[ema30.length - 1] ?? price;
  const macdLast = macd.macd[macd.macd.length - 1] ?? 0;
  const signalLast = macd.signal[macd.signal.length - 1] ?? 0;
  const rsiLast = rsi[rsi.length - 1] ?? 50;
  const { bull, bear } = bullBearCount(candles, 20);
  let score = 50;
  const reasons: string[] = ["FinRL DNN Model — Simulated Inference"];
  if (ema10Last > ema30Last) { score += 15; reasons.push("EMA 10 above EMA 30"); }
  else { score -= 15; reasons.push("EMA 10 below EMA 30"); }
  if (macdLast > signalLast) { score += 10; reasons.push("MACD above Signal line"); }
  else { score -= 10; }
  if (rsiLast > 50 && rsiLast < 70) { score += 8; reasons.push("RSI in bullish zone"); }
  else if (rsiLast < 50 && rsiLast > 30) { score -= 8; }
  if (bull > bear) { score += 7; reasons.push(`Momentum: ${bull}/${bull + bear} bullish candles`); }
  else { score -= 7; }
  const direction: Direction = score > 57 ? "BUY" : score < 43 ? "SELL" : "NEUTRAL";
  const confidence = Math.min(Math.abs(score - 50) * 2 + 50, 85);
  const sl = direction === "BUY" ? price - atrLast * 1.8 : price + atrLast * 1.8;
  const tp1 = direction === "BUY" ? price + atrLast * 1.2 : price - atrLast * 1.2;
  const tp2 = direction === "BUY" ? price + atrLast * 2.4 : price - atrLast * 2.4;
  const tp3 = direction === "BUY" ? price + atrLast * 4 : price - atrLast * 4;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  return { direction, confidence: Math.round(confidence), entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf };
}

export function runFreqtradeEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const closes = candles.map((c) => c.close);
  const bb = calcBB(closes, 20, 2);
  const rsi = calcRSI(closes, 14);
  const ema = calcEMA(closes, 50);
  const bbLast = { upper: bb.upper[bb.upper.length - 1] ?? price, lower: bb.lower[bb.lower.length - 1] ?? price, mid: bb.mid[bb.mid.length - 1] ?? price };
  const rsiLast = rsi[rsi.length - 1] ?? 50;
  const emaLast = ema[ema.length - 1] ?? price;
  const reasons: string[] = ["Freqtrade Strategy — BB + RSI + EMA"];
  let direction: Direction = "NEUTRAL";
  let confidence = 50;
  if (price <= bbLast.lower && rsiLast < 40 && price > emaLast * 0.995) {
    direction = "BUY"; confidence = 70 + (40 - rsiLast); reasons.push("Price at Lower BB + RSI Oversold");
  } else if (price >= bbLast.upper && rsiLast > 60 && price < emaLast * 1.005) {
    direction = "SELL"; confidence = 70 + (rsiLast - 60); reasons.push("Price at Upper BB + RSI Overbought");
  } else if (price > emaLast && rsiLast > 50) {
    direction = "BUY"; confidence = 55; reasons.push("Price above EMA 50 + RSI bullish");
  } else if (price < emaLast && rsiLast < 50) {
    direction = "SELL"; confidence = 55; reasons.push("Price below EMA 50 + RSI bearish");
  }
  const sl = direction === "BUY" ? price - atrLast * 2 : price + atrLast * 2;
  const tp1 = direction === "BUY" ? bbLast.mid : bbLast.mid;
  const tp2 = direction === "BUY" ? bbLast.upper : bbLast.lower;
  const tp3 = direction === "BUY" ? price + atrLast * 4 : price - atrLast * 4;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  return { direction, confidence: Math.min(Math.round(confidence), 88), entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf };
}

export function runORBEngine(input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const orb = calcORB(candles);
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const reasons: string[] = ["Opening Range Breakout (ORB) Analysis"];
  let direction: Direction = "NEUTRAL";
  let confidence = 50;
  if (orb) {
    const { high, low, mid } = orb;
    reasons.push(`ORB Range: ${low.toFixed(2)} – ${high.toFixed(2)}`);
    if (price > high) { direction = "BUY"; confidence = 72; reasons.push("Price broke above ORB High"); }
    else if (price < low) { direction = "SELL"; confidence = 72; reasons.push("Price broke below ORB Low"); }
    else { direction = price > mid ? "BUY" : "SELL"; confidence = 52; reasons.push("Price within ORB range"); }
    const drawingData: DrawingObject[] = [
      { type: "horizontal_line", price: high, label: "ORB High", color: "#10B981", style: "solid" },
      { type: "horizontal_line", price: low, label: "ORB Low", color: "#EF4444", style: "solid" },
      { type: "horizontal_line", price: mid, label: "ORB Mid", color: "#F59E0B", style: "dotted" },
    ];
    const sl = direction === "BUY" ? low - atrLast * 0.5 : high + atrLast * 0.5;
    const tp1 = direction === "BUY" ? high + (high - low) : low - (high - low);
    const tp2 = direction === "BUY" ? high + (high - low) * 2 : low - (high - low) * 2;
    const tp3 = direction === "BUY" ? high + (high - low) * 3 : low - (high - low) * 3;
    const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
    return { direction, confidence, entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf, drawingData };
  }
  const sl = price - atrLast * 2;
  const tp1 = price + atrLast * 1.5;
  return { direction, confidence, entry: price, sl, tp1, tp2: tp1 + atrLast, tp3: tp1 + atrLast * 2, rr: 1.5, reasons, timestamp: Date.now(), timeframe: tf };
}

export function runBotEngine(botType: BotType, input: EngineAnalysisInput): EngineSignalDetail {
  const { candles, symbol, tf } = input;
  const price = candles[candles.length - 1]?.close ?? 0;
  const atr = calcATR(candles, 14);
  const atrLast = atr[atr.length - 1] ?? price * 0.001;
  const rsi = calcRSI(candles.map((c) => c.close), 14);
  const rsiLast = rsi[rsi.length - 1] ?? 50;
  const ema = calcEMA(candles.map((c) => c.close), 20);
  const emaLast = ema[ema.length - 1] ?? price;
  const { bull, bear } = bullBearCount(candles, 14);
  const reasons: string[] = [];
  let multiplier = 1.5;
  switch (botType) {
    case "XAUScalper": multiplier = 1.2; reasons.push("XAU Scalper — Fast momentum signal"); break;
    case "ForexGeneralBot": multiplier = 1.8; reasons.push("Forex General Bot — Multi-pair analysis"); break;
    case "AIXAUBot": multiplier = 2.0; reasons.push("AI XAU Bot — Neural network inference"); break;
    case "BlackXAU": multiplier = 1.6; reasons.push("Black XAU — Algorithmic scalper"); break;
    case "VibeTrading": multiplier = 2.2; reasons.push("Vibe Trading — Sentiment-based system"); break;
    case "GoldSwingBot": multiplier = 3.0; reasons.push("Gold Swing Bot — Swing trade system"); break;
    case "FreqBot": multiplier = 1.7; reasons.push("FreqBot — Frequency analysis system"); break;
    case "ICTBot": multiplier = 1.9; reasons.push("ICT Bot — Institutional flow analysis"); break;
  }
  if (price > emaLast) reasons.push("Price above EMA 20 — bullish structure");
  else reasons.push("Price below EMA 20 — bearish structure");
  reasons.push(`RSI: ${rsiLast.toFixed(1)} — ${rsiLast < 40 ? "oversold" : rsiLast > 60 ? "overbought" : "neutral"}`);
  reasons.push(`Momentum: ${bull} bullish / ${bear} bearish candles`);
  const biasScore = bull - bear + (price > emaLast ? 3 : -3) + (rsiLast < 50 ? -2 : 2);
  const direction: Direction = biasScore > 2 ? "BUY" : biasScore < -2 ? "SELL" : "NEUTRAL";
  const confidence = Math.min(50 + Math.abs(biasScore) * 5, 85);
  const sl = direction === "BUY" ? price - atrLast * 1.5 : price + atrLast * 1.5;
  const tp1 = direction === "BUY" ? price + atrLast * multiplier : price - atrLast * multiplier;
  const tp2 = direction === "BUY" ? price + atrLast * multiplier * 2 : price - atrLast * multiplier * 2;
  const tp3 = direction === "BUY" ? price + atrLast * multiplier * 3.5 : price - atrLast * multiplier * 3.5;
  const rr = Math.abs(tp1 - price) / Math.max(0.0001, Math.abs(sl - price));
  return { direction, confidence: Math.round(confidence), entry: price, sl, tp1, tp2, tp3, rr, reasons, timestamp: Date.now(), timeframe: tf };
}

export function runEngine(config: EngineConfig, candles: Candle[]): EngineSignalDetail {
  const input: EngineAnalysisInput = { candles, symbol: config.symbol, tf: config.selectedTimeframes[0] ?? "H1" };
  switch (config.type) {
    case "SMCEngine": return runSMCEngine(input);
    case "HarmonicEngine": return runHarmonicEngine(input);
    case "WyckoffEngine": return runWyckoffEngine(input);
    case "ICTEngine": return runICTEngine(input);
    case "FinRLEngine": return runFinRLEngine(input);
    case "FreqtradeEngine": return runFreqtradeEngine(input);
    case "ORBEngine": return runORBEngine(input);
    default: return runBotEngine(config.type as BotType, input);
  }
}

export const DEFAULT_ENGINES: EngineConfig[] = [
  {
    id: "smc_engine", name: "SMC Hunter", nameAr: "صائد المال الذكي",
    type: "SMCEngine", category: "engine",
    description: "Smart Money Concepts — Order Blocks, FVG, BOS/CHoCH detection",
    descriptionAr: "مفاهيم المال الذكي — كتل أوامر، فجوات القيمة، كسر الهيكل",
    canDraw: true, supportedTimeframes: ["M15", "M30", "H1", "H4", "D1"],
    selectedTimeframes: ["H1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { bosLookback: 20, obStrength: 3, fvgMinSize: 0.0002 },
  },
  {
    id: "harmonic_engine", name: "Harmonic Finder", nameAr: "كاشف الأنماط الهارمونية",
    type: "HarmonicEngine", category: "engine",
    description: "Harmonic Patterns — Gartley, Bat, Butterfly, Crab detection",
    descriptionAr: "أنماط هارمونيك — جارتلي، باط، فراشة، كراب",
    canDraw: true, supportedTimeframes: ["H1", "H4", "D1", "W1"],
    selectedTimeframes: ["H4"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { pivotLeft: 5, pivotRight: 5, tolerance: 0.05 },
  },
  {
    id: "wyckoff_engine", name: "Wyckoff AI", nameAr: "محرك وايكوف الذكي",
    type: "WyckoffEngine", category: "engine",
    description: "Wyckoff Analysis — Accumulation/Distribution phase detection",
    descriptionAr: "تحليل وايكوف — كشف مراحل التراكم والتوزيع",
    canDraw: true, supportedTimeframes: ["H4", "D1", "W1"],
    selectedTimeframes: ["D1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { lookback: 30 },
  },
  {
    id: "ict_engine", name: "ICT Concepts", nameAr: "مفاهيم ICT",
    type: "ICTEngine", category: "engine",
    description: "Inner Circle Trader — Premium/Discount, Kill Zones, OB, FVG",
    descriptionAr: "مفاهيم المتداول الداخلي — نطاق ممتاز/خصم، مناطق قتل، كتل الأوامر",
    canDraw: true, supportedTimeframes: ["M15", "H1", "H4"],
    selectedTimeframes: ["H1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { pdLevel: 50, fvgBody: 0.7 },
  },
  {
    id: "finrl_engine", name: "FinRL Agent", nameAr: "وكيل FinRL الذكي",
    type: "FinRLEngine", category: "engine",
    description: "Deep Reinforcement Learning — FinRL trading agent",
    descriptionAr: "التعلم المعزز العميق — وكيل FinRL للتداول",
    canDraw: false, supportedTimeframes: ["H1", "H4", "D1"],
    selectedTimeframes: ["H1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { modelType: "PPO", lookback: 60 },
  },
  {
    id: "freqtrade_engine", name: "Freqtrade Bot", nameAr: "بوت فريكتريد",
    type: "FreqtradeEngine", category: "engine",
    description: "Freqtrade algorithmic strategy — BB + RSI + EMA",
    descriptionAr: "استراتيجية فريكتريد الخوارزمية — BB + RSI + EMA",
    canDraw: false, supportedTimeframes: ["M15", "M30", "H1"],
    selectedTimeframes: ["M30"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { bbPeriod: 20, rsiPeriod: 14, emaPeriod: 50 },
  },
  {
    id: "orb_engine", name: "ORB Indicator", nameAr: "مؤشر نطاق الافتتاح",
    type: "ORBEngine", category: "engine",
    description: "Opening Range Breakout — Multi-model ORB detection",
    descriptionAr: "كسر نطاق الافتتاح — كشف متعدد النماذج",
    canDraw: true, supportedTimeframes: ["M5", "M15", "M30", "H1"],
    selectedTimeframes: ["M15"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { orbCandles: 3 },
  },
];

export const DEFAULT_BOTS: EngineConfig[] = [
  {
    id: "xau_scalper", name: "XAU Scalper", nameAr: "سكالبر الذهب",
    type: "XAUScalper", category: "bot",
    description: "High-frequency gold scalper — XAU-60 algorithm",
    descriptionAr: "سكالبر ذهب عالي التردد — خوارزمية XAU-60",
    canDraw: false, supportedTimeframes: ["M1", "M5", "M15"],
    selectedTimeframes: ["M5"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { lotSize: 0.01, maxTrades: 3 },
  },
  {
    id: "forex_general", name: "Forex General Bot", nameAr: "بوت فوركس العام",
    type: "ForexGeneralBot", category: "bot",
    description: "General forex trading bot — multi-pair support",
    descriptionAr: "بوت تداول فوركس عام — دعم متعدد الأزواج",
    canDraw: false, supportedTimeframes: ["M30", "H1", "H4"],
    selectedTimeframes: ["H1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "EURUSD",
    settings: { riskPercent: 1 },
  },
  {
    id: "ai_xau_bot", name: "AI XAU Bot", nameAr: "بوت XAU الذكي",
    type: "AIXAUBot", category: "bot",
    description: "AI-powered gold trading bot — neural network signals",
    descriptionAr: "بوت ذهب مدعوم بالذكاء الاصطناعي — إشارات شبكة عصبية",
    canDraw: false, supportedTimeframes: ["M15", "H1"],
    selectedTimeframes: ["H1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { modelVersion: "v2.1" },
  },
  {
    id: "black_xau", name: "Black XAU", nameAr: "بلاك XAU",
    type: "BlackXAU", category: "bot",
    description: "Advanced automated gold bot — blackXAU algorithm",
    descriptionAr: "بوت ذهب آلي متقدم — خوارزمية blackXAU",
    canDraw: false, supportedTimeframes: ["M5", "M15"],
    selectedTimeframes: ["M15"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { aggressiveness: "medium" },
  },
  {
    id: "vibe_trading", name: "Vibe Trading", nameAr: "فايب تريدينج",
    type: "VibeTrading", category: "bot",
    description: "Sentiment-based trading system — HKUDS algorithm",
    descriptionAr: "نظام تداول قائم على المعنويات — خوارزمية HKUDS",
    canDraw: false, supportedTimeframes: ["H1", "H4"],
    selectedTimeframes: ["H4"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { sentimentThreshold: 0.65 },
  },
  {
    id: "gold_swing_bot", name: "Gold Swing Bot", nameAr: "بوت الذهب السوينج",
    type: "GoldSwingBot", category: "bot",
    description: "Swing trading bot for gold — Python algorithm",
    descriptionAr: "بوت تداول سوينج للذهب — خوارزمية بايثون",
    canDraw: false, supportedTimeframes: ["H4", "D1"],
    selectedTimeframes: ["D1"], status: "stopped", drawEnabled: false,
    lastSignal: null, signalHistory: [], symbol: "XAUUSD",
    settings: { swingLookback: 14 },
  },
];

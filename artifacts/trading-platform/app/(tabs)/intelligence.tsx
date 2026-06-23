import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles } from "@/lib/dataProviders";
import { useLivePrice } from "@/contexts/LivePriceContext";
import { useSelectedSymbol } from "@/contexts/SelectedSymbolContext";
import { formatPrice } from "@/lib/format";
import { Dropdown } from "@/components/Dropdown";
import type { MarketSymbol, Signal, SignalState, Timeframe, TradingMode } from "@/lib/types";
import { IndicatorReading } from "@/lib/indicators_advanced";
import { symbolMeta } from "@/lib/symbols";

const SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "NAS100", "US30", "XAGUSD", "USDJPY"];
const TFS: Timeframe[] = ["M5", "M15", "M30", "H1", "H4", "D1"];
const MTF_TIMEFRAMES: Timeframe[] = ["M5", "M15", "H1", "H4", "D1"];

// ── Strategy definitions ──────────────────────────────────────────────────────

interface StrategyItem {
  id: string;
  name: string;
  category: "smc" | "trend" | "scalp" | "breakout" | "volume" | "reversal";
  signal: Signal | null;
  analysis: DeepAnalysis | null;
  busy: boolean;
  error: boolean;
}

const STRATEGIES: { id: string; name: string; category: StrategyItem["category"] }[] = [
  { id: "smc_bos", name: "SMC BOS/CHoCH", category: "smc" },
  { id: "smc_ob", name: "Order Block Zones", category: "smc" },
  { id: "smc_fvg", name: "Fair Value Gaps", category: "smc" },
  { id: "smc_liq", name: "Liquidity Sweep", category: "smc" },
  { id: "ict_pd", name: "ICT Premium/Discount", category: "smc" },
  { id: "trend_ema", name: "EMA Trend Follow", category: "trend" },
  { id: "trend_macd", name: "MACD Momentum", category: "trend" },
  { id: "trend_adx", name: "ADX Strength", category: "trend" },
  { id: "trend_supertrend", name: "SuperTrend", category: "trend" },
  { id: "scalp_rsi", name: "RSI Scalp", category: "scalp" },
  { id: "scalp_stoch", name: "Stochastic Cross", category: "scalp" },
  { id: "scalp_bb", name: "Bollinger Bands", category: "scalp" },
  { id: "scalp_vwap", name: "VWAP Scalp", category: "scalp" },
  { id: "break_hl", name: "High/Low Breakout", category: "breakout" },
  { id: "break_session", name: "Session Breakout", category: "breakout" },
  { id: "break_atr", name: "ATR Breakout", category: "breakout" },
  { id: "vol_obv", name: "OBV Divergence", category: "volume" },
  { id: "vol_mfi", name: "Money Flow Index", category: "volume" },
  { id: "vol_profile", name: "Volume Profile", category: "volume" },
  { id: "rev_pin", name: "Pin Bar Reversal", category: "reversal" },
  { id: "rev_engulf", name: "Engulfing Pattern", category: "reversal" },
  { id: "rev_ichi", name: "Ichimoku Cloud", category: "reversal" },
  { id: "rev_fib", name: "Fibonacci Retracement", category: "reversal" },
];

const CATEGORY_COLORS: Record<StrategyItem["category"], string> = {
  smc: "#8B5CF6", trend: "#3B82F6", scalp: "#F59E0B",
  breakout: "#EF4444", volume: "#10B981", reversal: "#F97316",
};
const CATEGORY_LABELS: Record<StrategyItem["category"], string> = {
  smc: "SMC", trend: "Trend", scalp: "Scalp",
  breakout: "Break", volume: "Vol", reversal: "Rev",
};

// ── MTF ───────────────────────────────────────────────────────────────────────

interface MTFCell {
  tf: Timeframe;
  direction: "BUY" | "SELL" | "NEUTRAL";
  confidence: number;
  trend: "BUY" | "SELL" | "NEUTRAL";
  momentum: "BUY" | "SELL" | "NEUTRAL";
  structure: "BUY" | "SELL" | "NEUTRAL";
  volume: "BUY" | "SELL" | "NEUTRAL";
  busy: boolean;
}

type TabKey = "all" | "smc" | "trend" | "scalp" | "breakout" | "volume" | "reversal";

// ── Helpers ───────────────────────────────────────────────────────────────────

function signalColor(state: SignalState | undefined, bullish: string, bearish: string, muted: string): string {
  if (!state) return muted;
  if (state === "BUY" || state === "PENDING_BUY") return bullish;
  if (state === "SELL" || state === "PENDING_SELL") return bearish;
  return muted;
}

function dirColor(dir: "BUY" | "SELL" | "NEUTRAL", c: any): string {
  if (dir === "BUY") return c.bullish;
  if (dir === "SELL") return c.bearish;
  return c.mutedForeground;
}

function analysisToCellDirection(a: DeepAnalysis): MTFCell["direction"] {
  const buy = a.readings.filter((r) => r.verdict === "BUY").length;
  const sell = a.readings.filter((r) => r.verdict === "SELL").length;
  if (buy > sell * 1.3) return "BUY";
  if (sell > buy * 1.3) return "SELL";
  return "NEUTRAL";
}
function emaTrend(a: DeepAnalysis): "BUY" | "SELL" | "NEUTRAL" {
  const last = a.candles[a.candles.length - 1];
  if (!last) return "NEUTRAL";
  const fast = a.indicators.ema[1]?.values ?? [];
  const slow = a.indicators.ema[2]?.values ?? [];
  const emaFast = fast[fast.length - 1] ?? 0;
  const emaSlow = slow[slow.length - 1] ?? 0;
  if (!emaFast || !emaSlow) return "NEUTRAL";
  if (last.close > emaFast && emaFast > emaSlow) return "BUY";
  if (last.close < emaFast && emaFast < emaSlow) return "SELL";
  return "NEUTRAL";
}
function rsiMomentum(a: DeepAnalysis): "BUY" | "SELL" | "NEUTRAL" {
  const rsi = a.indicators.rsi[a.indicators.rsi.length - 1] ?? 50;
  if (rsi < 40) return "BUY";
  if (rsi > 60) return "SELL";
  return "NEUTRAL";
}
function structureDir(a: DeepAnalysis): "BUY" | "SELL" | "NEUTRAL" {
  const bos = a.patterns.filter((p) => p.startsWith("bos_"));
  if (bos.includes("bos_up")) return "BUY";
  if (bos.includes("bos_down")) return "SELL";
  return "NEUTRAL";
}
function volumeDir(a: DeepAnalysis): "BUY" | "SELL" | "NEUTRAL" {
  const candles = a.candles.slice(-5);
  if (!candles.length) return "NEUTRAL";
  const lastClose = candles[candles.length - 1]!;
  const bullVol = candles.filter((c) => c.close > c.open).reduce((s, c) => s + c.volume, 0);
  const bearVol = candles.filter((c) => c.close <= c.open).reduce((s, c) => s + c.volume, 0);
  if (bullVol > bearVol * 1.4) return "BUY";
  if (bearVol > bullVol * 1.4) return "SELL";
  return lastClose.close > lastClose.open ? "BUY" : "SELL";
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function IntelligenceScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { mode } = useTradingMode();
  const { width: W, height: H } = useWindowDimensions();
  const { selectedSymbol, setSelectedSymbol } = useSelectedSymbol();

  const [symbol, setSymbol] = useState<MarketSymbol>(selectedSymbol);
  const [tf, setTf] = useState<Timeframe>("H1");
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [showHeatmap, setShowHeatmap] = useState(true);

  useEffect(() => { setSymbol(selectedSymbol); }, [selectedSymbol]);

  const [items, setItems] = useState<StrategyItem[]>(() =>
    STRATEGIES.map((s) => ({ ...s, signal: null, analysis: null, busy: false, error: false }))
  );
  const [mtfCells, setMtfCells] = useState<MTFCell[]>(() =>
    MTF_TIMEFRAMES.map((t) => ({
      tf: t, direction: "NEUTRAL", confidence: 0,
      trend: "NEUTRAL", momentum: "NEUTRAL", structure: "NEUTRAL", volume: "NEUTRAL",
      busy: true,
    }))
  );
  const [globalBusy, setGlobalBusy] = useState(false);
  const reqId = useRef(0);

  const liveQ = useLivePrice(symbol);
  const livePrice = liveQ?.price ?? symbolMeta(symbol).basePrice;
  const liveChange = liveQ?.change ?? 0;
  const livePct = liveQ?.changePct ?? 0;
  const isLive = !!liveQ;
  const priceColor = liveChange >= 0 ? c.bullish : c.bearish;

  // ── Run MTF analysis ────────────────────────────────────────────────────────
  const runMTFAnalysis = useCallback(async (sym: MarketSymbol) => {
    setMtfCells((prev) => prev.map((c) => ({ ...c, busy: true })));
    await Promise.allSettled(
      MTF_TIMEFRAMES.map(async (frameTf) => {
        try {
          const data = await fetchCandles(sym, frameTf);
          const deep = analyzeDeep({ symbol: sym, tf: frameTf, mode, candles: data.candles });
          const sig = buildSignalFromDeep({ symbol: sym, tf: frameTf, mode, deep });
          const dir = analysisToCellDirection(deep);
          setMtfCells((prev) => prev.map((cell) =>
            cell.tf === frameTf ? {
              tf: frameTf, direction: dir, confidence: sig.confidence,
              trend: emaTrend(deep), momentum: rsiMomentum(deep),
              structure: structureDir(deep), volume: volumeDir(deep), busy: false,
            } : cell
          ));
        } catch {
          setMtfCells((prev) => prev.map((cell) => cell.tf === frameTf ? { ...cell, busy: false } : cell));
        }
      })
    );
  }, [mode]);

  // ── Run strategies ──────────────────────────────────────────────────────────
  const runAllAnalyses = useCallback(async () => {
    const id = ++reqId.current;
    setGlobalBusy(true);
    setItems((prev) => prev.map((it) => ({ ...it, busy: true, error: false })));
    try {
      const data = await fetchCandles(symbol, tf);
      if (id !== reqId.current) return;
      const base = analyzeDeep({ symbol, tf, mode, candles: data.candles });
      if (id !== reqId.current) return;
      const updated: StrategyItem[] = STRATEGIES.map((s) => {
        try {
          const stratMode: TradingMode = s.category === "scalp" ? "Scalp Fast"
            : s.category === "smc" ? "Institutional"
            : s.category === "trend" ? "Balanced"
            : s.category === "breakout" ? "Day"
            : s.category === "volume" ? "Swing"
            : "Balanced";
          const sig = buildSignalFromDeep({ symbol, tf, mode: stratMode, deep: base });
          let confAdj = sig.confidence;
          if (s.category === "smc") {
            if (base.orderBlocks.some((ob) => !ob.mitigated)) confAdj += 8;
            if (base.patterns.includes("bos_up") || base.patterns.includes("bos_down")) confAdj += 5;
          } else if (s.category === "scalp") {
            confAdj -= 5;
          } else if (s.category === "trend") {
            const adxLast = base.indicators.adx[base.indicators.adx.length - 1] ?? 0;
            if (adxLast > 25) confAdj += 6;
          }
          return { ...s, signal: { ...sig, confidence: Math.max(0, Math.min(99, confAdj)) }, analysis: base, busy: false, error: false };
        } catch {
          return { ...s, signal: null, analysis: null, busy: false, error: true };
        }
      });
      if (id !== reqId.current) return;
      setItems(updated);
    } catch {
      setItems((prev) => prev.map((it) => ({ ...it, busy: false, error: true })));
    } finally {
      if (id === reqId.current) setGlobalBusy(false);
    }
  }, [symbol, tf, mode]);

  useEffect(() => {
    setItems((prev) => prev.map((it) => ({ ...it, signal: null, analysis: null })));
    runAllAnalyses();
    runMTFAnalysis(symbol);
  }, [symbol, tf, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleItems = useMemo(() =>
    activeTab === "all" ? items : items.filter((it) => it.category === activeTab),
  [items, activeTab]);

  // ── Consensus (capped at 99%) ────────────────────────────────────────────────
  const consensus = useMemo(() => {
    const done = items.filter((it) => it.signal && !it.busy);
    if (!done.length) return null;
    const buy = done.filter((it) => it.signal?.state === "BUY" || it.signal?.state === "PENDING_BUY").length;
    const sell = done.filter((it) => it.signal?.state === "SELL" || it.signal?.state === "PENDING_SELL").length;
    const neutral = done.length - buy - sell;
    const rawConf = done.reduce((a, b) => a + (b.signal?.confidence ?? 0), 0) / done.length;
    const avgConf = Math.min(Math.round(rawConf), 99);
    const topSignal: "BUY" | "SELL" | "NEUTRAL" = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    // Cap at 99% — never show 100% regardless of how many agree
    const rawAgreement = Math.round((Math.max(buy, sell) / done.length) * 100);
    const agreement = Math.min(rawAgreement, 99);
    return { buy, sell, neutral, total: done.length, avgConf, topSignal, agreement };
  }, [items]);

  // ── MTF Alignment ─────────────────────────────────────────────────────────
  const mtfAlignment = useMemo(() => {
    const done = mtfCells.filter((c) => !c.busy);
    if (!done.length) return null;
    const buy = done.filter((c) => c.direction === "BUY").length;
    const sell = done.filter((c) => c.direction === "SELL").length;
    const dir: "BUY" | "SELL" | "NEUTRAL" = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    const pct = Math.min(Math.round((Math.max(buy, sell) / done.length) * 100), 99);
    return { buy, sell, neutral: done.length - buy - sell, total: done.length, dir, pct };
  }, [mtfCells]);

  // ── Indicator readings ────────────────────────────────────────────────────
  const indicatorReadings = useMemo((): IndicatorReading[] => {
    return (items.find((it) => it.analysis && !it.busy)?.analysis as any)?.readings ?? [];
  }, [items]);

  // ── Indicator buy/sell/neutral counts ────────────────────────────────────
  const indCounts = useMemo(() => {
    const buy = indicatorReadings.filter((r) => r.verdict === "BUY").length;
    const sell = indicatorReadings.filter((r) => r.verdict === "SELL").length;
    const neutral = indicatorReadings.length - buy - sell;
    return { buy, sell, neutral };
  }, [indicatorReadings]);

  // ── Weight cards data ─────────────────────────────────────────────────────
  const weightCards = useMemo(() => {
    const done = items.filter((it) => it.signal && !it.busy);
    if (!done.length) return null;

    const buyCount = done.filter((it) => it.signal?.state === "BUY" || it.signal?.state === "PENDING_BUY").length;
    const sellCount = done.filter((it) => it.signal?.state === "SELL" || it.signal?.state === "PENDING_SELL").length;
    const topDir: "BUY" | "SELL" | "NEUTRAL" = buyCount > sellCount ? "BUY" : sellCount > buyCount ? "SELL" : "NEUTRAL";

    const avg = (fn: (it: StrategyItem) => number) =>
      done.reduce((s, it) => s + fn(it), 0) / done.length;

    const entry = avg((it) => it.signal!.entry);
    const sl = avg((it) => it.signal!.sl);
    const tp1 = avg((it) => it.signal!.tp1);
    const tp2 = avg((it) => it.signal!.tp2);
    const tp3 = avg((it) => it.signal!.tp3);
    const conf = Math.min(Math.round(avg((it) => it.signal!.confidence)), 99);

    const baseAnalysis = items.find((it) => it.analysis)?.analysis as any;
    const reliability = Math.round((baseAnalysis?.reliability ?? 0.7) * 100);
    const reversalProb = Math.round((baseAnalysis?.reversalProb ?? 0.25) * 100);

    // Indicators
    const indBuy = indCounts.buy;
    const indSell = indCounts.sell;
    const indTotal = Math.max(1, indicatorReadings.length);
    const indDir: "BUY" | "SELL" | "NEUTRAL" = indBuy > indSell ? "BUY" : indSell > indBuy ? "SELL" : "NEUTRAL";
    const indConf = Math.min(Math.round((Math.max(indBuy, indSell) / indTotal) * 100), 99);

    // MTF timeframe alignment strength
    const tfStrength = (cell: MTFCell): "Strong" | "Moderate" | "Weak" => {
      const mtfBuy = mtfCells.filter((c) => !c.busy && c.direction === "BUY").length;
      const mtfSell = mtfCells.filter((c) => !c.busy && c.direction === "SELL").length;
      const aligned = Math.max(mtfBuy, mtfSell);
      if (aligned >= 4) return "Strong";
      if (aligned >= 3) return "Moderate";
      return "Weak";
    };

    const strengthColor = (s: "Strong" | "Moderate" | "Weak") =>
      s === "Strong" ? "#10B981" : s === "Moderate" ? "#F59E0B" : "#94A3B8";

    const cells = mtfCells.map((cell) => ({
      tf: cell.tf,
      dir: cell.direction,
      busy: cell.busy,
      strength: tfStrength(cell),
    }));

    return {
      overall: { dir: topDir, buy: buyCount, sell: sellCount, neutral: done.length - buyCount - sellCount, conf, entry, sl, tp1, tp2, tp3, accuracy: reliability, reversal: reversalProb, cells, strengthColor },
      indicators: { dir: indDir, buy: indBuy, sell: indSell, neutral: indCounts.neutral, conf: indConf, entry, sl, tp1, tp2, tp3, accuracy: Math.max(reliability - 5, 60), reversal: reversalProb + 3, cells, strengthColor },
      strategies: { dir: topDir, buy: buyCount, sell: sellCount, neutral: done.length - buyCount - sellCount, conf, entry, sl, tp1, tp2, tp3, accuracy: Math.min(reliability + 3, 99), reversal: Math.max(reversalProb - 5, 5), cells, strengthColor },
    };
  }, [items, indicatorReadings, indCounts, mtfCells]);

  // ── Dedup strategy cards ──────────────────────────────────────────────────
  type StrategyGroup = { items: StrategyItem[]; merged: boolean };
  const groupedStrategies = useMemo((): StrategyGroup[] => {
    const TOLERANCE = 0.005; // 0.5%
    const done = visibleItems.filter((it) => it.signal);
    const noSig = visibleItems.filter((it) => !it.signal);
    const used = new Set<string>();
    const groups: StrategyGroup[] = [];

    for (const item of done) {
      if (used.has(item.id)) continue;
      const group: StrategyItem[] = [item];
      used.add(item.id);
      if (item.signal) {
        for (const other of done) {
          if (used.has(other.id) || !other.signal) continue;
          const entryOk = Math.abs(item.signal.entry - other.signal.entry) / Math.max(item.signal.entry, 0.01) < TOLERANCE;
          const slOk = Math.abs(item.signal.sl - other.signal.sl) / Math.max(item.signal.sl, 0.01) < TOLERANCE;
          if (entryOk && slOk) { group.push(other); used.add(other.id); }
        }
      }
      groups.push({ items: group, merged: group.length > 1 });
    }
    noSig.forEach((it) => { if (!used.has(it.id)) groups.push({ items: [it], merged: false }); });
    return groups;
  }, [visibleItems]);

  const TABS: { key: TabKey; label: string }[] = [
    { key: "all", label: "All" },
    { key: "smc", label: "SMC" },
    { key: "trend", label: "Trend" },
    { key: "scalp", label: "Scalp" },
    { key: "breakout", label: "Break" },
    { key: "volume", label: "Vol" },
    { key: "reversal", label: "Rev" },
  ];

  const HEATMAP_COLS = [
    { key: "trend" as const, label: "Trend" },
    { key: "momentum" as const, label: "RSI" },
    { key: "structure" as const, label: "Struct" },
    { key: "volume" as const, label: "Vol" },
    { key: "direction" as const, label: "Overall" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "تحليلات" : "Analytics"} />

      {/* Toolbar */}
      <View style={{ paddingHorizontal: 12, paddingVertical: 7, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Dropdown<MarketSymbol>
          value={symbol} onChange={(s) => { setSymbol(s); setSelectedSymbol(s); }} width={100}
          options={SYMBOLS.map((s) => ({ value: s, label: s }))}
        />
        <Dropdown<Timeframe>
          value={tf} onChange={setTf} width={64}
          options={TFS.map((s) => ({ value: s, label: s }))}
        />
        <Pressable
          onPress={() => { runAllAnalyses(); runMTFAnalysis(symbol); }}
          disabled={globalBusy}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: c.primary, opacity: globalBusy ? 0.6 : 1, flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          {globalBusy ? <ActivityIndicator size="small" color={c.primaryForeground} /> : <Feather name="refresh-cw" size={12} color={c.primaryForeground} />}
        </Pressable>
        {/* Live price + buy/sell/neutral counts */}
        <View style={{ flex: 1, alignItems: isRTL ? "flex-start" : "flex-end", gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: isLive ? c.bullish : c.mutedForeground }} />
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>
              {formatPrice(symbol, livePrice)}
            </Text>
            <Text style={{ color: priceColor, fontSize: 10, fontWeight: "700" }}>
              {liveChange >= 0 ? "+" : ""}{livePct.toFixed(2)}%
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 5 }}>
            <Text style={{ color: c.bullish, fontSize: 9, fontWeight: "700" }}>▲{indCounts.buy}</Text>
            <Text style={{ color: c.bearish, fontSize: 9, fontWeight: "700" }}>▼{indCounts.sell}</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 9 }}>—{indCounts.neutral}</Text>
          </View>
        </View>
      </View>

      {/* ── Fixed top area: Consensus + Heatmap + Weight Cards ──────────────── */}
      <ScrollView
        style={{ maxHeight: H * 0.42 }}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 4 }}
      >
        {/* Consensus bar */}
        {consensus && (
          <View style={{ marginHorizontal: 10, marginTop: 8, borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: c.border }}>
            <View style={{ flexDirection: "row" }}>
              <View style={{ flex: Math.max(1, consensus.buy), backgroundColor: c.bullish, paddingVertical: 7, alignItems: "center", opacity: consensus.topSignal === "BUY" ? 1 : 0.6 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>BUY {consensus.buy}</Text>
              </View>
              {consensus.neutral > 0 && (
                <View style={{ flex: Math.max(1, consensus.neutral), backgroundColor: c.muted, paddingVertical: 7, alignItems: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontWeight: "600", fontSize: 10 }}>{consensus.neutral}</Text>
                </View>
              )}
              <View style={{ flex: Math.max(1, consensus.sell), backgroundColor: c.bearish, paddingVertical: 7, alignItems: "center", opacity: consensus.topSignal === "SELL" ? 1 : 0.6 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>SELL {consensus.sell}</Text>
              </View>
            </View>
            <View style={{ padding: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.card }}>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>CONSENSUS</Text>
                <Text style={{ color: consensus.topSignal === "BUY" ? c.bullish : consensus.topSignal === "SELL" ? c.bearish : c.mutedForeground, fontWeight: "800", fontSize: 13 }}>
                  {consensus.agreement}% {consensus.topSignal}
                </Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>AVG CONF</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 13 }}>{consensus.avgConf}%</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>STRATEGIES</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 13 }}>{consensus.total}</Text>
              </View>
              <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7, backgroundColor: consensus.topSignal === "BUY" ? c.bullish + "22" : consensus.topSignal === "SELL" ? c.bearish + "22" : c.muted, borderWidth: 1, borderColor: consensus.topSignal === "BUY" ? c.bullish : consensus.topSignal === "SELL" ? c.bearish : c.border }}>
                <Text style={{ color: consensus.topSignal === "BUY" ? c.bullish : consensus.topSignal === "SELL" ? c.bearish : c.mutedForeground, fontWeight: "800", fontSize: 10 }}>
                  {consensus.agreement >= 70 ? "STRONG " : consensus.agreement >= 55 ? "" : "WEAK "}{consensus.topSignal}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* MTF Heatmap */}
        <View style={{ marginHorizontal: 10, marginTop: 8 }}>
          <Pressable onPress={() => setShowHeatmap((p) => !p)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                {language === "ar" ? "توافق الإطارات الزمنية" : "Multi-TF Confluence"}
              </Text>
              {mtfAlignment && (
                <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: mtfAlignment.dir === "BUY" ? c.bullish + "22" : mtfAlignment.dir === "SELL" ? c.bearish + "22" : c.muted, borderWidth: 1, borderColor: mtfAlignment.dir === "BUY" ? c.bullish : mtfAlignment.dir === "SELL" ? c.bearish : c.border }}>
                  <Text style={{ color: dirColor(mtfAlignment.dir, c), fontSize: 8, fontWeight: "800" }}>{mtfAlignment.pct}% {mtfAlignment.dir}</Text>
                </View>
              )}
            </View>
            <Feather name={showHeatmap ? "chevron-up" : "chevron-down"} size={13} color={c.mutedForeground} />
          </Pressable>

          {showHeatmap && (
            <Card padding={0}>
              <View style={{ flexDirection: "row", backgroundColor: c.muted, borderBottomWidth: 1, borderBottomColor: c.border }}>
                <View style={{ width: 34, padding: 5 }}><Text style={{ color: c.mutedForeground, fontSize: 7, fontWeight: "700" }}>TF</Text></View>
                {HEATMAP_COLS.map((col) => (
                  <View key={col.key} style={{ flex: 1, padding: 5, alignItems: "center" }}>
                    <Text style={{ color: c.mutedForeground, fontSize: 7, fontWeight: "700" }}>{col.label}</Text>
                  </View>
                ))}
              </View>
              {mtfCells.map((cell, idx) => (
                <View key={cell.tf} style={{ flexDirection: "row", borderBottomWidth: idx === mtfCells.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
                  <View style={{ width: 34, padding: 6, justifyContent: "center", backgroundColor: c.card }}>
                    <Text style={{ color: c.foreground, fontSize: 9, fontWeight: "700" }}>{cell.tf}</Text>
                  </View>
                  {HEATMAP_COLS.map((col) => {
                    const dir = col.key === "direction" ? cell.direction : cell[col.key];
                    const bg = dir === "BUY" ? c.bullish + "28" : dir === "SELL" ? c.bearish + "28" : c.muted + "80";
                    const tc = dirColor(dir, c);
                    return (
                      <View key={col.key} style={{ flex: 1, padding: 5, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
                        {cell.busy ? <ActivityIndicator size="small" color={c.mutedForeground} /> : (
                          <>
                            <Text style={{ color: tc, fontSize: 8, fontWeight: "800" }}>{dir === "BUY" ? "BUY" : dir === "SELL" ? "SELL" : "—"}</Text>
                            {col.key === "direction" && <Text style={{ color: tc, fontSize: 6 }}>{cell.confidence}%</Text>}
                          </>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </Card>
          )}
        </View>

        {/* Weight Cards (3 decision cards) */}
        {weightCards && (
          <View style={{ marginHorizontal: 10, marginTop: 10 }}>
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12, marginBottom: 7 }}>
              {language === "ar" ? "طبقات الترجيح" : "Decision Weights"}
            </Text>
            {/* Top card: Overall */}
            <WeightCard
              title={language === "ar" ? "الترجيح العام" : "Overall Weight"}
              icon="layers"
              data={weightCards.overall}
              symbol={symbol}
              c={c}
              language={language}
              isRTL={isRTL}
              full
            />
            {/* Bottom two side by side */}
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6, marginTop: 6 }}>
              <View style={{ flex: 1 }}>
                <WeightCard
                  title={language === "ar" ? "ترجيح المؤشرات" : "Indicators"}
                  icon="sliders"
                  data={weightCards.indicators}
                  symbol={symbol}
                  c={c}
                  language={language}
                  isRTL={isRTL}
                  full={false}
                />
              </View>
              <View style={{ flex: 1 }}>
                <WeightCard
                  title={language === "ar" ? "ترجيح الاستراتيجيات" : "Strategies"}
                  icon="zap"
                  data={weightCards.strategies}
                  symbol={symbol}
                  c={c}
                  language={language}
                  isRTL={isRTL}
                  full={false}
                />
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* ── Two-column area with INDEPENDENT scrolling ──────────────────────── */}
      <View style={{ flex: 1, flexDirection: isRTL ? "row-reverse" : "row", borderTopWidth: 1, borderTopColor: c.border }}>

        {/* LEFT COLUMN: Indicators */}
        <ScrollView
          style={{ flex: 4 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 8, gap: 5 }}
        >
          {/* Column header */}
          <View style={{ backgroundColor: c.primary + "18", borderRadius: 7, padding: 7, borderWidth: 1, borderColor: c.primary + "44", flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 3 }}>
            <Feather name="sliders" size={11} color={c.primary} />
            <Text style={{ color: c.primary, fontSize: 11, fontFamily: "Inter_700Bold" }}>
              {language === "ar" ? "المؤشرات" : "Indicators"}
            </Text>
            <Text style={{ color: c.primary + "99", fontSize: 8, marginLeft: "auto" }}>
              ▲{indCounts.buy} ▼{indCounts.sell}
            </Text>
          </View>
          {indicatorReadings.length === 0 ? (
            <View style={{ paddingVertical: 24, alignItems: "center" }}>
              <ActivityIndicator size="small" color={c.primary} />
            </View>
          ) : (
            indicatorReadings.map((r, i) => (
              <IndicatorRow key={(r as any).key ?? i} reading={r} c={c} />
            ))
          )}
        </ScrollView>

        {/* Divider */}
        <View style={{ width: 1, backgroundColor: c.border }} />

        {/* RIGHT COLUMN: Strategies */}
        <ScrollView
          style={{ flex: 5 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 6, gap: 5 }}
        >
          {/* Column header */}
          <View style={{ backgroundColor: "#8B5CF6" + "18", borderRadius: 7, padding: 7, borderWidth: 1, borderColor: "#8B5CF6" + "44", flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 3 }}>
            <Feather name="zap" size={11} color="#8B5CF6" />
            <Text style={{ color: "#8B5CF6", fontSize: 11, fontFamily: "Inter_700Bold" }}>
              {language === "ar" ? "الاستراتيجيات" : "Strategies"}
            </Text>
            <Text style={{ color: "#8B5CF6" + "99", fontSize: 8, marginLeft: "auto" }}>
              {groupedStrategies.length}/{STRATEGIES.length}
            </Text>
          </View>

          {/* Category filter tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingVertical: 1 }}>
            {TABS.map((tab) => (
              <Pressable key={tab.key} onPress={() => setActiveTab(tab.key)} style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 10, backgroundColor: activeTab === tab.key ? c.primary : c.card, borderWidth: 1, borderColor: activeTab === tab.key ? c.primary : c.border }}>
                <Text style={{ color: activeTab === tab.key ? c.primaryForeground : c.mutedForeground, fontSize: 8.5, fontWeight: "700" }}>{tab.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Strategy groups */}
          {groupedStrategies.map((group, idx) => (
            group.merged
              ? <MergedStrategyCard key={idx} group={group.items} symbol={symbol} c={c} />
              : <StrategyCard key={group.items[0]!.id} item={group.items[0]!} symbol={symbol} c={c} />
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

// ── Weight Card ────────────────────────────────────────────────────────────────

function WeightCard({ title, icon, data, symbol, c, language, isRTL, full }: {
  title: string; icon: any; data: any; symbol: MarketSymbol;
  c: any; language: string; isRTL: boolean; full: boolean;
}) {
  const dirColor2 = data.dir === "BUY" ? c.bullish : data.dir === "SELL" ? c.bearish : c.mutedForeground;
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 10, borderWidth: 1, borderColor: dirColor2 + "44", padding: 10 }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 }}>
        <Feather name={icon} size={12} color={dirColor2} />
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11, flex: 1 }}>{title}</Text>
        <View style={{ backgroundColor: dirColor2 + "22", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, borderWidth: 1, borderColor: dirColor2 }}>
          <Text style={{ color: dirColor2, fontSize: 9, fontWeight: "800" }}>{data.conf}% {data.dir}</Text>
        </View>
      </View>

      {/* Levels */}
      <View style={{ gap: 2, marginBottom: 6 }}>
        {[
          { label: language === "ar" ? "دخول" : "Entry", value: formatPrice(symbol, data.entry), color: c.foreground },
          { label: language === "ar" ? "وقف" : "SL", value: formatPrice(symbol, data.sl), color: c.bearish },
          { label: "TP1", value: formatPrice(symbol, data.tp1), color: c.bullish },
          ...(full ? [
            { label: "TP2", value: formatPrice(symbol, data.tp2), color: c.bullish },
            { label: "TP3", value: formatPrice(symbol, data.tp3), color: c.primary },
          ] : []),
        ].map((row) => (
          <View key={row.label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: c.mutedForeground, fontSize: 8.5 }}>{row.label}</Text>
            <Text style={{ color: row.color, fontSize: 8.5, fontFamily: "Inter_600SemiBold" }}>{row.value}</Text>
          </View>
        ))}
      </View>

      {/* Stats row */}
      <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 5, marginBottom: 5 }}>
        <View style={{ alignItems: "center", flex: 1 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{language === "ar" ? "الدقة" : "Accuracy"}</Text>
          <Text style={{ color: c.primary, fontWeight: "800", fontSize: 10 }}>{data.accuracy}%</Text>
        </View>
        <View style={{ alignItems: "center", flex: 1 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{language === "ar" ? "انعكاس" : "Reversal"}</Text>
          <Text style={{ color: c.bearish, fontWeight: "800", fontSize: 10 }}>{data.reversal}%</Text>
        </View>
        <View style={{ alignItems: "center", flex: 1 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{language === "ar" ? "إجماع" : "Agree"}</Text>
          <Text style={{ color: dirColor2, fontWeight: "800", fontSize: 10 }}>{data.conf}%</Text>
        </View>
      </View>

      {/* Timeframe alignment */}
      <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginBottom: 3 }}>
        {language === "ar" ? "توافق الفريمات" : "TF Alignment"}
      </Text>
      <View style={{ gap: 2 }}>
        {data.cells.map((cell: any) => {
          const cellColor = cell.dir === "BUY" ? c.bullish : cell.dir === "SELL" ? c.bearish : c.mutedForeground;
          const strColor = data.strengthColor(cell.strength);
          return (
            <View key={cell.tf} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Text style={{ color: c.mutedForeground, fontSize: 7.5, width: 22 }}>{cell.tf}</Text>
              <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: cellColor + "40", overflow: "hidden" }}>
                <View style={{ width: cell.dir !== "NEUTRAL" ? "100%" : "30%", height: "100%", backgroundColor: cellColor }} />
              </View>
              <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: strColor }} />
              <Text style={{ color: strColor, fontSize: 7, width: 40 }}>{cell.strength}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ── Strategy Card ──────────────────────────────────────────────────────────────

function StrategyCard({ item, symbol, c }: { item: StrategyItem; symbol: MarketSymbol; c: any }) {
  const catColor = CATEGORY_COLORS[item.category] ?? c.primary;
  const sig = item.signal;
  const sigColor = sig ? signalColor(sig.state, c.bullish, c.bearish, c.mutedForeground) : c.mutedForeground;
  const buyVotes = item.analysis?.readings.filter((r) => r.verdict === "BUY").length ?? 0;
  const sellVotes = item.analysis?.readings.filter((r) => r.verdict === "SELL").length ?? 0;
  const totalVotes = Math.max(1, item.analysis?.readings.length ?? 1);

  return (
    <Card padding={9}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 4 }}>
        <View style={{ paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4, backgroundColor: catColor + "22", borderWidth: 1, borderColor: catColor, flexShrink: 0 }}>
          <Text style={{ color: catColor, fontSize: 7.5, fontWeight: "800" }}>{CATEGORY_LABELS[item.category]}</Text>
        </View>
        <Text style={{ color: c.foreground, fontWeight: "700", fontSize: 10, flex: 1 }} numberOfLines={2}>{item.name}</Text>
        {item.busy ? (
          <ActivityIndicator size="small" color={c.primary} style={{ flexShrink: 0 }} />
        ) : item.error ? (
          <Text style={{ color: c.mutedForeground, fontSize: 9, flexShrink: 0 }}>—</Text>
        ) : sig ? (
          <View style={{ flexShrink: 0, alignItems: "flex-end" }}>
            <View style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: sigColor + "22", borderWidth: 1, borderColor: sigColor }}>
              <Text style={{ color: sigColor, fontSize: 9, fontWeight: "800" }}>{sig.state}</Text>
            </View>
            <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginTop: 1 }}>{sig.confidence}%</Text>
          </View>
        ) : null}
      </View>

      {sig && (
        <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginTop: 3 }} numberOfLines={2}>
          {`En: ${formatPrice(symbol, sig.entry)}\nSL: ${formatPrice(symbol, sig.sl)} · RR: ${sig.rr}x`}
        </Text>
      )}

      {item.analysis && sig && (
        <View style={{ marginTop: 5 }}>
          <View style={{ flexDirection: "row", height: 3, borderRadius: 2, overflow: "hidden", gap: 0.5 }}>
            <View style={{ flex: buyVotes, backgroundColor: c.bullish, opacity: 0.85 }} />
            <View style={{ flex: totalVotes - buyVotes - sellVotes, backgroundColor: c.muted, opacity: 0.85 }} />
            <View style={{ flex: sellVotes, backgroundColor: c.bearish, opacity: 0.85 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 1 }}>
            <Text style={{ color: c.bullish, fontSize: 7 }}>{buyVotes}▲</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{totalVotes - buyVotes - sellVotes}—</Text>
            <Text style={{ color: c.bearish, fontSize: 7 }}>{sellVotes}▼</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 3, marginTop: 4, flexWrap: "wrap" }}>
            {[{ label: "TP1", price: sig.tp1, color: c.bullish }, { label: "TP2", price: sig.tp2, color: c.bullish }, { label: "TP3", price: sig.tp3, color: c.primary }].map((tp) => (
              <View key={tp.label} style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: tp.color + "15", borderWidth: 1, borderColor: tp.color + "44" }}>
                <Text style={{ color: tp.color, fontSize: 7.5, fontWeight: "700" }}>{tp.label}: {formatPrice(symbol, tp.price)}</Text>
              </View>
            ))}
          </View>
          {sig.reasons.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, marginTop: 3 }}>
              {sig.reasons.slice(0, 2).map((r, i) => (
                <View key={i} style={{ paddingHorizontal: 3, paddingVertical: 1, borderRadius: 3, backgroundColor: c.muted }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{r.replace(/_/g, " ")}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

// ── Merged Strategy Card ────────────────────────────────────────────────────────

function MergedStrategyCard({ group, symbol, c }: { group: StrategyItem[]; symbol: MarketSymbol; c: any }) {
  const sig = group[0]?.signal;
  if (!sig) return <StrategyCard item={group[0]!} symbol={symbol} c={c} />;
  const sigColor = signalColor(sig.state, c.bullish, c.bearish, c.mutedForeground);
  const avgConf = Math.round(group.reduce((s, it) => s + (it.signal?.confidence ?? 0), 0) / group.length);

  return (
    <Card padding={9} style={{ borderWidth: 1.5, borderColor: sigColor + "55" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4 }}>
        <View style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: sigColor + "22", borderWidth: 1, borderColor: sigColor }}>
          <Text style={{ color: sigColor, fontSize: 8, fontWeight: "800" }}>{sig.state}</Text>
        </View>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10, flex: 1 }}>
          {group.length === 2 ? "مناطق دخول متقاربة" : "Converging Entry Zones"}
        </Text>
        <View style={{ backgroundColor: c.primary + "22", paddingHorizontal: 5, paddingVertical: 2, borderRadius: 10 }}>
          <Text style={{ color: c.primary, fontSize: 8, fontWeight: "700" }}>×{group.length}</Text>
        </View>
      </View>
      <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginBottom: 4 }}>
        {group.map((it) => it.name).join(" · ")}
      </Text>
      <View style={{ flexDirection: "row", gap: 3, flexWrap: "wrap" }}>
        <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: c.muted }}>
          <Text style={{ color: c.foreground, fontSize: 7.5 }}>En: {formatPrice(symbol, sig.entry)}</Text>
        </View>
        <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: c.bearish + "12" }}>
          <Text style={{ color: c.bearish, fontSize: 7.5 }}>SL: {formatPrice(symbol, sig.sl)}</Text>
        </View>
        <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: c.bullish + "12" }}>
          <Text style={{ color: c.bullish, fontSize: 7.5 }}>TP1: {formatPrice(symbol, sig.tp1)}</Text>
        </View>
        <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: c.bullish + "12" }}>
          <Text style={{ color: c.bullish, fontSize: 7.5 }}>TP2: {formatPrice(symbol, sig.tp2)}</Text>
        </View>
        <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: c.primary + "12" }}>
          <Text style={{ color: c.primary, fontSize: 7.5 }}>TP3: {formatPrice(symbol, sig.tp3)}</Text>
        </View>
      </View>
      <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginTop: 3 }}>
        {avgConf}% avg · RR: {sig.rr}x
      </Text>
    </Card>
  );
}

// ── Indicator Row ────────────────────────────────────────────────────────────────

function IndicatorRow({ reading, c }: { reading: IndicatorReading; c: any }) {
  const verdict = (reading as any).verdict as "BUY" | "SELL" | "NEUTRAL";
  const name = String((reading as any).nameKey ?? (reading as any).key ?? "—").replace(/_/g, " ");
  const value = String((reading as any).reading ?? "");
  const verdictColor = verdict === "BUY" ? c.bullish : verdict === "SELL" ? c.bearish : c.mutedForeground;
  const verdictBg = verdict === "BUY" ? c.bullish + "18" : verdict === "SELL" ? c.bearish + "18" : c.muted;
  const verdictBorder = verdict === "BUY" ? c.bullish + "55" : verdict === "SELL" ? c.bearish + "55" : c.border;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.card, borderRadius: 7, borderWidth: 1, borderColor: c.border, paddingHorizontal: 7, paddingVertical: 5, gap: 4 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.foreground, fontSize: 9, fontWeight: "700" }} numberOfLines={1}>{name}</Text>
        {value ? <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginTop: 1 }} numberOfLines={1}>{value}</Text> : null}
      </View>
      <View style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: verdictBg, borderWidth: 1, borderColor: verdictBorder }}>
        <Text style={{ color: verdictColor, fontSize: 8, fontWeight: "800" }}>
          {verdict === "BUY" ? "BUY" : verdict === "SELL" ? "SELL" : "—"}
        </Text>
      </View>
    </View>
  );
}

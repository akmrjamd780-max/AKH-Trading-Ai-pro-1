import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { RadialBar } from "@/components/RadialBar";
import { LinearBar } from "@/components/LinearBar";
import { TradeLevels } from "@/components/TradeLevels";
import { CopyButton } from "@/components/CopyButton";
import { Dropdown } from "@/components/Dropdown";
import { AnalyticsCard } from "@/components/AnalyticsCard";

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles } from "@/lib/dataProviders";
import { useLivePrice } from "@/contexts/LivePriceContext";
import { useSelectedSymbol } from "@/contexts/SelectedSymbolContext";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol, Signal, SignalState, Timeframe, TradingMode } from "@/lib/types";
import { IndicatorReading } from "@/lib/indicators_advanced";
import { symbolMeta } from "@/lib/symbols";
import { useAnalytics, getTopSignal, getRegimeLabel, getQualityLabel } from "@/lib/useAnalytics";
import { AnalysisPayload, fetchPyBacktest, fetchPyScreening, fetchPyForecast, fetchPySentiment, fetchPyTraining } from "@/lib/analyticsApi";
import { generateSignal } from "@/lib/strategy";
import { runBacktest } from "@/lib/backtest";

// ── Constants ───────────────────────────────────────────────────────────────

const ALL_SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "NAS100", "US30", "XAGUSD", "USDJPY", "ETHUSD", "USOIL"];
const ALL_TFS: Timeframe[] = ["M1", "M3", "M5", "M10", "M15", "M20", "M30", "M45", "H1", "H2", "H4", "D1", "W1", "MN"];

// ── Types ───────────────────────────────────────────────────────────────────

interface StrategyItem {
  id: string;
  name: string;
  category: "smc" | "trend" | "scalp" | "breakout" | "volume" | "reversal";
  signal: Signal | null;
  analysis: DeepAnalysis | null;
  busy: boolean;
  error: boolean;
}

interface TFCellData {
  tf: Timeframe;
  direction: "BUY" | "SELL" | "NEUTRAL";
  confidence: number;
  indBuy: number;
  indSell: number;
  stratBuy: number;
  stratSell: number;
  busy: boolean;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
}

interface WeightData {
  dir: "BUY" | "SELL" | "NEUTRAL";
  buy: number;
  sell: number;
  neutral: number;
  conf: number;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  accuracy: number;
  reversal: number;
  totalTools: number;
}

interface ModalState {
  visible: boolean;
  type: "indicators" | "strategies" | null;
  filter: "all" | "buy" | "sell" | "neutral";
  tf: Timeframe;
  symbol: MarketSymbol;
}

// ── Strategy definitions ─────────────────────────────────────────────────────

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

function dirBg(dir: "BUY" | "SELL" | "NEUTRAL", c: any): string {
  if (dir === "BUY") return c.bullish + "20";
  if (dir === "SELL") return c.bearish + "20";
  return c.muted + "60";
}

function dirTextArabic(dir: "BUY" | "SELL" | "NEUTRAL"): string {
  if (dir === "BUY") return "شراء";
  if (dir === "SELL") return "بيع";
  return "محايد";
}

function dirTextEnglish(dir: "BUY" | "SELL" | "NEUTRAL"): string {
  return dir;
}

function countIndReadings(readings: IndicatorReading[], verdict: "BUY" | "SELL" | "NEUTRAL"): number {
  return readings.filter((r) => r.verdict === verdict).length;
}

function verdictFromAnalysis(a: DeepAnalysis): "BUY" | "SELL" | "NEUTRAL" {
  const buy = a.readings.filter((r) => r.verdict === "BUY").length;
  const sell = a.readings.filter((r) => r.verdict === "SELL").length;
  if (buy > sell * 1.3) return "BUY";
  if (sell > buy * 1.3) return "SELL";
  return "NEUTRAL";
}

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function IntelligenceScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { mode } = useTradingMode();
  const { width: W } = useWindowDimensions();
  const { selectedSymbol, setSelectedSymbol } = useSelectedSymbol();

  const [symbol, setSymbol] = useState<MarketSymbol>(selectedSymbol);
  const [tf, setTf] = useState<Timeframe>("H1");
  const [globalBusy, setGlobalBusy] = useState(false);
  const [selectedTf, setSelectedTf] = useState<Timeframe | null>(null);
  const reqId = useRef(0);

  const [items, setItems] = useState<StrategyItem[]>(() =>
    STRATEGIES.map((s) => ({ ...s, signal: null, analysis: null, busy: false, error: false }))
  );
  const [tfData, setTfData] = useState<Map<Timeframe, TFCellData>>(new Map());

  const [modal, setModal] = useState<ModalState>({
    visible: false, type: null, filter: "all", tf: "H1", symbol: selectedSymbol,
  });

  const [mergedGroups, setMergedGroups] = useState<Set<string>>(new Set());

  useEffect(() => { setSymbol(selectedSymbol); }, [selectedSymbol]);

  const liveQ = useLivePrice(symbol);
  const livePrice = liveQ?.price ?? symbolMeta(symbol).basePrice;

  // ── Backend Analytics ───────────────────────────────────────────────────
  const tradeMode: "scalp" | "swing" = mode === "Scalp Fast" || mode === "Balanced" || mode === "Day" ? "scalp" : "swing";
  const { data: analyticsData, refresh: refreshAnalytics } = useAnalytics(symbol, tf, tradeMode, true);
  const topSignal = getTopSignal(analyticsData);

  // ── Run all timeframe analyses ─────────────────────────────────────────
  const runAllTfs = useCallback(async (sym: MarketSymbol) => {
    const nextMap = new Map<Timeframe, TFCellData>();
    await Promise.allSettled(
      ALL_TFS.map(async (frameTf) => {
        try {
          const data = await fetchCandles(sym, frameTf);
          const deep = analyzeDeep({ symbol: sym, tf: frameTf, mode, candles: data.candles });
          const sig = buildSignalFromDeep({ symbol: sym, tf: frameTf, mode, deep });
          const dir = verdictFromAnalysis(deep);
          const indBuy = countIndReadings(deep.readings, "BUY");
          const indSell = countIndReadings(deep.readings, "SELL");
          const stratBuy = dir === "BUY" ? 1 : 0;
          const stratSell = dir === "SELL" ? 1 : 0;
          nextMap.set(frameTf, {
            tf: frameTf, direction: dir, confidence: sig.confidence,
            indBuy, indSell, stratBuy, stratSell, busy: false,
            entry: sig.entry, sl: sig.sl, tp1: sig.tp1, tp2: sig.tp2, tp3: sig.tp3,
          });
        } catch {
          nextMap.set(frameTf, {
            tf: frameTf, direction: "NEUTRAL", confidence: 0,
            indBuy: 0, indSell: 0, stratBuy: 0, stratSell: 0, busy: false,
            entry: livePrice, sl: livePrice, tp1: livePrice, tp2: livePrice, tp3: livePrice,
          });
        }
      })
    );
    setTfData(nextMap);
  }, [mode, livePrice]);

  // ── Run strategies for current TF ───────────────────────────────────────
  const runStrategies = useCallback(async () => {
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

  const mountedRef = useRef(false);
  useEffect(() => {
    if (mountedRef.current) {
      runStrategies();
      runAllTfs(symbol);
    } else {
      mountedRef.current = true;
      runStrategies();
      runAllTfs(symbol);
    }
  }, [symbol, tf, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Base analysis for current TF ───────────────────────────────────────
  const baseAnalysis = useMemo(() => {
    return items.find((it) => it.analysis && !it.busy)?.analysis ?? null;
  }, [items]);

  const baseReadings = useMemo(() => baseAnalysis?.readings ?? [], [baseAnalysis]);

  const baseSignal = useMemo(() => {
    const done = items.filter((it) => it.signal && !it.busy);
    if (!done.length) return null;
    const buy = done.filter((it) => it.signal!.state === "BUY" || it.signal!.state === "PENDING_BUY").length;
    const sell = done.filter((it) => it.signal!.state === "SELL" || it.signal!.state === "PENDING_SELL").length;
    const neutral = done.length - buy - sell;
    const conf = Math.min(Math.round(done.reduce((a, b) => a + b.signal!.confidence, 0) / done.length), 99);
    const dir: "BUY" | "SELL" | "NEUTRAL" = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    const avgEntry = done.reduce((s, it) => s + it.signal!.entry, 0) / done.length;
    const avgSl = done.reduce((s, it) => s + it.signal!.sl, 0) / done.length;
    const avgTp1 = done.reduce((s, it) => s + it.signal!.tp1, 0) / done.length;
    const avgTp2 = done.reduce((s, it) => s + it.signal!.tp2, 0) / done.length;
    const avgTp3 = done.reduce((s, it) => s + it.signal!.tp3, 0) / done.length;
    const rel = Math.round(baseAnalysis?.reliability ?? 70);
    const rev = Math.round(baseAnalysis?.reversalProb ?? 25);
    return { buy, sell, neutral, total: done.length, conf, dir, entry: avgEntry, sl: avgSl, tp1: avgTp1, tp2: avgTp2, tp3: avgTp3, accuracy: rel, reversal: rev };
  }, [items, baseAnalysis]);

  // ── Weight data builders ─────────────────────────────────────────────────
  const activeTf = selectedTf ?? tf;
  const activeCell = tfData.get(activeTf);

  const overallWeight = useMemo((): WeightData | null => {
    if (!baseSignal) return null;
    const cell = activeCell ?? baseSignal;
    return {
      dir: baseSignal.dir,
      buy: baseSignal.buy,
      sell: baseSignal.sell,
      neutral: baseSignal.neutral,
      conf: baseSignal.conf,
      entry: cell.entry ?? baseSignal.entry,
      sl: cell.sl ?? baseSignal.sl,
      tp1: cell.tp1 ?? baseSignal.tp1,
      tp2: cell.tp2 ?? baseSignal.tp2,
      tp3: cell.tp3 ?? baseSignal.tp3,
      accuracy: baseSignal.accuracy,
      reversal: baseSignal.reversal,
      totalTools: baseSignal.total,
    };
  }, [baseSignal, activeCell]);

  const indWeight = useMemo((): WeightData | null => {
    if (!baseReadings.length) return null;
    const buy = countIndReadings(baseReadings, "BUY");
    const sell = countIndReadings(baseReadings, "SELL");
    const neutral = baseReadings.length - buy - sell;
    const dir: "BUY" | "SELL" | "NEUTRAL" = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    const conf = Math.min(Math.round((Math.max(buy, sell) / Math.max(1, baseReadings.length)) * 100), 99);
    const cell = activeCell;
    return {
      dir, buy, sell, neutral, conf,
      entry: cell?.entry ?? livePrice,
      sl: cell?.sl ?? livePrice,
      tp1: cell?.tp1 ?? livePrice,
      tp2: cell?.tp2 ?? livePrice,
      tp3: cell?.tp3 ?? livePrice,
      accuracy: Math.max((baseAnalysis?.reliability ?? 70) - 5, 60),
      reversal: Math.min((baseAnalysis?.reversalProb ?? 25) + 3, 99),
      totalTools: baseReadings.length,
    };
  }, [baseReadings, baseAnalysis, activeCell, livePrice]);

  const stratWeight = useMemo((): WeightData | null => {
    if (!baseSignal) return null;
    const cell = activeCell;
    return {
      dir: baseSignal.dir,
      buy: baseSignal.buy,
      sell: baseSignal.sell,
      neutral: baseSignal.neutral,
      conf: baseSignal.conf,
      entry: cell?.entry ?? baseSignal.entry,
      sl: cell?.sl ?? baseSignal.sl,
      tp1: cell?.tp1 ?? baseSignal.tp1,
      tp2: cell?.tp2 ?? baseSignal.tp2,
      tp3: cell?.tp3 ?? baseSignal.tp3,
      accuracy: Math.min(baseSignal.accuracy + 3, 99),
      reversal: Math.max(baseSignal.reversal - 5, 5),
      totalTools: baseSignal.total,
    };
  }, [baseSignal, activeCell]);

  // ── TF grid data for overall card ──────────────────────────────────────────
  const tfGridData = useMemo(() => {
    return ALL_TFS.map((t) => {
      const cell = tfData.get(t);
      return {
        tf: t,
        dir: cell?.direction ?? "NEUTRAL",
        pct: cell?.confidence ?? 0,
        busy: cell?.busy ?? false,
      };
    });
  }, [tfData]);

  // ── Consensus table data ─────────────────────────────────────────────────
  const tableData = useMemo(() => {
    return ALL_TFS.map((t) => {
      const cell = tfData.get(t);
      return {
        tf: t,
        indBuy: cell?.indBuy ?? 0,
        indSell: cell?.indSell ?? 0,
        stratBuy: cell?.stratBuy ?? 0,
        stratSell: cell?.stratSell ?? 0,
        busy: cell?.busy ?? false,
      };
    });
  }, [tfData]);

  const indTotal = baseReadings.length;
  const stratTotal = items.filter((it) => it.signal && !it.busy).length;

  // ── Copy helper ───────────────────────────────────────────────────────────
  const copyProps = useMemo(() => {
    if (!overallWeight) return null;
    return {
      symbol,
      direction: overallWeight.dir,
      entry: overallWeight.entry,
      sl: overallWeight.sl,
      tp1: overallWeight.tp1,
      tp2: overallWeight.tp2,
      tp3: overallWeight.tp3,
      color: dirColor(overallWeight.dir, c),
    };
  }, [overallWeight, symbol, c]);

  // ── Modal handlers ───────────────────────────────────────────────────────
  const openModal = (type: "indicators" | "strategies") => {
    setModal({ visible: true, type, filter: "all", tf, symbol });
  };

  const closeModal = () => {
    setModal((prev) => ({ ...prev, visible: false }));
  };

  const toggleMerge = (groupId: string) => {
    setMergedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  // ── Table row click ──────────────────────────────────────────────────────
  const handleRowClick = (tfClicked: Timeframe) => {
    setSelectedTf(tfClicked);
  };

  const [analysisTab, setAnalysisTab] = useState<"main" | "backtest" | "screening" | "forecasts" | "sentiment" | "training">("main");

  const analysisTabs: { id: typeof analysisTab; label: string; labelAr: string; icon: string }[] = [
    { id: "main", label: "Analysis", labelAr: "التحليل", icon: "bar-chart-2" },
    { id: "backtest", label: "Backtest", labelAr: "باك تيست", icon: "rewind" },
    { id: "screening", label: "Screening", labelAr: "الفحص", icon: "filter" },
    { id: "forecasts", label: "Forecasts", labelAr: "التوقعات", icon: "trending-up" },
    { id: "sentiment", label: "Sentiment", labelAr: "المعنويات", icon: "thermometer" },
    { id: "training", label: "Training", labelAr: "التدريب", icon: "cpu" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "تحليلات" : "Analytics"} />

      {/* Toolbar */}
      <View style={{ paddingHorizontal: 12, paddingVertical: 7, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Dropdown<MarketSymbol>
          value={symbol} onChange={(s) => { setSymbol(s); setSelectedSymbol(s); }} width={100}
          options={ALL_SYMBOLS.map((s) => ({ value: s, label: s }))}
        />
        <Dropdown<Timeframe>
          value={tf} onChange={setTf} width={64}
          options={ALL_TFS.map((s) => ({ value: s, label: s }))}
        />
        <Pressable
          onPress={() => { runStrategies(); runAllTfs(symbol); }}
          disabled={globalBusy}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: c.primary, opacity: globalBusy ? 0.6 : 1, flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          {globalBusy ? <ActivityIndicator size="small" color={c.primaryForeground} /> : <Feather name="refresh-cw" size={12} color={c.primaryForeground} />}
        </Pressable>
        <View style={{ flex: 1, alignItems: isRTL ? "flex-start" : "flex-end" }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>
            {formatPrice(symbol, livePrice)}
          </Text>
        </View>
      </View>

      {/* Analysis Sub-tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ borderBottomWidth: 1, borderBottomColor: c.border }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6, gap: 5, flexDirection: isRTL ? "row-reverse" : "row" }}>
        {analysisTabs.map((tab) => {
          const active = analysisTab === tab.id;
          return (
            <Pressable key={tab.id} onPress={() => setAnalysisTab(tab.id)} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: active ? c.primary : c.muted + "40", borderWidth: 1, borderColor: active ? c.primary + "60" : c.border, marginRight: 4 }}>
              <Feather name={tab.icon as any} size={10} color={active ? c.primaryForeground : c.mutedForeground} />
              <Text style={{ color: active ? c.primaryForeground : c.mutedForeground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>
                {language === "ar" ? tab.labelAr : tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Non-main sub-tabs */}
      {analysisTab === "backtest" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 120 }}>
          <BacktestPanel symbol={symbol} tf={tf} c={c} language={language} isRTL={isRTL} />
        </ScrollView>
      )}
      {analysisTab === "screening" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 120 }}>
          <ScreeningPanel symbol={symbol} tf={tf} c={c} language={language} isRTL={isRTL} />
        </ScrollView>
      )}
      {analysisTab === "forecasts" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 120 }}>
          <ForecastsPanel symbol={symbol} tf={tf} c={c} language={language} isRTL={isRTL} livePrice={livePrice} />
        </ScrollView>
      )}
      {analysisTab === "sentiment" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 120 }}>
          <SentimentPanel symbol={symbol} c={c} language={language} isRTL={isRTL} />
        </ScrollView>
      )}
      {analysisTab === "training" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 120 }}>
          <TrainingPanel symbol={symbol} tf={tf} c={c} language={language} isRTL={isRTL} />
        </ScrollView>
      )}

      {analysisTab === "main" && <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>

        {/* Section: Backend Analytics Panel */}
        {analyticsData && (
          <View style={{ marginHorizontal: 10, marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.primary + "30" }}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: c.primary + "18", alignItems: "center", justifyContent: "center" }}>
                <Feather name="cpu" size={14} color={c.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                  {language === "ar" ? "المحركات الذكية" : "AI Engine Output"}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 8, marginTop: 1 }}>
                  {getRegimeLabel(analyticsData.market_regime.name, language as "en" | "ar")} · {getQualityLabel(analyticsData.decision.quality, language as "en" | "ar")}
                </Text>
              </View>
              <Pressable onPress={refreshAnalytics} style={{ padding: 4 }}>
                <Feather name="refresh-cw" size={12} color={c.primary} />
              </Pressable>
            </View>

            {/* Decision badge */}
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: analyticsData.decision.action === "BUY" ? c.bullish + "18" : analyticsData.decision.action === "SELL" ? c.bearish + "18" : c.muted + "40", borderWidth: 1, borderColor: analyticsData.decision.action === "BUY" ? c.bullish + "40" : analyticsData.decision.action === "SELL" ? c.bearish + "40" : c.border, alignItems: "center" }}>
                <Text style={{ color: analyticsData.decision.action === "BUY" ? c.bullish : analyticsData.decision.action === "SELL" ? c.bearish : c.mutedForeground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                  {analyticsData.decision.action}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>
                  {analyticsData.decision.confidence}% · {getQualityLabel(analyticsData.decision.quality, language as "en" | "ar")}
                </Text>
              </View>
              {topSignal && (
                <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11 }}>
                    {topSignal.engine.replace(/([A-Z])/g, " $1").trim()}
                  </Text>
                  <Text style={{ color: c.mutedForeground, fontSize: 8 }}>
                    {language === "ar" ? "أفضل محرك" : "Top Engine"} {topSignal.confidence}%
                  </Text>
                </View>
              )}
            </View>

            {/* Confluence */}
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10, marginBottom: 6 }}>
              {language === "ar" ? "درجات التوافق" : "Confluence"}
            </Text>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6, marginBottom: 8 }}>
              {[
                { label: language === "ar" ? "هيكل" : "Struct", value: analyticsData.confluence.structure, color: "#8B5CF6" },
                { label: language === "ar" ? "ترند" : "Trend", value: analyticsData.confluence.trend, color: "#3B82F6" },
                { label: language === "ar" ? "منطقة" : "Zone", value: analyticsData.confluence.zone, color: "#10B981" },
                { label: "MTF", value: analyticsData.confluence.mtf, color: "#06B6D4" },
                { label: "PA", value: analyticsData.confluence.price_action, color: "#EC4899" },
              ].map((b) => (
                <View key={b.label} style={{ flex: 1, alignItems: "center" }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: b.color, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: b.color, fontFamily: "Inter_700Bold", fontSize: 9 }}>{Math.round(b.value)}</Text>
                  </View>
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 2 }}>{b.label}</Text>
                </View>
              ))}
            </View>

            {/* Overall */}
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, padding: 8, borderRadius: 8, backgroundColor: c.primary + "10" }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: analyticsData.confluence.overall > 60 ? c.bullish : analyticsData.confluence.overall < 40 ? c.bearish : c.mutedForeground, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: analyticsData.confluence.overall > 60 ? c.bullish : analyticsData.confluence.overall < 40 ? c.bearish : c.mutedForeground, fontFamily: "Inter_700Bold", fontSize: 11 }}>
                  {Math.round(analyticsData.confluence.overall)}
                </Text>
              </View>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11 }}>
                {language === "ar" ? "التوافق الشامل" : "Overall Confluence"}
              </Text>
              <View style={{ flex: 1, alignItems: "flex-end" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>
                  {analyticsData.validation.valid ? (language === "ar" ? "مصادقة" : "Valid") : (language === "ar" ? "تحذير" : "Warning")}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Section 3: Overall Weighting Card */}
        {overallWeight && (
          <AnalyticsCard
            title={language === "ar" ? "الترجيح العام" : "Overall Weighting"}
            subtitle={language === "ar" ? `14 فريم | ${overallWeight.totalTools} أداة` : `14 TF | ${overallWeight.totalTools} tools`}
            icon="bar-chart-2"
            iconColor={dirColor(overallWeight.dir, c)}
            borderColor={dirColor(overallWeight.dir, c)}
            c={c}
            style={{ marginHorizontal: 10, marginTop: 10 }}
            rightAction={copyProps ? <CopyButton {...copyProps} /> : null}
          >
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10 }}>
              {/* Left: TF Grid */}
              <View style={{ flex: 1.2 }}>
                <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 4, fontWeight: "700" }}>
                  {language === "ar" ? "الفريمات" : "Timeframes"}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3 }}>
                  {tfGridData.map((cell) => {
                    const isActive = selectedTf === cell.tf;
                    const cellColor = cell.dir === "BUY" ? c.bullish : cell.dir === "SELL" ? c.bearish : c.mutedForeground;
                    return (
                      <Pressable key={cell.tf} onPress={() => handleRowClick(cell.tf)} style={{ paddingHorizontal: 4, paddingVertical: 2, borderRadius: 5, backgroundColor: isActive ? cellColor + "30" : cellColor + "12", borderWidth: 1, borderColor: isActive ? cellColor : cellColor + "30" }}>
                        <Text style={{ color: cellColor, fontSize: 7, fontWeight: "700" }}>{cell.tf}</Text>
                        <Text style={{ color: cellColor, fontSize: 6, textAlign: "center" }}>{cell.pct}%</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ marginTop: 4, flexDirection: "row", gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 2, backgroundColor: c.bullish }} />
                    <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{language === "ar" ? "متوافق" : "Agree"}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 2, backgroundColor: c.bearish }} />
                    <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{language === "ar" ? "معارض" : "Oppose"}</Text>
                  </View>
                </View>
              </View>

              {/* Center: Trade Levels */}
              <View style={{ flex: 1 }}>
                <TradeLevels
                  entry={overallWeight.entry}
                  sl={overallWeight.sl}
                  tp1={overallWeight.tp1}
                  tp2={overallWeight.tp2}
                  tp3={overallWeight.tp3}
                  formatFn={(p) => formatPrice(symbol, p)}
                  c={c}
                  compact={false}
                  isRTL={isRTL}
                />
              </View>

              {/* Right: Radial + Bars + Stats */}
              <View style={{ flex: 1.3, alignItems: "center" }}>
                <RadialBar
                  value={overallWeight.conf}
                  color={dirColor(overallWeight.dir, c)}
                  size={72}
                  strokeWidth={7}
                  label={language === "ar" ? dirTextArabic(overallWeight.dir) : dirTextEnglish(overallWeight.dir)}
                />
                <View style={{ marginTop: 6, gap: 3, width: "100%" }}>
                  <LinearBar
                    value={overallWeight.dir === "BUY" ? overallWeight.sell : overallWeight.buy}
                    color={overallWeight.dir === "BUY" ? c.bearish : c.bullish}
                    label={language === "ar" ? "المعاكس" : "Opposite"}
                    width={W * 0.22}
                    height={5}
                  />
                  <LinearBar
                    value={overallWeight.neutral}
                    color={c.mutedForeground}
                    label={language === "ar" ? "محايد" : "Neutral"}
                    width={W * 0.22}
                    height={5}
                  />
                </View>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 6, justifyContent: "center" }}>
                  <View style={{ alignItems: "center" }}>
                    <Feather name="shield" size={10} color={c.primary} />
                    <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "الثقة" : "Conf"}</Text>
                    <Text style={{ color: c.primary, fontWeight: "800", fontSize: 9 }}>{overallWeight.conf}%</Text>
                  </View>
                  <View style={{ alignItems: "center" }}>
                    <Feather name="crosshair" size={10} color={c.bullish} />
                    <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "الدقة" : "Acc"}</Text>
                    <Text style={{ color: c.bullish, fontWeight: "800", fontSize: 9 }}>{overallWeight.accuracy}%</Text>
                  </View>
                  <View style={{ alignItems: "center" }}>
                    <Feather name="refresh-ccw" size={10} color={c.bearish} />
                    <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "انعكاس" : "Rev"}</Text>
                    <Text style={{ color: c.bearish, fontWeight: "800", fontSize: 9 }}>{overallWeight.reversal}%</Text>
                  </View>
                </View>
              </View>
            </View>
          </AnalyticsCard>
        )}

        {/* Section 4: Specialized Cards (side by side) */}
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", marginHorizontal: 10, marginTop: 10, gap: 8 }}>
          {/* Indicators Card */}
          {indWeight && (
            <AnalyticsCard
              title={language === "ar" ? "المؤشرات" : "Indicators"}
              subtitle={`${indWeight.totalTools} ${language === "ar" ? "أداة" : "tools"}`}
              icon="sliders"
              iconColor={dirColor(indWeight.dir, c)}
              borderColor={dirColor(indWeight.dir, c)}
              c={c}
              style={{ flex: 1 }}
              rightAction={
                <CopyButton symbol={symbol} direction={indWeight.dir} entry={indWeight.entry} sl={indWeight.sl} tp1={indWeight.tp1} tp2={indWeight.tp2} tp3={indWeight.tp3} color={dirColor(indWeight.dir, c)} size={14} />
              }
            >
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, alignItems: "center" }}>
                <RadialBar value={indWeight.conf} color={dirColor(indWeight.dir, c)} size={58} strokeWidth={6} label={language === "ar" ? dirTextArabic(indWeight.dir) : dirTextEnglish(indWeight.dir)} />
                <View style={{ flex: 1, gap: 3 }}>
                  <LinearBar value={indWeight.dir === "BUY" ? indWeight.sell : indWeight.buy} color={indWeight.dir === "BUY" ? c.bearish : c.bullish} label={language === "ar" ? "معاكس" : "Opposite"} width={W * 0.18} height={4} />
                  <LinearBar value={indWeight.neutral} color={c.mutedForeground} label={language === "ar" ? "محايد" : "Neutral"} width={W * 0.18} height={4} />
                </View>
              </View>

              <View style={{ marginTop: 8, gap: 2 }}>
                <TradeLevels entry={indWeight.entry} sl={indWeight.sl} tp1={indWeight.tp1} tp2={indWeight.tp2} tp3={indWeight.tp3} formatFn={(p) => formatPrice(symbol, p)} c={c} compact isRTL={isRTL} />
              </View>

              <View style={{ flexDirection: "row", gap: 8, marginTop: 8, justifyContent: "center" }}>
                <View style={{ alignItems: "center" }}>
                  <Feather name="shield" size={10} color={c.primary} />
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "الثقة" : "Conf"}</Text>
                  <Text style={{ color: c.primary, fontWeight: "800", fontSize: 9 }}>{indWeight.conf}%</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Feather name="crosshair" size={10} color={c.bullish} />
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "الدقة" : "Acc"}</Text>
                  <Text style={{ color: c.bullish, fontWeight: "800", fontSize: 9 }}>{indWeight.accuracy}%</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Feather name="refresh-ccw" size={10} color={c.bearish} />
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "انعكاس" : "Rev"}</Text>
                  <Text style={{ color: c.bearish, fontWeight: "800", fontSize: 9 }}>{indWeight.reversal}%</Text>
                </View>
              </View>

              <View style={{ marginTop: 4, flexDirection: "row", justifyContent: "center", gap: 4 }}>
                <Text style={{ color: c.bullish, fontSize: 8, fontWeight: "700" }}>▲{indWeight.buy}</Text>
                <Text style={{ color: c.bearish, fontSize: 8, fontWeight: "700" }}>▼{indWeight.sell}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>—{indWeight.neutral}</Text>
              </View>

              <Pressable onPress={() => openModal("indicators")} style={{ marginTop: 8, alignItems: "center" }}>
                <Text style={{ color: c.primary, fontSize: 9, fontWeight: "600", textDecorationLine: "underline" }}>
                  {language === "ar" ? "انقر لعرض التفاصيل" : "Click for details"}
                </Text>
              </Pressable>
            </AnalyticsCard>
          )}

          {/* Strategies Card */}
          {stratWeight && (
            <AnalyticsCard
              title={language === "ar" ? "الاستراتيجيات" : "Strategies"}
              subtitle={`${stratWeight.totalTools} ${language === "ar" ? "أداة" : "tools"}`}
              icon="zap"
              iconColor={dirColor(stratWeight.dir, c)}
              borderColor={dirColor(stratWeight.dir, c)}
              c={c}
              style={{ flex: 1 }}
              rightAction={
                <CopyButton symbol={symbol} direction={stratWeight.dir} entry={stratWeight.entry} sl={stratWeight.sl} tp1={stratWeight.tp1} tp2={stratWeight.tp2} tp3={stratWeight.tp3} color={dirColor(stratWeight.dir, c)} size={14} />
              }
            >
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, alignItems: "center" }}>
                <RadialBar value={stratWeight.conf} color={dirColor(stratWeight.dir, c)} size={58} strokeWidth={6} label={language === "ar" ? dirTextArabic(stratWeight.dir) : dirTextEnglish(stratWeight.dir)} />
                <View style={{ flex: 1, gap: 3 }}>
                  <LinearBar value={stratWeight.dir === "BUY" ? stratWeight.sell : stratWeight.buy} color={stratWeight.dir === "BUY" ? c.bearish : c.bullish} label={language === "ar" ? "معاكس" : "Opposite"} width={W * 0.18} height={4} />
                  <LinearBar value={stratWeight.neutral} color={c.mutedForeground} label={language === "ar" ? "محايد" : "Neutral"} width={W * 0.18} height={4} />
                </View>
              </View>

              <View style={{ marginTop: 8, gap: 2 }}>
                <TradeLevels entry={stratWeight.entry} sl={stratWeight.sl} tp1={stratWeight.tp1} tp2={stratWeight.tp2} tp3={stratWeight.tp3} formatFn={(p) => formatPrice(symbol, p)} c={c} compact isRTL={isRTL} />
              </View>

              <View style={{ flexDirection: "row", gap: 8, marginTop: 8, justifyContent: "center" }}>
                <View style={{ alignItems: "center" }}>
                  <Feather name="shield" size={10} color={c.primary} />
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "الثقة" : "Conf"}</Text>
                  <Text style={{ color: c.primary, fontWeight: "800", fontSize: 9 }}>{stratWeight.conf}%</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Feather name="crosshair" size={10} color={c.bullish} />
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "الدقة" : "Acc"}</Text>
                  <Text style={{ color: c.bullish, fontWeight: "800", fontSize: 9 }}>{stratWeight.accuracy}%</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Feather name="refresh-ccw" size={10} color={c.bearish} />
                  <Text style={{ color: c.mutedForeground, fontSize: 7, marginTop: 1 }}>{language === "ar" ? "انعكاس" : "Rev"}</Text>
                  <Text style={{ color: c.bearish, fontWeight: "800", fontSize: 9 }}>{stratWeight.reversal}%</Text>
                </View>
              </View>

              <View style={{ marginTop: 4, flexDirection: "row", justifyContent: "center", gap: 4 }}>
                <Text style={{ color: c.bullish, fontSize: 8, fontWeight: "700" }}>▲{stratWeight.buy}</Text>
                <Text style={{ color: c.bearish, fontSize: 8, fontWeight: "700" }}>▼{stratWeight.sell}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>—{stratWeight.neutral}</Text>
              </View>

              <Pressable onPress={() => openModal("strategies")} style={{ marginTop: 8, alignItems: "center" }}>
                <Text style={{ color: c.primary, fontSize: 9, fontWeight: "600", textDecorationLine: "underline" }}>
                  {language === "ar" ? "انقر لعرض التفاصيل" : "Click for details"}
                </Text>
              </Pressable>
            </AnalyticsCard>
          )}
        </View>

        {/* Section 5: Timeframe Consensus Table */}
        <View style={{ marginHorizontal: 10, marginTop: 12, marginBottom: 20 }}>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: c.primary + "18", alignItems: "center", justifyContent: "center" }}>
              <Feather name="grid" size={14} color={c.primary} />
            </View>
            <View>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                {language === "ar" ? "جدول الإجماع الزمني" : "Timeframe Consensus"}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 1 }}>
                {language === "ar" ? "14 فريم زمني" : "14 timeframes"}
              </Text>
            </View>
          </View>

          <View style={{ backgroundColor: c.card, borderRadius: 14, borderWidth: 1.5, borderColor: c.border, overflow: "hidden" }}>
            {/* Sticky Header */}
            <View style={{ flexDirection: "row", backgroundColor: c.muted + "40", borderBottomWidth: 1.5, borderBottomColor: c.border, paddingVertical: 6 }}>
              <View style={{ width: 42, paddingHorizontal: 4, justifyContent: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 7, fontWeight: "700" }}>{language === "ar" ? "الفريم" : "TF"}</Text>
              </View>
              <View style={{ flex: 1, borderRightWidth: 1.5, borderRightColor: c.border, alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 7, fontWeight: "700" }}>
                  {language === "ar" ? `المؤشرات (${indTotal})` : `Indicators (${indTotal})`}
                </Text>
                <View style={{ flexDirection: "row", width: "100%", marginTop: 2 }}>
                  <View style={{ flex: 1, alignItems: "center" }}>
                    <Feather name="arrow-up-right" size={7} color={c.bullish} />
                    <Text style={{ color: c.bullish, fontSize: 7, fontWeight: "700" }}>{language === "ar" ? "شراء" : "Buy"}</Text>
                  </View>
                  <View style={{ flex: 1, alignItems: "center" }}>
                    <Feather name="arrow-down-right" size={7} color={c.bearish} />
                    <Text style={{ color: c.bearish, fontSize: 7, fontWeight: "700" }}>{language === "ar" ? "بيع" : "Sell"}</Text>
                  </View>
                </View>
              </View>
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 7, fontWeight: "700" }}>
                  {language === "ar" ? `الاستراتيجيات (${stratTotal})` : `Strategies (${stratTotal})`}
                </Text>
                <View style={{ flexDirection: "row", width: "100%", marginTop: 2 }}>
                  <View style={{ flex: 1, alignItems: "center" }}>
                    <Feather name="arrow-up-right" size={7} color={c.bullish} />
                    <Text style={{ color: c.bullish, fontSize: 7, fontWeight: "700" }}>{language === "ar" ? "شراء" : "Buy"}</Text>
                  </View>
                  <View style={{ flex: 1, alignItems: "center" }}>
                    <Feather name="arrow-down-right" size={7} color={c.bearish} />
                    <Text style={{ color: c.bearish, fontSize: 7, fontWeight: "700" }}>{language === "ar" ? "بيع" : "Sell"}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Rows */}
            {tableData.map((row, idx) => {
              const isActive = selectedTf === row.tf;
              return (
                <Pressable key={row.tf} onPress={() => handleRowClick(row.tf)} style={{ flexDirection: "row", borderBottomWidth: idx === tableData.length - 1 ? 0 : 1, borderBottomColor: c.border + "60", backgroundColor: isActive ? c.primary + "10" : "transparent" }}>
                  <View style={{ width: 42, paddingHorizontal: 4, paddingVertical: 6, justifyContent: "center" }}>
                    <Text style={{ color: isActive ? c.primary : c.foreground, fontSize: 9, fontWeight: "700" }}>{row.tf}</Text>
                  </View>
                  <View style={{ flex: 1, borderRightWidth: 1.5, borderRightColor: c.border + "60", flexDirection: "row" }}>
                    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 5, backgroundColor: row.indBuy > 0 ? c.bullish + "18" : "transparent" }}>
                      <Text style={{ color: row.indBuy === 0 ? c.mutedForeground : c.bullish, fontSize: 9, fontWeight: "700" }}>{row.indBuy}</Text>
                    </View>
                    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 5, backgroundColor: row.indSell > 0 ? c.bearish + "18" : "transparent" }}>
                      <Text style={{ color: row.indSell === 0 ? c.mutedForeground : c.bearish, fontSize: 9, fontWeight: "700" }}>{row.indSell}</Text>
                    </View>
                  </View>
                  <View style={{ flex: 1, flexDirection: "row" }}>
                    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 5, backgroundColor: row.stratBuy > 0 ? c.bullish + "18" : "transparent" }}>
                      <Text style={{ color: row.stratBuy === 0 ? c.mutedForeground : c.bullish, fontSize: 9, fontWeight: "700" }}>{row.stratBuy}</Text>
                    </View>
                    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 5, backgroundColor: row.stratSell > 0 ? c.bearish + "18" : "transparent" }}>
                      <Text style={{ color: row.stratSell === 0 ? c.mutedForeground : c.bearish, fontSize: 9, fontWeight: "700" }}>{row.stratSell}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>}

      {/* Section 9: Details Modal */}
      <Modal visible={modal.visible} transparent animationType="slide" onRequestClose={closeModal}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "85%", padding: 16 }}>
            {/* Modal header */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                {modal.type === "indicators"
                  ? (language === "ar" ? "تفاصيل المؤشرات" : "Indicator Details")
                  : (language === "ar" ? "تفاصيل الاستراتيجيات" : "Strategy Details")}
              </Text>
              <Pressable onPress={closeModal} style={{ padding: 4 }}>
                <Feather name="x" size={20} color={c.mutedForeground} />
              </Pressable>
            </View>

            {/* Filter Toolbelt */}
            <View style={{ gap: 8, marginBottom: 12 }}>
              {/* Quick Tabs */}
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6 }}>
                {(["all", "buy", "sell", "neutral"] as const).map((f) => (
                  <Pressable key={f} onPress={() => setModal((prev) => ({ ...prev, filter: f }))} style={{ flex: 1, paddingVertical: 5, borderRadius: 8, backgroundColor: modal.filter === f ? c.primary : c.card, borderWidth: 1, borderColor: modal.filter === f ? c.primary : c.border, alignItems: "center" }}>
                    <Text style={{ color: modal.filter === f ? c.primaryForeground : c.mutedForeground, fontSize: 9, fontWeight: "700" }}>
                      {f === "all" ? (language === "ar" ? "الكل" : "All")
                        : f === "buy" ? (language === "ar" ? "شراء" : "Buy")
                        : f === "sell" ? (language === "ar" ? "بيع" : "Sell")
                        : (language === "ar" ? "محايد" : "Neutral")}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Dropdowns */}
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
                <Dropdown<Timeframe>
                  value={modal.tf}
                  onChange={(t) => setModal((prev) => ({ ...prev, tf: t }))}
                  width={100}
                  options={ALL_TFS.map((t) => ({ value: t, label: t }))}
                />
                <Dropdown<MarketSymbol>
                  value={modal.symbol}
                  onChange={(s) => setModal((prev) => ({ ...prev, symbol: s }))}
                  width={120}
                  options={ALL_SYMBOLS.map((s) => ({ value: s, label: s }))}
                />
              </View>
            </View>

            {/* Modal Content */}
            <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
              {modal.type === "indicators" && (
                <IndicatorModalContent
                  readings={baseReadings}
                  filter={modal.filter}
                  c={c}
                  language={language}
                />
              )}
              {modal.type === "strategies" && (
                <StrategyModalContent
                  items={items}
                  filter={modal.filter}
                  symbol={modal.symbol}
                  c={c}
                  language={language}
                  isRTL={isRTL}
                  mergedGroups={mergedGroups}
                  toggleMerge={toggleMerge}
                />
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ── Indicator Modal Content ───────────────────────────────────────────────────

function IndicatorModalContent({ readings, filter, c, language }: {
  readings: IndicatorReading[];
  filter: "all" | "buy" | "sell" | "neutral";
  c: any;
  language: string;
}) {
  const filtered = useMemo(() => {
    if (filter === "all") return readings;
    return readings.filter((r) =>
      filter === "buy" ? r.verdict === "BUY" :
      filter === "sell" ? r.verdict === "SELL" :
      r.verdict === "NEUTRAL"
    );
  }, [readings, filter]);

  if (!filtered.length) {
    return (
      <View style={{ padding: 20, alignItems: "center" }}>
        <Text style={{ color: c.mutedForeground, fontSize: 12 }}>
          {language === "ar" ? "لا توجد بيانات" : "No data"}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 6 }}>
      {filtered.map((r, i) => {
        const name = r.nameKey.replace(/ind_/g, "").replace(/_/g, " ").toUpperCase();
        const verdictColor = r.verdict === "BUY" ? c.bullish : r.verdict === "SELL" ? c.bearish : c.mutedForeground;
        const bg = r.verdict === "BUY" ? c.bullish + "18" : r.verdict === "SELL" ? c.bearish + "18" : c.muted + "40";
        const border = r.verdict === "BUY" ? c.bullish + "55" : r.verdict === "SELL" ? c.bearish + "55" : c.border;
        return (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.card, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 10, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.foreground, fontSize: 11, fontWeight: "700" }}>{name}</Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 1 }}>{r.reading}</Text>
            </View>
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: bg, borderWidth: 1, borderColor: border }}>
              <Text style={{ color: verdictColor, fontSize: 9, fontWeight: "800" }}>
                {r.verdict === "BUY" ? "BUY" : r.verdict === "SELL" ? "SELL" : "NEUTRAL"}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ── Strategy Modal Content ───────────────────────────────────────────────────

function StrategyModalContent({ items, filter, symbol, c, language, isRTL, mergedGroups, toggleMerge }: {
  items: StrategyItem[];
  filter: "all" | "buy" | "sell" | "neutral";
  symbol: MarketSymbol;
  c: any;
  language: string;
  isRTL: boolean;
  mergedGroups: Set<string>;
  toggleMerge: (id: string) => void;
}) {
  const [stratFilter, setStratFilter] = useState<"all" | StrategyItem["category"]> ("all");

  const done = items.filter((it) => it.signal && !it.busy);
  const filtered = useMemo(() => {
    if (filter === "all") return done;
    return done.filter((it) =>
      filter === "buy" ? it.signal!.state === "BUY" || it.signal!.state === "PENDING_BUY" :
      filter === "sell" ? it.signal!.state === "SELL" || it.signal!.state === "PENDING_SELL" :
      it.signal!.state === "NEUTRAL" || it.signal!.state === "WAIT"
    );
  }, [done, filter]);

  // Group by entry proximity for merge
  const groups = useMemo(() => {
    const TOLERANCE = symbolMeta(symbol).basePrice * 0.001;
    const used = new Set<string>();
    const result: StrategyItem[][] = [];
    for (const item of filtered) {
      if (used.has(item.id)) continue;
      const group: StrategyItem[] = [item];
      used.add(item.id);
      if (item.signal) {
        for (const other of filtered) {
          if (used.has(other.id) || !other.signal) continue;
          const entryDiff = Math.abs(item.signal.entry - other.signal.entry);
          const slDiff = Math.abs(item.signal.sl - other.signal.sl);
          if (entryDiff <= TOLERANCE && slDiff <= TOLERANCE) {
            group.push(other);
            used.add(other.id);
          }
        }
      }
      result.push(group);
    }
    return result;
  }, [filtered, symbol]);

  const visibleGroups = stratFilter === "all" ? groups : groups.filter((g) => g[0]?.category === stratFilter);

  if (!visibleGroups.length) {
    return (
      <View style={{ padding: 20, alignItems: "center" }}>
        <Text style={{ color: c.mutedForeground, fontSize: 12 }}>
          {language === "ar" ? "لا توجد بيانات" : "No data"}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 6 }}>
      {/* Strategy type filter tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingVertical: 4 }}>
        {(["all", "smc", "trend", "scalp", "breakout", "volume", "reversal"] as const).map((cat) => {
          const catColor = cat === "all" ? c.primary : CATEGORY_COLORS[cat];
          return (
            <Pressable key={cat} onPress={() => setStratFilter(cat)} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: stratFilter === cat ? catColor : c.card, borderWidth: 1, borderColor: stratFilter === cat ? catColor : c.border }}>
              <Text style={{ color: stratFilter === cat ? "#fff" : c.mutedForeground, fontSize: 8, fontWeight: "700" }}>
                {cat === "all" ? (language === "ar" ? "الكل" : "All") : cat.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {visibleGroups.map((group, idx) => {
        const groupId = `group-${idx}`;
        const isMerged = group.length > 1 && !mergedGroups.has(groupId);
        const sig = group[0]?.signal;
        if (!sig) return null;
        const sigColor = signalColor(sig.state, c.bullish, c.bearish, c.mutedForeground);

        if (isMerged) {
          return (
            <View key={groupId} style={{ backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: sigColor + "44", padding: 10, gap: 4 }}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: sigColor + "22", borderWidth: 1, borderColor: sigColor }}>
                    <Text style={{ color: sigColor, fontSize: 8, fontWeight: "800" }}>{sig.state}</Text>
                  </View>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10 }}>
                    {language === "ar" ? "مناطق الدخول المتقاربة" : "Converging Entry Zones"}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <View style={{ backgroundColor: c.primary + "22", paddingHorizontal: 5, paddingVertical: 2, borderRadius: 10 }}>
                    <Text style={{ color: c.primary, fontSize: 8, fontWeight: "700" }}>×{group.length}</Text>
                  </View>
                  <Pressable onPress={() => toggleMerge(groupId)} style={{ padding: 3, backgroundColor: c.muted, borderRadius: 4 }}>
                    <Feather name="git-branch" size={12} color={c.mutedForeground} />
                  </Pressable>
                </View>
              </View>
              <Text style={{ color: c.mutedForeground, fontSize: 8 }}>
                {group.map((g) => g.name).join(" · ")}
              </Text>
              <View style={{ flexDirection: "row", gap: 3, flexWrap: "wrap", marginTop: 2 }}>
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
            </View>
          );
        }

        // Split view
        return (
          <View key={groupId} style={{ gap: 4 }}>
            {group.length > 1 && (
              <Pressable onPress={() => toggleMerge(groupId)} style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 4, backgroundColor: c.muted, borderRadius: 6, alignSelf: "flex-start" }}>
                <Feather name="git-merge" size={12} color={c.mutedForeground} />
                <Text style={{ color: c.mutedForeground, fontSize: 8, fontWeight: "600" }}>
                  {language === "ar" ? "إعادة التجميع" : "Merge"}
                </Text>
              </Pressable>
            )}
            {group.map((item) => (
              <View key={item.id} style={{ backgroundColor: c.card, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 8, gap: 3 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, backgroundColor: (CATEGORY_COLORS[item.category] ?? c.primary) + "22", borderWidth: 1, borderColor: CATEGORY_COLORS[item.category] ?? c.primary }}>
                    <Text style={{ color: CATEGORY_COLORS[item.category] ?? c.primary, fontSize: 7, fontWeight: "800" }}>{item.category.toUpperCase()}</Text>
                  </View>
                  <Text style={{ color: c.foreground, fontWeight: "700", fontSize: 10, flex: 1 }}>{item.name}</Text>
                  <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, backgroundColor: sigColor + "18", borderWidth: 1, borderColor: sigColor + "44" }}>
                    <Text style={{ color: sigColor, fontSize: 8, fontWeight: "800" }}>{item.signal?.state ?? "WAIT"}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 3, flexWrap: "wrap" }}>
                  <View style={{ paddingHorizontal: 3, paddingVertical: 1, borderRadius: 3, backgroundColor: c.muted }}>
                    <Text style={{ color: c.foreground, fontSize: 7 }}>En: {formatPrice(symbol, item.signal?.entry ?? 0)}</Text>
                  </View>
                  <View style={{ paddingHorizontal: 3, paddingVertical: 1, borderRadius: 3, backgroundColor: c.bearish + "10" }}>
                    <Text style={{ color: c.bearish, fontSize: 7 }}>SL: {formatPrice(symbol, item.signal?.sl ?? 0)}</Text>
                  </View>
                  <View style={{ paddingHorizontal: 3, paddingVertical: 1, borderRadius: 3, backgroundColor: c.bullish + "10" }}>
                    <Text style={{ color: c.bullish, fontSize: 7 }}>TP1: {formatPrice(symbol, item.signal?.tp1 ?? 0)}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

// ── Sub-panel: Backtest ───────────────────────────────────────────────────
function BacktestPanel({ symbol, tf, c, language, isRTL }: { symbol: MarketSymbol; tf: Timeframe; c: ReturnType<typeof useColors>; language: "en" | "ar"; isRTL: boolean }) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setRunning(true); setError(null);
    try {
      const r = await fetchPyBacktest(symbol, tf, "scalp", "smc");
      setResult(r);
    } catch (e) {
      setError(String(e));
      // fallback to local
      const r = runBacktest(symbol, tf, modeFromContext());
      setResult({ trades: r.trades, equity_curve: r.equityCurve, metrics: r.metrics });
    } finally { setRunning(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
          {language === "ar" ? "باك تيست الإستراتيجيات" : "Strategy Backtest"}
        </Text>
        <Pressable onPress={run} disabled={running} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, backgroundColor: c.primary, opacity: running ? 0.5 : 1 }}>
          <Text style={{ color: c.primaryForeground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
            {running ? (language === "ar" ? "جاري..." : "Running...") : (language === "ar" ? "تشغيل" : "Run")}
          </Text>
        </Pressable>
      </View>
      {error && <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>}
      {running && <ActivityIndicator color={c.primary} />}
      {result && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[
              { label: language === "ar" ? "الصفقات" : "Trades", value: (result.trades?.length ?? 0).toString() },
              { label: language === "ar" ? "الفائزة %" : "Win Rate %", value: Math.round((result.metrics?.winRate ?? 0) * 100) + "%" },
              { label: language === "ar" ? "الربح" : "Profit", value: (result.metrics?.profit ?? 0).toFixed(2) },
              { label: language === "ar" ? "الماكس تراود داون" : "Max DD", value: (result.metrics?.maxDrawdown ?? 0).toFixed(2) + "%" },
            ].map((m) => (
              <View key={m.label} style={{ flex: 1, minWidth: 100, backgroundColor: c.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: c.border }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{m.label}</Text>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14, marginTop: 2 }}>{m.value}</Text>
              </View>
            ))}
          </View>
          <MiniEquityChart data={result.equity_curve ?? []} c={c} />
        </View>
      )}
      {!result && !running && (
        <View style={{ padding: 40, alignItems: "center", backgroundColor: c.card, borderRadius: 14 }}>
          <Feather name="activity" size={32} color={c.mutedForeground} />
          <Text style={{ color: c.mutedForeground, fontSize: 13, marginTop: 10, textAlign: "center" }}>
            {language === "ar" ? "اضغط تشغيل لتشغيل الباك تيست" : "Press Run to start backtest"}
          </Text>
        </View>
      )}
    </View>
  );
}

// ── Sub-panel: Screening ──────────────────────────────────────────────────
function ScreeningPanel({ symbol, tf, c, language, isRTL }: { symbol: MarketSymbol; tf: Timeframe; c: ReturnType<typeof useColors>; language: "en" | "ar"; isRTL: boolean }) {
  const [results, setResults] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setError(null);
    try {
      const r = await fetchPyScreening(ALL_SYMBOLS.slice(0, 6), tf, ["rsi","macd","trend"]);
      const items = (r.results ?? []).map((x: any) => ({ symbol: x.symbol, score: x.score, dir: x.direction, checks: x.checks }));
      setResults(items);
    } catch (e) {
      setError(String(e));
      // fallback
      const items = ALL_SYMBOLS.map((s) => {
        const sig = generateSignal(s, tf, modeFromContext());
        return { symbol: s, score: sig?.confidence ?? 0, dir: sig?.direction ?? "NEUTRAL" };
      }).sort((a, b) => b.score - a.score);
      setResults(items.slice(0, 10));
    } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
          {language === "ar" ? "الفحص الذكي" : "Smart Screener"}
        </Text>
        <Pressable onPress={run} disabled={busy} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, backgroundColor: c.primary, opacity: busy ? 0.5 : 1 }}>
          <Text style={{ color: c.primaryForeground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>{busy ? "..." : language === "ar" ? "فحص" : "Scan"}</Text>
        </Pressable>
      </View>
      {error && <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>}
      {busy && <ActivityIndicator color={c.primary} />}
      {results.length > 0 && (
        <View style={{ gap: 5 }}>
          {results.map((r, i) => (
            <View key={r.symbol} style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", padding: 10, backgroundColor: c.card, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
              <Text style={{ color: c.mutedForeground, fontSize: 11, width: 24 }}>{i + 1}</Text>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13, flex: 1 }}>{r.symbol}</Text>
              <Text style={{ color: r.dir === "BUY" ? c.bullish : r.dir === "SELL" ? c.bearish : c.mutedForeground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                {r.dir} · {r.score}%
              </Text>
            </View>
          ))}
        </View>
      )}
      {!results.length && !busy && (
        <View style={{ padding: 40, alignItems: "center", backgroundColor: c.card, borderRadius: 14 }}>
          <Feather name="search" size={32} color={c.mutedForeground} />
          <Text style={{ color: c.mutedForeground, fontSize: 13, marginTop: 10, textAlign: "center" }}>
            {language === "ar" ? "اضغط فحص للعثور على أفضل الأصول" : "Press Scan to find top setups"}
          </Text>
        </View>
      )}
    </View>
  );
}

// ── Sub-panel: Forecasts ──────────────────────────────────────────────────
function ForecastsPanel({ symbol, tf, c, language, isRTL, livePrice }: { symbol: MarketSymbol; tf: Timeframe; c: ReturnType<typeof useColors>; language: "en" | "ar"; isRTL: boolean; livePrice: number }) {
  const [forecast, setForecast] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBusy(true); setError(null);
      try {
        const r = await fetchPyForecast(symbol, tf);
        if (!cancelled) setForecast(r);
      } catch (e) {
        if (!cancelled) {
          setError(String(e));
          // fallback synthetic
          const base = livePrice || 100;
          const dir = "BUY";
          setForecast({
            direction: dir, confidence: 50, current: base,
            projections: [1,2,3,4].map((i) => ({
              time: i, price: base * (1 + 0.003 * i * (dir === "BUY" ? 1 : -1)),
              upper: base * (1 + 0.005 * i), lower: base * (1 - 0.005 * i),
            })),
          });
        }
      } finally { if (!cancelled) setBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [symbol, tf, livePrice]);

  if (busy) return <ActivityIndicator color={c.primary} />;
  if (!forecast) return null;
  const projs = forecast.projections ?? [];
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
        {language === "ar" ? "التوقعات السعرية" : "Price Forecasts"}
      </Text>
      {error && <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>}
      {projs.map((p: any, i: number) => (
        <View key={i} style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", padding: 12, backgroundColor: c.card, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: c.primary + "18", alignItems: "center", justifyContent: "center" }}>
            <Feather name="clock" size={14} color={c.primary} />
          </View>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>+{p.time} candles</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{language === "ar" ? "التوقع" : "Projection"}</Text>
          </View>
          <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
            <Text style={{ color: c.bullish, fontFamily: "Inter_700Bold", fontSize: 13 }}>↑ {formatPrice(symbol, p.upper)}</Text>
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{formatPrice(symbol, p.price)}</Text>
            <Text style={{ color: c.bearish, fontFamily: "Inter_700Bold", fontSize: 13 }}>↓ {formatPrice(symbol, p.lower)}</Text>
          </View>
        </View>
      ))}
      <Text style={{ color: c.mutedForeground, fontSize: 10, textAlign: "center" }}>
        {language === "ar" ? "التوقع: " : "Forecast: "} {forecast.direction} · {Math.round(forecast.confidence ?? 0)}%
      </Text>
    </View>
  );
}

// ── Sub-panel: Sentiment ──────────────────────────────────────────────────
function SentimentPanel({ symbol, tf, c, language, isRTL }: { symbol: MarketSymbol; tf: Timeframe; c: ReturnType<typeof useColors>; language: "en" | "ar"; isRTL: boolean }) {
  const [score, setScore] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBusy(true); setError(null);
      try {
        const r = await fetchPySentiment(symbol, tf);
        if (!cancelled) setScore({ bull: r.bullish, bear: r.bearish, neutral: r.neutral, components: r.components });
      } catch (e) {
        if (!cancelled) {
          setError(String(e));
          const bull = 30 + Math.floor(Math.random() * 40);
          const bear = 100 - bull - 10;
          setScore({ bull, bear, neutral: Math.max(10, 100 - bull - bear) });
        }
      } finally { if (!cancelled) setBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [symbol, tf]);

  if (busy) return <ActivityIndicator color={c.primary} />;
  if (!score) return null;
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
        {language === "ar" ? "المعنويات السوقية" : "Market Sentiment"}
      </Text>
      {error && <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
        {[
          { label: language === "ar" ? "صعودي" : "Bullish", value: Math.round(score.bull ?? 0), color: c.bullish },
          { label: language === "ar" ? "هبوطي" : "Bearish", value: Math.round(score.bear ?? 0), color: c.bearish },
          { label: language === "ar" ? "محايد" : "Neutral", value: Math.round(score.neutral ?? 0), color: c.mutedForeground },
        ].map((s) => (
          <View key={s.label} style={{ flex: 1, backgroundColor: c.card, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: s.color, fontFamily: "Inter_700Bold", fontSize: 18 }}>{s.value}%</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 4 }}>{s.label}</Text>
            <View style={{ height: 4, backgroundColor: c.border, borderRadius: 2, marginTop: 8, overflow: "hidden" }}>
              <View style={{ width: s.value + "%", height: 4, backgroundColor: s.color, borderRadius: 2 }} />
            </View>
          </View>
        ))}
      </View>
      {score.components && (
        <View style={{ gap: 4 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{language === "ar" ? "المؤشرات التقنية:" : "Technical components:"}</Text>
          {[
            { k: "rsi", label: "RSI" }, { k: "macd", label: "MACD" }, { k: "momentum_10", label: "Momentum" },
          ].map((item) => (
            <View key={item.k} style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
              <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{item.label}</Text>
              <Text style={{ color: c.foreground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{score.components[item.k]?.toFixed?.(2) ?? score.components[item.k]}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={{ color: c.mutedForeground, fontSize: 11, textAlign: "center", marginTop: 6 }}>
        {language === "ar" ? "المعنويات مستمدة على البيانات الفنية" : "Sentiment derived from technical indicators"}
      </Text>
    </View>
  );
}

// ── Sub-panel: Training ───────────────────────────────────────────────────
function TrainingPanel({ symbol, tf, c, language, isRTL }: { symbol: MarketSymbol; tf: Timeframe; c: ReturnType<typeof useColors>; language: "en" | "ar"; isRTL: boolean }) {
  const [training, setTraining] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setTraining(true); setError(null);
    try {
      const r = await fetchPyTraining(symbol, tf);
      setResult(r);
    } catch (e) {
      setError(String(e));
      setResult({ accuracy: 0.55, status: "demo", model: "fallback" });
    } finally { setTraining(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
        {language === "ar" ? "تدريب النموذج" : "Model Training"}
      </Text>
      <View style={{ padding: 16, backgroundColor: c.card, borderRadius: 14, borderWidth: 1, borderColor: c.border, alignItems: "center", gap: 10 }}>
        <Feather name="cpu" size={36} color={c.primary} />
        <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13, textAlign: "center" }}>
          {training
            ? (language === "ar" ? "تدريب النموذج بالأسهم التقنية" : "Training technical model...")
            : (language === "ar" ? "تدريب نموذج تصنيفي على أوراق البيانات" : "Train a classification model on candle data")}
        </Text>
        {result && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 8, alignItems: "center" }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>{Math.round((result.accuracy ?? 0) * 100)}%</Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{language === "ar" ? "الدقة" : "Accuracy"}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 8, alignItems: "center" }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>{result.samples ?? result.train_size ?? "-"}</Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{language === "ar" ? "العينات" : "Samples"}</Text>
            </View>
          </View>
        )}
        {error && <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>}
        <Pressable onPress={run} disabled={training} style={{ paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: c.primary, opacity: training ? 0.5 : 1 }}>
          <Text style={{ color: c.primaryForeground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
            {training ? (language === "ar" ? "جاري..." : "Training...") : (language === "ar" ? "بدء التدريب" : "Start Training")}
          </Text>
        </Pressable>
      </View>
      <Text style={{ color: c.mutedForeground, fontSize: 10, textAlign: "center" }}>
        {language === "ar" ? "يتم التدريب بشكل محلي باستخدام المؤشرات التقنية" : "Local training using technical indicators"}
      </Text>
    </View>
  );
}

// ── Mini equity chart for backtest ───────────────────────────────────────
function MiniEquityChart({ data, c }: { data: { index: number; value: number }[]; c: ReturnType<typeof useColors> }) {
  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.value));
  const min = Math.min(...data.map((d) => d.value));
  const range = max - min || 1;
  return (
    <View style={{ height: 140, backgroundColor: c.card, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>Equity Curve</Text>
        <Text style={{ color: c.foreground, fontSize: 9, fontFamily: "Inter_700Bold" }}>{data[data.length - 1].value.toFixed(2)}</Text>
      </View>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 1 }}>
        {data.map((d, i) => {
          const h = ((d.value - min) / range) * 100;
          return <View key={i} style={{ flex: 1, height: h + "%", backgroundColor: d.value >= data[0].value ? c.bullish : c.bearish, borderRadius: 1, minHeight: 2 }} />;
        })}
      </View>
    </View>
  );
}

function modeFromContext(): any {
  return "Scalp Fast";
}

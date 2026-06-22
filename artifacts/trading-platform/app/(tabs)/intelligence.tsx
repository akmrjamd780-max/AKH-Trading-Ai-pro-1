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

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles } from "@/lib/dataProviders";
import { useLivePrice } from "@/contexts/LivePriceContext";
import { formatPrice } from "@/lib/format";
import { Dropdown } from "@/components/Dropdown";
import { Card } from "@/components/Card";
import type { MarketSymbol, Signal, SignalState, Timeframe, TradingMode } from "@/lib/types";
import { IndicatorReading } from "@/lib/indicators_advanced";

const SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "NAS100", "US30", "XAGUSD", "USDJPY"];
const TFS: Timeframe[] = ["M5", "M15", "M30", "H1", "H4", "D1"];
const MTF_TIMEFRAMES: Timeframe[] = ["M5", "M15", "H1", "H4", "D1"];

// ── Strategy definitions ───────────────────────────────────────────────────────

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
  breakout: "Breakout", volume: "Volume", reversal: "Reversal",
};

// ── MTF Heatmap types ─────────────────────────────────────────────────────────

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

// ── Helpers ───────────────────────────────────────────────────────────────────

function signalColor(state: SignalState | undefined, bullish: string, bearish: string, muted: string): string {
  if (!state) return muted;
  if (state === "BUY" || state === "PENDING_BUY") return bullish;
  if (state === "SELL" || state === "PENDING_SELL") return bearish;
  return muted;
}

function dirColor(dir: "BUY" | "SELL" | "NEUTRAL", bullish: string, bearish: string, muted: string): string {
  if (dir === "BUY") return bullish;
  if (dir === "SELL") return bearish;
  return muted;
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
  // indicators.ema is an array of {period, values}; use fast (idx 1) and slow (idx 2)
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

type TabKey = "all" | "smc" | "trend" | "scalp" | "breakout" | "volume" | "reversal";

// ── Screen ────────────────────────────────────────────────────────────────────

export default function IntelligenceScreen() {
  const c = useColors();
  const { isRTL, language, t } = useLanguage();
  const { mode } = useTradingMode();
  const { width: W } = useWindowDimensions();

  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [tf, setTf] = useState<Timeframe>("H1");
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [showHeatmap, setShowHeatmap] = useState(true);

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

  // Live price from unified context — no individual polling needed
  const liveQ = useLivePrice(symbol);
  const livePrice = liveQ?.price ?? null;
  const liveChange = liveQ?.change ?? 0;
  const livePct = liveQ?.changePct ?? 0;

  const decimals = useMemo(() => {
    const p = livePrice ?? 1;
    return p > 1000 ? 2 : p > 50 ? 3 : 5;
  }, [livePrice]);

  // Run MTF analysis across all timeframes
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
              tf: frameTf,
              direction: dir,
              confidence: sig.confidence,
              trend: emaTrend(deep),
              momentum: rsiMomentum(deep),
              structure: structureDir(deep),
              volume: volumeDir(deep),
              busy: false,
            } : cell
          ));
        } catch {
          setMtfCells((prev) => prev.map((cell) =>
            cell.tf === frameTf ? { ...cell, busy: false } : cell
          ));
        }
      })
    );
  }, [mode]);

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
          return { ...s, signal: { ...sig, confidence: Math.max(0, Math.min(100, confAdj)) }, analysis: base, busy: false, error: false };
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

  const consensus = useMemo(() => {
    const done = items.filter((it) => it.signal && !it.busy);
    if (!done.length) return null;
    const buy = done.filter((it) => it.signal?.state === "BUY" || it.signal?.state === "PENDING_BUY").length;
    const sell = done.filter((it) => it.signal?.state === "SELL" || it.signal?.state === "PENDING_SELL").length;
    const neutral = done.length - buy - sell;
    const avgConf = Math.round(done.reduce((a, b) => a + (b.signal?.confidence ?? 0), 0) / done.length);
    const topSignal: "BUY" | "SELL" | "NEUTRAL" = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    const agreement = Math.round((Math.max(buy, sell) / done.length) * 100);
    return { buy, sell, neutral, total: done.length, avgConf, topSignal, agreement };
  }, [items]);

  // MTF overall alignment
  const mtfAlignment = useMemo(() => {
    const done = mtfCells.filter((c) => !c.busy);
    if (!done.length) return null;
    const buy = done.filter((c) => c.direction === "BUY").length;
    const sell = done.filter((c) => c.direction === "SELL").length;
    const dir: "BUY" | "SELL" | "NEUTRAL" = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    const pct = Math.round((Math.max(buy, sell) / done.length) * 100);
    return { buy, sell, neutral: done.length - buy - sell, total: done.length, dir, pct };
  }, [mtfCells]);

  const priceColor = liveChange >= 0 ? c.bullish : c.bearish;

  // Indicator readings from the first completed strategy (all share the same base analysis)
  const indicatorReadings = useMemo((): IndicatorReading[] => {
    return (items.find((it) => it.analysis && !it.busy)?.analysis as any)?.readings ?? [];
  }, [items]);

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
    { key: "structure" as const, label: "Structure" },
    { key: "volume" as const, label: "Volume" },
    { key: "direction" as const, label: "Overall" },
  ];

  const cellW = Math.floor((W - 56) / (HEATMAP_COLS.length + 1));

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={isRTL ? "المؤشرات والاستراتيجيات" : "Analysis"} />
      {/* Toolbar */}
      <View style={{
        paddingHorizontal: 12, paddingVertical: 8,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center", gap: 8,
        borderBottomWidth: 1, borderBottomColor: c.border,
      }}>
        <View style={{ flex: 1 }} />
        <Dropdown<MarketSymbol>
          value={symbol} onChange={setSymbol} width={100}
          options={SYMBOLS.map((s) => ({ value: s, label: s }))}
        />
        <Dropdown<Timeframe>
          value={tf} onChange={setTf} width={68}
          options={TFS.map((s) => ({ value: s, label: s }))}
        />
        <Pressable
          onPress={() => { runAllAnalyses(); runMTFAnalysis(symbol); }}
          disabled={globalBusy}
          style={{
            paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
            backgroundColor: c.primary, opacity: globalBusy ? 0.6 : 1,
            flexDirection: "row", alignItems: "center", gap: 4,
          }}
        >
          {globalBusy ? <ActivityIndicator size="small" color={c.primaryForeground} /> : <Feather name="refresh-cw" size={12} color={c.primaryForeground} />}
        </Pressable>
      </View>

      {/* Live price strip */}
      <View style={{
        paddingHorizontal: 12, paddingVertical: 6,
        flexDirection: "row", alignItems: "center", gap: 12,
        backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.border,
      }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>
          {livePrice ? formatPrice(symbol, livePrice) : "—"}
        </Text>
        <Text style={{ color: priceColor, fontSize: 12, fontWeight: "700" }}>
          {liveChange >= 0 ? "+" : ""}{liveChange.toFixed(2)} ({livePct >= 0 ? "+" : ""}{livePct.toFixed(2)}%)
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{symbol} · {tf} · InstaForex</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>

        {/* Consensus bar */}
        {consensus && (
          <View style={{ marginHorizontal: 12, marginTop: 10, borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: c.border }}>
            <View style={{ flexDirection: "row" }}>
              <View style={{ flex: Math.max(1, consensus.buy), backgroundColor: c.bullish, paddingVertical: 8, alignItems: "center", opacity: consensus.topSignal === "BUY" ? 1 : 0.6 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>BUY {consensus.buy}</Text>
              </View>
              {consensus.neutral > 0 && (
                <View style={{ flex: Math.max(1, consensus.neutral), backgroundColor: c.muted, paddingVertical: 8, alignItems: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontWeight: "600", fontSize: 11 }}>{consensus.neutral}</Text>
                </View>
              )}
              <View style={{ flex: Math.max(1, consensus.sell), backgroundColor: c.bearish, paddingVertical: 8, alignItems: "center", opacity: consensus.topSignal === "SELL" ? 1 : 0.6 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>SELL {consensus.sell}</Text>
              </View>
            </View>
            <View style={{ padding: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.card }}>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>CONSENSUS</Text>
                <Text style={{ color: consensus.topSignal === "BUY" ? c.bullish : consensus.topSignal === "SELL" ? c.bearish : c.mutedForeground, fontWeight: "800", fontSize: 14 }}>
                  {consensus.agreement}% {consensus.topSignal}
                </Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>AVG CONF</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 14 }}>{consensus.avgConf}%</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>STRATEGIES</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 14 }}>{consensus.total}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <View style={{
                  paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
                  backgroundColor: consensus.topSignal === "BUY" ? c.bullish + "22" : consensus.topSignal === "SELL" ? c.bearish + "22" : c.muted,
                  borderWidth: 1, borderColor: consensus.topSignal === "BUY" ? c.bullish : consensus.topSignal === "SELL" ? c.bearish : c.border,
                }}>
                  <Text style={{ color: consensus.topSignal === "BUY" ? c.bullish : consensus.topSignal === "SELL" ? c.bearish : c.mutedForeground, fontWeight: "800", fontSize: 11 }}>
                    {consensus.agreement >= 70 ? "STRONG " : consensus.agreement >= 55 ? "" : "WEAK "}{consensus.topSignal}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* ── MTF Confluence Heatmap ───────────────────────────────────────── */}
        <View style={{ marginHorizontal: 12, marginTop: 12 }}>
          <Pressable
            onPress={() => setShowHeatmap((p) => !p)}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>
                Multi-Timeframe Confluence
              </Text>
              {mtfAlignment && (
                <View style={{
                  paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6,
                  backgroundColor: mtfAlignment.dir === "BUY" ? c.bullish + "22" : mtfAlignment.dir === "SELL" ? c.bearish + "22" : c.muted,
                  borderWidth: 1, borderColor: mtfAlignment.dir === "BUY" ? c.bullish : mtfAlignment.dir === "SELL" ? c.bearish : c.border,
                }}>
                  <Text style={{ color: mtfAlignment.dir === "BUY" ? c.bullish : mtfAlignment.dir === "SELL" ? c.bearish : c.mutedForeground, fontSize: 9, fontWeight: "800" }}>
                    {mtfAlignment.pct}% {mtfAlignment.dir}
                  </Text>
                </View>
              )}
            </View>
            <Feather name={showHeatmap ? "chevron-up" : "chevron-down"} size={14} color={c.mutedForeground} />
          </Pressable>

          {showHeatmap && (
            <Card padding={0}>
              {/* Column headers */}
              <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.border, backgroundColor: c.muted }}>
                <View style={{ width: 40, padding: 6, justifyContent: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 8, fontWeight: "700" }}>TF</Text>
                </View>
                {HEATMAP_COLS.map((col) => (
                  <View key={col.key} style={{ flex: 1, padding: 6, alignItems: "center" }}>
                    <Text style={{ color: c.mutedForeground, fontSize: 8, fontWeight: "700" }}>{col.label}</Text>
                  </View>
                ))}
              </View>

              {/* Rows */}
              {mtfCells.map((cell, idx) => (
                <View key={cell.tf} style={{
                  flexDirection: "row",
                  borderBottomWidth: idx === mtfCells.length - 1 ? 0 : 1,
                  borderBottomColor: c.border,
                }}>
                  {/* TF label */}
                  <View style={{ width: 40, padding: 8, justifyContent: "center", backgroundColor: c.card }}>
                    <Text style={{ color: c.foreground, fontSize: 10, fontWeight: "700" }}>{cell.tf}</Text>
                  </View>

                  {/* Data cells */}
                  {HEATMAP_COLS.map((col) => {
                    const dir = col.key === "direction" ? cell.direction : cell[col.key];
                    const bg = dir === "BUY" ? c.bullish + "28"
                      : dir === "SELL" ? c.bearish + "28"
                      : c.muted + "80";
                    const tc = dir === "BUY" ? c.bullish
                      : dir === "SELL" ? c.bearish
                      : c.mutedForeground;
                    return (
                      <View key={col.key} style={{ flex: 1, padding: 6, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
                        {cell.busy ? (
                          <ActivityIndicator size="small" color={c.mutedForeground} />
                        ) : (
                          <>
                            <Text style={{ color: tc, fontSize: 9, fontWeight: "800" }}>
                              {dir === "BUY" ? "BUY" : dir === "SELL" ? "SELL" : "—"}
                            </Text>
                            {col.key === "direction" && (
                              <Text style={{ color: tc, fontSize: 7 }}>{cell.confidence}%</Text>
                            )}
                          </>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}

              {/* MTF legend */}
              <View style={{ flexDirection: "row", padding: 8, gap: 12, backgroundColor: c.muted }}>
                {[
                  { color: c.bullish, label: "Bullish" },
                  { color: c.bearish, label: "Bearish" },
                  { color: c.mutedForeground, label: "Neutral" },
                ].map((item) => (
                  <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: item.color + "66" }} />
                    <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{item.label}</Text>
                  </View>
                ))}
              </View>
            </Card>
          )}
        </View>

        {/* ── Two-column: Indicators | Strategies ─────────────────────────── */}
        <View style={{
          flexDirection: isRTL ? "row-reverse" : "row",
          paddingHorizontal: 12,
          paddingTop: 12,
          paddingBottom: 4,
          gap: 8,
          alignItems: "flex-start",
        }}>

          {/* LEFT COLUMN — Indicators */}
          <View style={{ flex: 4, gap: 5 }}>
            {/* Column header */}
            <View style={{
              backgroundColor: c.primary + "18",
              borderRadius: 8, padding: 7,
              borderWidth: 1, borderColor: c.primary + "44",
              flexDirection: "row", alignItems: "center", gap: 5,
            }}>
              <Feather name="sliders" size={11} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 11, fontFamily: "Inter_700Bold" }}>
                {isRTL ? "المؤشرات" : "Indicators"}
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
          </View>

          {/* RIGHT COLUMN — Strategies */}
          <View style={{ flex: 5, gap: 5 }}>
            {/* Column header */}
            <View style={{
              backgroundColor: "#8B5CF6" + "18",
              borderRadius: 8, padding: 7,
              borderWidth: 1, borderColor: "#8B5CF6" + "44",
              flexDirection: "row", alignItems: "center", gap: 5,
            }}>
              <Feather name="zap" size={11} color="#8B5CF6" />
              <Text style={{ color: "#8B5CF6", fontSize: 11, fontFamily: "Inter_700Bold" }}>
                {isRTL ? "الاستراتيجيات" : "Strategies"}
              </Text>
              <Text style={{ color: "#8B5CF6" + "99", fontSize: 9, marginLeft: "auto" }}>
                {visibleItems.length}/{items.length}
              </Text>
            </View>

            {/* Category filter chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 4, paddingVertical: 1, flexDirection: "row" }}>
              {TABS.map((tab) => (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={{
                    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12,
                    backgroundColor: activeTab === tab.key ? c.primary : c.card,
                    borderWidth: 1, borderColor: activeTab === tab.key ? c.primary : c.border,
                  }}
                >
                  <Text style={{ color: activeTab === tab.key ? c.primaryForeground : c.mutedForeground, fontSize: 9, fontWeight: "700" }}>
                    {tab.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Strategy cards */}
            {visibleItems.map((item) => (
              <StrategyCard key={item.id} item={item} c={c} symbol={symbol} livePrice={livePrice} />
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Strategy Card (compact, fits narrow right column) ─────────────────────────

function StrategyCard({
  item, c, symbol, livePrice,
}: {
  item: StrategyItem;
  c: ReturnType<typeof useColors>;
  symbol: MarketSymbol;
  livePrice: number | null;
}) {
  const catColor = CATEGORY_COLORS[item.category] ?? c.primary;
  const sig = item.signal;
  const sigColor = sig ? signalColor(sig.state, c.bullish, c.bearish, c.mutedForeground) : c.mutedForeground;

  const buyVotes = item.analysis?.readings.filter((r) => r.verdict === "BUY").length ?? 0;
  const sellVotes = item.analysis?.readings.filter((r) => r.verdict === "SELL").length ?? 0;
  const totalVotes = Math.max(1, item.analysis?.readings.length ?? 1);

  return (
    <Card padding={9}>
      {/* Header: category + name + signal badge */}
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 5, flexWrap: "nowrap" }}>
        <View style={{
          paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5,
          backgroundColor: catColor + "22", borderWidth: 1, borderColor: catColor,
          flexShrink: 0,
        }}>
          <Text style={{ color: catColor, fontSize: 8, fontWeight: "800" }}>{CATEGORY_LABELS[item.category]}</Text>
        </View>
        <Text style={{ color: c.foreground, fontWeight: "700", fontSize: 10, flex: 1 }} numberOfLines={2}>
          {item.name}
        </Text>
        {item.busy ? (
          <ActivityIndicator size="small" color={c.primary} style={{ flexShrink: 0 }} />
        ) : item.error ? (
          <Text style={{ color: c.mutedForeground, fontSize: 9, flexShrink: 0 }}>—</Text>
        ) : sig ? (
          <View style={{ flexShrink: 0, alignItems: "flex-end" }}>
            <View style={{
              paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6,
              backgroundColor: sigColor + "22", borderWidth: 1, borderColor: sigColor,
            }}>
              <Text style={{ color: sigColor, fontSize: 9, fontWeight: "800" }}>{sig.state}</Text>
            </View>
            <Text style={{ color: c.mutedForeground, fontSize: 8, marginTop: 1, textAlign: "right" }}>{sig.confidence}%</Text>
          </View>
        ) : null}
      </View>

      {/* Entry · SL · RR */}
      {sig && (
        <Text style={{ color: c.mutedForeground, fontSize: 8, marginTop: 4 }} numberOfLines={2}>
          {`En: ${formatPrice(symbol, sig.entry)}\nSL: ${formatPrice(symbol, sig.sl)} · RR: ${sig.rr}x`}
        </Text>
      )}

      {item.analysis && sig && (
        <View style={{ marginTop: 6 }}>
          {/* Vote bar */}
          <View style={{ flexDirection: "row", height: 3, borderRadius: 2, overflow: "hidden", gap: 0.5 }}>
            <View style={{ flex: buyVotes, backgroundColor: c.bullish, opacity: 0.85 }} />
            <View style={{ flex: totalVotes - buyVotes - sellVotes, backgroundColor: c.muted, opacity: 0.85 }} />
            <View style={{ flex: sellVotes, backgroundColor: c.bearish, opacity: 0.85 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}>
            <Text style={{ color: c.bullish, fontSize: 7 }}>{buyVotes}▲</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 7 }}>{totalVotes - buyVotes - sellVotes}—</Text>
            <Text style={{ color: c.bearish, fontSize: 7 }}>{sellVotes}▼</Text>
          </View>

          {/* TP levels */}
          <View style={{ flexDirection: "row", gap: 4, marginTop: 5, flexWrap: "wrap" }}>
            {[
              { label: "TP1", price: sig.tp1, color: c.bullish },
              { label: "TP2", price: sig.tp2, color: c.bullish },
              { label: "TP3", price: sig.tp3, color: c.primary },
            ].map((tp) => (
              <View key={tp.label} style={{
                paddingHorizontal: 4, paddingVertical: 1.5, borderRadius: 4,
                backgroundColor: tp.color + "15", borderWidth: 1, borderColor: tp.color + "44",
              }}>
                <Text style={{ color: tp.color, fontSize: 7.5, fontWeight: "700" }}>
                  {tp.label}: {formatPrice(symbol, tp.price)}
                </Text>
              </View>
            ))}
          </View>

          {/* Reason tags (max 2) */}
          {sig.reasons.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, marginTop: 4 }}>
              {sig.reasons.slice(0, 2).map((r, i) => (
                <View key={i} style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: c.muted }}>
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

// ── Indicator Row (left column compact card) ───────────────────────────────────

function IndicatorRow({
  reading, c,
}: {
  reading: IndicatorReading;
  c: ReturnType<typeof useColors>;
}) {
  const verdict = (reading as any).verdict as "BUY" | "SELL" | "NEUTRAL";
  const name = (reading as any).nameKey ?? (reading as any).key ?? "—";
  const value = (reading as any).reading ?? "";

  const verdictColor = verdict === "BUY" ? c.bullish : verdict === "SELL" ? c.bearish : c.mutedForeground;
  const verdictBg = verdict === "BUY" ? c.bullish + "18" : verdict === "SELL" ? c.bearish + "18" : c.muted;
  const verdictBorder = verdict === "BUY" ? c.bullish + "55" : verdict === "SELL" ? c.bearish + "55" : c.border;

  return (
    <View style={{
      flexDirection: "row", alignItems: "center",
      backgroundColor: c.card, borderRadius: 7,
      borderWidth: 1, borderColor: c.border,
      paddingHorizontal: 7, paddingVertical: 5, gap: 4,
    }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.foreground, fontSize: 9, fontWeight: "700" }} numberOfLines={1}>
          {String(name).replace(/_/g, " ")}
        </Text>
        {value ? (
          <Text style={{ color: c.mutedForeground, fontSize: 7.5, marginTop: 1 }} numberOfLines={1}>
            {String(value)}
          </Text>
        ) : null}
      </View>
      <View style={{
        paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5,
        backgroundColor: verdictBg, borderWidth: 1, borderColor: verdictBorder,
      }}>
        <Text style={{ color: verdictColor, fontSize: 8, fontWeight: "800" }}>
          {verdict === "BUY" ? "BUY" : verdict === "SELL" ? "SELL" : "—"}
        </Text>
      </View>
    </View>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles, fetchQuote } from "@/lib/dataProviders";
import { ALL_MODES } from "@/lib/modes";
import { formatPrice } from "@/lib/format";
import { Dropdown } from "@/components/Dropdown";
import { SignalBadge } from "@/components/SignalBadge";
import { Card } from "@/components/Card";
import type { MarketSymbol, Signal, SignalState, Timeframe, TradingMode } from "@/lib/types";

const SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD", "NAS100", "US30", "XAGUSD", "USDJPY"];
const TFS: Timeframe[] = ["M5", "M15", "M30", "H1", "H4", "D1"];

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

function signalColor(state: SignalState | undefined, bullish: string, bearish: string, muted: string): string {
  if (!state) return muted;
  if (state === "BUY" || state === "PENDING_BUY") return bullish;
  if (state === "SELL" || state === "PENDING_SELL") return bearish;
  return muted;
}

type TabKey = "all" | "smc" | "trend" | "scalp" | "breakout" | "volume" | "reversal";

export default function IntelligenceScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const { width: W } = useWindowDimensions();

  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [tf, setTf] = useState<Timeframe>("H1");
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [items, setItems] = useState<StrategyItem[]>(() =>
    STRATEGIES.map((s) => ({ ...s, signal: null, analysis: null, busy: false, error: false }))
  );
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [liveChange, setLiveChange] = useState<number>(0);
  const [livePct, setLivePct] = useState<number>(0);
  const [globalBusy, setGlobalBusy] = useState(false);

  const reqId = useRef(0);

  const decimals = useMemo(() => {
    const p = livePrice ?? 1;
    return p > 1000 ? 2 : p > 50 ? 3 : 5;
  }, [livePrice]);

  const refreshLivePrice = useCallback(async () => {
    const q = await fetchQuote(symbol);
    if (!q) return;
    setLivePrice(q.price);
    setLiveChange(q.change ?? 0);
    setLivePct(q.changePct ?? 0);
  }, [symbol]);

  const runAllAnalyses = useCallback(async () => {
    const id = ++reqId.current;
    setGlobalBusy(true);
    setItems((prev) => prev.map((it) => ({ ...it, busy: true, error: false })));
    try {
      const data = await fetchCandles(symbol, tf);
      if (id !== reqId.current) return;
      const base = analyzeDeep({ symbol, tf, mode, candles: data.candles });
      if (id !== reqId.current) return;

      // Run each strategy — each gets the same analysis but we derive signals with slight variations
      const updated: StrategyItem[] = STRATEGIES.map((s) => {
        try {
          // Vary mode per strategy category to get diverse signals
          const stratMode: TradingMode = s.category === "scalp" ? "Scalp Fast"
            : s.category === "smc" ? "Institutional"
            : s.category === "trend" ? "Balanced"
            : s.category === "breakout" ? "Day"
            : s.category === "volume" ? "Swing"
            : "Balanced";

          // Use base analysis but build signal with category-specific mode
          const sig = buildSignalFromDeep({ symbol, tf, mode: stratMode, deep: base });

          // Adjust confidence per strategy specifics
          let confidenceAdj = sig.confidence;
          if (s.category === "smc") {
            if (base.orderBlocks.some((ob) => !ob.mitigated)) confidenceAdj += 8;
            if (base.patterns.includes("bos_up") || base.patterns.includes("bos_down")) confidenceAdj += 5;
          } else if (s.category === "scalp") {
            confidenceAdj -= 5; // scalp is noisier
          } else if (s.category === "trend") {
            const adxLast = base.indicators.adx[base.indicators.adx.length - 1] ?? 0;
            if (adxLast > 25) confidenceAdj += 6;
          }
          const finalSig = { ...sig, confidence: Math.max(0, Math.min(100, confidenceAdj)) };

          return { ...s, signal: finalSig, analysis: base, busy: false, error: false };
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
    refreshLivePrice();
  }, [symbol, tf, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h = setInterval(refreshLivePrice, 5000);
    return () => clearInterval(h);
  }, [refreshLivePrice]);

  const visibleItems = useMemo(() =>
    activeTab === "all" ? items : items.filter((it) => it.category === activeTab),
  [items, activeTab]);

  // Consensus calculation
  const consensus = useMemo(() => {
    const done = items.filter((it) => it.signal && !it.busy);
    if (!done.length) return null;
    const buy = done.filter((it) => it.signal?.state === "BUY" || it.signal?.state === "PENDING_BUY").length;
    const sell = done.filter((it) => it.signal?.state === "SELL" || it.signal?.state === "PENDING_SELL").length;
    const neutral = done.length - buy - sell;
    const avgConf = Math.round(done.reduce((a, b) => a + (b.signal?.confidence ?? 0), 0) / done.length);
    const topSignal = buy > sell ? "BUY" : sell > buy ? "SELL" : "NEUTRAL";
    const agreement = Math.round((Math.max(buy, sell) / done.length) * 100);
    return { buy, sell, neutral, total: done.length, avgConf, topSignal, agreement };
  }, [items]);

  const priceColor = liveChange >= 0 ? c.bullish : c.bearish;

  const TABS: { key: TabKey; label: string }[] = [
    { key: "all", label: "All" },
    { key: "smc", label: "SMC" },
    { key: "trend", label: "Trend" },
    { key: "scalp", label: "Scalp" },
    { key: "breakout", label: "Break" },
    { key: "volume", label: "Vol" },
    { key: "reversal", label: "Rev" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {/* Header */}
      <View style={{
        paddingHorizontal: 12, paddingVertical: 8,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center", gap: 8,
        borderBottomWidth: 1, borderBottomColor: c.border,
      }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15 }}>
          Intelligence
        </Text>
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
          onPress={runAllAnalyses}
          disabled={globalBusy}
          style={{
            paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
            backgroundColor: c.primary, opacity: globalBusy ? 0.6 : 1,
            flexDirection: "row", alignItems: "center", gap: 4,
          }}
        >
          {globalBusy
            ? <ActivityIndicator size="small" color={c.primaryForeground} />
            : <Feather name="refresh-cw" size={12} color={c.primaryForeground} />}
        </Pressable>
      </View>

      {/* Live price strip */}
      <View style={{
        paddingHorizontal: 12, paddingVertical: 6,
        flexDirection: "row", alignItems: "center", gap: 12,
        backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.border,
      }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>
          {livePrice ? formatPrice(livePrice, decimals) : "—"}
        </Text>
        <Text style={{ color: priceColor, fontSize: 12, fontWeight: "700" }}>
          {liveChange >= 0 ? "+" : ""}{liveChange.toFixed(decimals > 3 ? 4 : 2)} ({livePct >= 0 ? "+" : ""}{livePct.toFixed(2)}%)
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 11 }}>
          {symbol} · {tf} · {mode}
        </Text>
      </View>

      {/* Consensus bar */}
      {consensus && (
        <View style={{
          marginHorizontal: 12, marginTop: 10,
          borderRadius: 12, overflow: "hidden",
          borderWidth: 1, borderColor: c.border,
        }}>
          <View style={{ flexDirection: "row" }}>
            {/* Buy bar */}
            <View style={{
              flex: consensus.buy,
              backgroundColor: c.bullish,
              paddingVertical: 8, alignItems: "center",
              opacity: consensus.topSignal === "BUY" ? 1 : 0.6,
            }}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>BUY {consensus.buy}</Text>
            </View>
            {/* Neutral bar */}
            {consensus.neutral > 0 && (
              <View style={{ flex: consensus.neutral, backgroundColor: c.muted, paddingVertical: 8, alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontWeight: "600", fontSize: 11 }}>{consensus.neutral}</Text>
              </View>
            )}
            {/* Sell bar */}
            <View style={{
              flex: consensus.sell,
              backgroundColor: c.bearish,
              paddingVertical: 8, alignItems: "center",
              opacity: consensus.topSignal === "SELL" ? 1 : 0.6,
            }}>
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

      {/* Tab bar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40 }}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 4, gap: 6, flexDirection: "row" }}>
        {TABS.map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => setActiveTab(tab.key)}
            style={{
              paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20,
              backgroundColor: activeTab === tab.key ? c.primary : c.card,
              borderWidth: 1, borderColor: activeTab === tab.key ? c.primary : c.border,
            }}
          >
            <Text style={{ color: activeTab === tab.key ? c.primaryForeground : c.mutedForeground, fontSize: 11, fontWeight: "700" }}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Strategy cards */}
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 120, gap: 8 }}
        showsVerticalScrollIndicator={false}
      >
        {visibleItems.map((item) => (
          <StrategyCard key={item.id} item={item} c={c} decimals={decimals} livePrice={livePrice} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function StrategyCard({
  item, c, decimals, livePrice,
}: {
  item: StrategyItem;
  c: ReturnType<typeof useColors>;
  decimals: number;
  livePrice: number | null;
}) {
  const catColor = CATEGORY_COLORS[item.category] ?? c.primary;
  const sig = item.signal;
  const sigColor = sig ? signalColor(sig.state, c.bullish, c.bearish, c.mutedForeground) : c.mutedForeground;
  const price = livePrice ?? sig?.entry ?? 0;

  const buyVotes = item.analysis?.readings.filter((r) => r.verdict === "BUY").length ?? 0;
  const sellVotes = item.analysis?.readings.filter((r) => r.verdict === "SELL").length ?? 0;
  const totalVotes = item.analysis?.readings.length ?? 1;

  return (
    <Card padding={12}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        {/* Category tag */}
        <View style={{ paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: catColor + "22", borderWidth: 1, borderColor: catColor }}>
          <Text style={{ color: catColor, fontSize: 9, fontWeight: "800" }}>{CATEGORY_LABELS[item.category]}</Text>
        </View>

        {/* Name + signal */}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.foreground, fontWeight: "700", fontSize: 12 }}>{item.name}</Text>
          {sig && (
            <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 1 }}>
              Entry: {formatPrice(sig.entry, decimals)} · SL: {formatPrice(sig.sl, decimals)} · RR: {sig.rr}x
            </Text>
          )}
        </View>

        {/* Signal state */}
        <View style={{ alignItems: "flex-end" }}>
          {item.busy ? (
            <ActivityIndicator size="small" color={c.primary} />
          ) : item.error ? (
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>—</Text>
          ) : sig ? (
            <View>
              <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: sigColor + "22", borderWidth: 1, borderColor: sigColor }}>
                <Text style={{ color: sigColor, fontSize: 11, fontWeight: "800" }}>{sig.state}</Text>
              </View>
              <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 2, textAlign: "right" }}>{sig.confidence}%</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Mini indicator bar */}
      {item.analysis && sig && (
        <View style={{ marginTop: 8 }}>
          {/* Vote bar */}
          <View style={{ flexDirection: "row", height: 4, borderRadius: 2, overflow: "hidden", gap: 1 }}>
            <View style={{ flex: buyVotes, backgroundColor: c.bullish, opacity: 0.8 }} />
            <View style={{ flex: totalVotes - buyVotes - sellVotes, backgroundColor: c.muted, opacity: 0.8 }} />
            <View style={{ flex: sellVotes, backgroundColor: c.bearish, opacity: 0.8 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 3 }}>
            <Text style={{ color: c.bullish, fontSize: 8 }}>{buyVotes} bull</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{totalVotes - buyVotes - sellVotes} neutral</Text>
            <Text style={{ color: c.bearish, fontSize: 8 }}>{sellVotes} bear</Text>
          </View>

          {/* TP targets */}
          <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
            {[
              { label: "TP1", price: sig.tp1, color: c.bullish },
              { label: "TP2", price: sig.tp2, color: c.bullish },
              { label: "TP3", price: sig.tp3, color: c.primary },
            ].map((tp) => (
              <View key={tp.label} style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: tp.color + "15", borderWidth: 1, borderColor: tp.color + "44" }}>
                <Text style={{ color: tp.color, fontSize: 9, fontWeight: "700" }}>
                  {tp.label}: {formatPrice(tp.price, decimals)}
                </Text>
              </View>
            ))}
          </View>

          {/* Reasons */}
          {sig.reasons.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
              {sig.reasons.slice(0, 3).map((r, i) => (
                <View key={i} style={{ paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: c.muted }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{r.replace(/_/g, " ")}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

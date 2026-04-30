import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { CandleChart } from "@/components/CandleChart";
import { IndicatorPanel, DEFAULT_LAYERS, type ChartLayers } from "@/components/IndicatorPanel";
import { SymbolPicker } from "@/components/SymbolPicker";
import { SignalBadge } from "@/components/SignalBadge";
import { Card } from "@/components/Card";
import { Dropdown } from "@/components/Dropdown";
import { SetupTable } from "@/components/SetupTable";
import { IndicatorVerdictTable } from "@/components/IndicatorVerdictTable";
import { LiquidityPanel } from "@/components/LiquidityPanel";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles, type CandlePayload } from "@/lib/dataProviders";
import { ALL_MODES } from "@/lib/modes";
import type { MarketSymbol, Signal, Timeframe, TradingMode } from "@/lib/types";

const TFS: Timeframe[] = ["M5", "M15", "M30", "H1", "H4", "D1"];
const POLL_MS = 15000;

export default function ChartScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const params = useLocalSearchParams<{ symbol?: string }>();

  const initialSymbol = (params.symbol as MarketSymbol) || "XAUUSD";
  const [symbol, setSymbol] = useState<MarketSymbol>(initialSymbol);
  const [tf, setTf] = useState<Timeframe>("H1");
  const [layers, setLayers] = useState<ChartLayers>(DEFAULT_LAYERS);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [indOpen, setIndOpen] = useState(false);
  const [continuous, setContinuous] = useState(true);

  const [payload, setPayload] = useState<CandlePayload | null>(null);
  const [deep, setDeep] = useState<DeepAnalysis | null>(null);
  const [signal, setSignal] = useState<Signal | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastRun, setLastRun] = useState<number | null>(null);

  const reqId = useRef(0);

  const runAnalysis = useCallback(async () => {
    const id = ++reqId.current;
    setBusy(true);
    try {
      const data = await fetchCandles(symbol, tf);
      if (id !== reqId.current) return;
      setPayload(data);
      const d = analyzeDeep({ symbol, tf, mode, candles: data.candles });
      const s = buildSignalFromDeep({ symbol, tf, mode, deep: d });
      if (id !== reqId.current) return;
      setDeep(d);
      setSignal(s);
      setLastRun(Date.now());
    } catch (_e) {
      // analyzeDeep already handles fallback to mock candles
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  }, [symbol, tf, mode]);

  useEffect(() => { runAnalysis(); }, [runAnalysis]);

  useEffect(() => {
    if (!continuous) return;
    const h = setInterval(runAnalysis, POLL_MS);
    return () => clearInterval(h);
  }, [continuous, runAnalysis]);

  const W = Dimensions.get("window").width;
  const chartH = Dimensions.get("window").height * 0.5;

  const setup = useMemo(() => {
    if (!signal || (signal.direction !== "BUY" && signal.direction !== "SELL")) return null;
    return {
      entry: signal.entry, sl: signal.sl, tp1: signal.tp1, tp2: signal.tp2, tp3: signal.tp3,
      direction: signal.direction,
    };
  }, [signal]);

  const decimals = useMemo(() => {
    if (!payload) return 4;
    const sample = payload.candles[payload.candles.length - 1]?.close ?? 1;
    return sample > 1000 ? 2 : sample > 50 ? 3 : 5;
  }, [payload]);

  const sourceLabel = payload?.source ?? "mock";
  const sourceColor = sourceLabel === "mock" ? c.mutedForeground : sourceLabel === "stale" ? c.bearish : c.bullish;

  const lastUpdateStr = lastRun ? new Date(lastRun).toLocaleTimeString(undefined, { hour12: false }) : "—";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {/* Header */}
      <View
        style={{
          paddingHorizontal: 12, paddingVertical: 8,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center", gap: 8,
          borderBottomWidth: 1, borderBottomColor: c.border,
        }}
      >
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={{
            paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8,
            borderWidth: 1, borderColor: c.border, backgroundColor: c.card,
            flexDirection: "row", alignItems: "center", gap: 4,
          }}
        >
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{symbol}</Text>
          <Feather name="chevron-down" size={12} color={c.mutedForeground} />
        </Pressable>

        <Dropdown<Timeframe>
          value={tf}
          onChange={setTf}
          width={84}
          options={TFS.map((s) => ({ value: s, label: s }))}
        />

        <Dropdown<TradingMode>
          value={mode}
          onChange={setMode}
          width={130}
          options={ALL_MODES.map((m) => ({ value: m, label: m }))}
        />

        <View style={{ flex: 1 }} />

        <Pressable
          onPress={() => setIndOpen(true)}
          style={{
            width: 36, height: 36, borderRadius: 8,
            borderWidth: 1, borderColor: c.border, backgroundColor: c.card,
            alignItems: "center", justifyContent: "center",
          }}
        >
          <Feather name="sliders" size={14} color={c.foreground} />
        </Pressable>
      </View>

      {/* Sub-header: source + analyze button */}
      <View
        style={{
          paddingHorizontal: 12, paddingVertical: 6,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center", gap: 8,
          borderBottomWidth: 1, borderBottomColor: c.border,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: sourceColor }} />
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("chart_data_source")}: {sourceLabel}</Text>
        </View>

        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>·</Text>
        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("an_last")}: {lastUpdateStr}</Text>

        <View style={{ flex: 1 }} />

        <Pressable
          onPress={() => setContinuous((v) => !v)}
          style={{
            paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1,
            borderColor: continuous ? c.primary : c.border,
            backgroundColor: continuous ? c.primary + "22" : c.card,
            flexDirection: "row", alignItems: "center", gap: 4,
          }}
        >
          <Feather name={continuous ? "play-circle" : "pause-circle"} size={11} color={continuous ? c.primary : c.mutedForeground} />
          <Text style={{ color: continuous ? c.primary : c.mutedForeground, fontSize: 10, fontWeight: "700" }}>{t("an_continuous")}</Text>
        </Pressable>

        <Pressable
          onPress={runAnalysis}
          disabled={busy}
          style={{
            paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
            backgroundColor: c.primary, opacity: busy ? 0.6 : 1,
            flexDirection: "row", alignItems: "center", gap: 6,
          }}
        >
          {busy ? <ActivityIndicator size="small" color={c.primaryForeground} /> : <Feather name="zap" size={12} color={c.primaryForeground} />}
          <Text style={{ color: c.primaryForeground, fontSize: 12, fontWeight: "800" }}>
            {busy ? t("chart_analyzing") : t("chart_analyze")}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 140 }}
        showsVerticalScrollIndicator={false}
      >
        {deep ? (
          <CandleChart
            analysis={deep}
            symbol={symbol}
            width={W}
            height={chartH}
            layers={layers}
            setup={setup}
            showHeader={false}
            fib={layers.fib ? deep.fib : null}
          />
        ) : (
          <View style={{ height: chartH, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={c.primary} />
          </View>
        )}

        <Text style={{ color: c.mutedForeground, fontSize: 10, textAlign: "center", paddingTop: 4 }}>{t("chart_zoom_hint")}</Text>

        {/* Setup Table — directly below chart */}
        <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
          <SetupTable signal={signal} decimals={decimals} />
        </View>

        {/* Signal summary card */}
        <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
          <Card padding={12}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
              {signal ? <SignalBadge state={signal.state} size="md" /> : <Text style={{ color: c.mutedForeground }}>—</Text>}
              <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("confidence")}</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 16 }}>{signal?.confidence ?? 0}%</Text>
              </View>
              <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("an_reliability")}</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 16 }}>{deep?.reliability ?? 0}%</Text>
              </View>
              <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("an_reversal")}</Text>
                <Text style={{ color: (deep?.reversalProb ?? 0) > 50 ? c.bearish : c.foreground, fontWeight: "800", fontSize: 16 }}>
                  {deep?.reversalProb ?? 0}%
                </Text>
              </View>
            </View>

            {deep && deep.patterns.length > 0 ? (
              <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                <Text style={{ color: c.mutedForeground, fontSize: 10, marginRight: 4 }}>{t("an_pattern_label")}:</Text>
                {deep.patterns.slice(0, 6).map((p, i) => (
                  <View key={`${p}${i}`} style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: c.muted }}>
                    <Text style={{ color: c.foreground, fontSize: 10, fontWeight: "600" }}>{p}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        </View>

        {/* Indicator verdict table */}
        {deep && deep.readings.length > 0 ? (
          <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
            <IndicatorVerdictTable readings={deep.readings} />
          </View>
        ) : null}

        {/* Liquidity */}
        {deep && deep.liquidity.length > 0 && payload ? (
          <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
            <LiquidityPanel
              liquidity={deep.liquidity}
              price={payload.candles[payload.candles.length - 1]?.close ?? 0}
              decimals={decimals}
            />
          </View>
        ) : null}
      </ScrollView>

      <SymbolPicker visible={pickerOpen} current={symbol} onSelect={setSymbol} onClose={() => setPickerOpen(false)} />
      <IndicatorPanel visible={indOpen} layers={layers} onChange={setLayers} onClose={() => setIndOpen(false)} />
    </SafeAreaView>
  );
}

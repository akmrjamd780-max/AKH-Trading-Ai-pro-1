import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions,
} from "react-native";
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
import { SentimentGauge } from "@/components/SentimentGauge";
import { PatternOverlay } from "@/components/PatternOverlay";
import { VolumeProfile } from "@/components/VolumeProfile";
import { HeikinAshiChart } from "@/components/HeikinAshiChart";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles, type CandlePayload } from "@/lib/dataProviders";
import { useLivePrice } from "@/contexts/LivePriceContext";
import { ALL_MODES } from "@/lib/modes";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol, Signal, Timeframe, TradingMode } from "@/lib/types";

const TFS: Timeframe[] = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
const POLL_MS = 15_000;

export default function ChartScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const params = useLocalSearchParams<{ symbol?: string }>();
  const { width: W, height: screenH } = useWindowDimensions();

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

  // Dynamic chart height: 40% of screen (within 35-45%)
  const chartH = Math.round(screenH * 0.40);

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
      // Seed live price from candle data
      // live price comes from LivePriceContext — no local seeding needed
    } catch (_e) {
      /* silent — fallback to mock candles in analysisEngine */
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  }, [symbol, tf, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live price from unified context (shared across all screens)
  const liveQ = useLivePrice(symbol);
  const livePrice = liveQ?.price ?? payload?.candles[payload.candles.length - 1]?.close ?? null;
  const liveChange = liveQ?.change ?? 0;
  const livePctChange = liveQ?.changePct ?? 0;
  const liveSource = liveQ?.source ?? payload?.source ?? "—";

  useEffect(() => {
    setDeep(null);
    setSignal(null);
    setPayload(null);
    runAnalysis();
  }, [symbol, tf, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!continuous) return;
    const h = setInterval(runAnalysis, POLL_MS);
    return () => clearInterval(h);
  }, [continuous, runAnalysis]);

  const setup = useMemo(() => {
    if (!signal || (signal.direction !== "BUY" && signal.direction !== "SELL")) return null;
    return { entry: signal.entry, sl: signal.sl, tp1: signal.tp1, tp2: signal.tp2, tp3: signal.tp3, direction: signal.direction };
  }, [signal]);

  const decimals = useMemo(() => {
    const sample = livePrice ?? payload?.candles[payload.candles.length - 1]?.close ?? 1;
    return sample > 1000 ? 2 : sample > 50 ? 3 : 5;
  }, [livePrice, payload]);

  const displayPrice = livePrice ?? payload?.candles[payload.candles.length - 1]?.close;
  const priceColor = liveChange >= 0 ? c.bullish : c.bearish;
  const sourceColor = liveSource === "instaforex" ? c.bullish : liveSource === "yahoo" ? c.primary : liveSource === "binance" ? "#F7931A" : c.mutedForeground;
  const lastUpdateStr = lastRun ? new Date(lastRun).toLocaleTimeString(undefined, { hour12: false }) : "—";

  const activeKillZone = deep?.killZones.find((kz) => kz.active);
  const pdZone = deep?.premiumDiscount;
  const pdColor = pdZone?.currentZone === "discount" ? c.bullish : pdZone?.currentZone === "premium" ? c.bearish : c.mutedForeground;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {/* Header Row */}
      <View style={{
        paddingHorizontal: 12, paddingVertical: 6,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center", gap: 8,
        borderBottomWidth: 1, borderBottomColor: c.border,
      }}>
        {/* Symbol picker button */}
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={{
            paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
            borderWidth: 1, borderColor: c.border, backgroundColor: c.card,
            flexDirection: "row", alignItems: "center", gap: 4, minWidth: 90,
          }}
        >
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{symbol}</Text>
          <Feather name="chevron-down" size={11} color={c.mutedForeground} />
        </Pressable>

        <Dropdown<Timeframe>
          value={tf} onChange={setTf} width={68}
          options={TFS.map((s) => ({ value: s, label: s }))}
        />

        <Dropdown<TradingMode>
          value={mode} onChange={setMode} width={110}
          options={ALL_MODES.map((m) => ({ value: m, label: m }))}
        />

        <View style={{ flex: 1 }} />

        {/* Indicator toggle */}
        <Pressable
          onPress={() => setIndOpen(true)}
          style={{
            width: 34, height: 34, borderRadius: 8,
            borderWidth: 1, borderColor: c.border, backgroundColor: c.card,
            alignItems: "center", justifyContent: "center",
          }}
        >
          <Feather name="sliders" size={14} color={c.foreground} />
        </Pressable>
      </View>

      {/* Live Price Banner */}
      <View style={{
        paddingHorizontal: 12, paddingVertical: 5,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center", justifyContent: "space-between",
        backgroundColor: c.card,
        borderBottomWidth: 1, borderBottomColor: c.border,
      }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {/* Live dot */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: sourceColor }} />
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{liveSource.toUpperCase()}</Text>
          </View>

          {/* Current price */}
          {displayPrice ? (
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
              {formatPrice(symbol, displayPrice)}
            </Text>
          ) : (
            <ActivityIndicator size="small" color={c.mutedForeground} />
          )}

          {/* Change */}
          <Text style={{ color: priceColor, fontSize: 11, fontWeight: "700" }}>
            {liveChange >= 0 ? "+" : ""}{liveChange.toFixed(decimals > 3 ? 4 : 2)}
            {" "}({livePctChange >= 0 ? "+" : ""}{livePctChange.toFixed(2)}%)
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {/* Premium/Discount badge */}
          {pdZone && (
            <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: pdColor + "22" }}>
              <Text style={{ color: pdColor, fontSize: 9, fontWeight: "700" }}>
                {pdZone.currentZone === "premium" ? "PREMIUM" : pdZone.currentZone === "discount" ? "DISCOUNT" : "EQ"}
                {" "}{Math.abs(pdZone.currentPct)}%
              </Text>
            </View>
          )}
          {/* Kill zone badge */}
          {activeKillZone && (
            <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: activeKillZone.color + "33" }}>
              <Text style={{ color: activeKillZone.color, fontSize: 9, fontWeight: "700" }}>
                {activeKillZone.name.toUpperCase()} KZ
              </Text>
            </View>
          )}

          {/* Analyze controls */}
          <Pressable
            onPress={() => setContinuous((v) => !v)}
            style={{
              paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, borderWidth: 1,
              borderColor: continuous ? c.primary : c.border,
              backgroundColor: continuous ? c.primary + "22" : c.card,
              flexDirection: "row", alignItems: "center", gap: 3,
            }}
          >
            <Feather name={continuous ? "play-circle" : "pause-circle"} size={10} color={continuous ? c.primary : c.mutedForeground} />
            <Text style={{ color: continuous ? c.primary : c.mutedForeground, fontSize: 9, fontWeight: "700" }}>
              {t("an_continuous")}
            </Text>
          </Pressable>

          <Pressable
            onPress={runAnalysis}
            disabled={busy}
            style={{
              paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
              backgroundColor: c.primary, opacity: busy ? 0.6 : 1,
              flexDirection: "row", alignItems: "center", gap: 5,
            }}
          >
            {busy
              ? <ActivityIndicator size="small" color={c.primaryForeground} />
              : <Feather name="zap" size={11} color={c.primaryForeground} />}
            <Text style={{ color: c.primaryForeground, fontSize: 11, fontWeight: "800" }}>
              {busy ? t("chart_analyzing") : t("chart_analyze")}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Last analysis time */}
      <View style={{ paddingHorizontal: 12, paddingVertical: 3, backgroundColor: c.background }}>
        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>
          {t("an_last")}: {lastUpdateStr} · {payload?.source ?? "—"}
          {signal ? ` · ${t("confidence")}: ${signal.confidence}%` : ""}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        bounces={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Chart — 40% of screen height */}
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
            livePrice={livePrice ?? undefined}
          />
        ) : (
          <View style={{ height: chartH, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}>
            <ActivityIndicator color={c.primary} size="large" />
            <Text style={{ color: c.mutedForeground, marginTop: 8, fontSize: 12 }}>
              {t("chart_analyzing")}...
            </Text>
          </View>
        )}

        <Text style={{ color: c.mutedForeground, fontSize: 9, textAlign: "center", paddingVertical: 4 }}>
          {t("chart_zoom_hint")}
        </Text>

        {/* Setup Table */}
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <SetupTable signal={signal} decimals={decimals} />
        </View>

        {/* Signal Summary */}
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <Card padding={12}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              {signal ? <SignalBadge state={signal.state} size="md" /> : <Text style={{ color: c.mutedForeground }}>—</Text>}
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("confidence")}</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 15 }}>{signal?.confidence ?? 0}%</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("an_reliability")}</Text>
                <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 15 }}>{deep?.reliability ?? 0}%</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("an_reversal")}</Text>
                <Text style={{ color: (deep?.reversalProb ?? 0) > 50 ? c.bearish : c.foreground, fontWeight: "800", fontSize: 15 }}>
                  {deep?.reversalProb ?? 0}%
                </Text>
              </View>
            </View>

            {/* Order Block info */}
            {deep && deep.orderBlocks.filter((ob) => !ob.mitigated).length > 0 && (
              <View style={{ marginTop: 8 }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9, marginBottom: 4 }}>Order Blocks</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                  {deep.orderBlocks.filter((ob) => !ob.mitigated).slice(0, 4).map((ob, i) => (
                    <View key={i} style={{
                      paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6,
                      backgroundColor: ob.type === "bull" ? c.bullish + "22" : c.bearish + "22",
                      borderWidth: 1, borderColor: ob.type === "bull" ? c.bullish : c.bearish,
                    }}>
                      <Text style={{ color: ob.type === "bull" ? c.bullish : c.bearish, fontSize: 9, fontWeight: "700" }}>
                        {ob.type === "bull" ? "DEMAND" : "SUPPLY"} {ob.sweepOB ? "*" : ""}{ob.strength}★
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Patterns */}
            {deep && deep.patterns.length > 0 && (
              <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                <Text style={{ color: c.mutedForeground, fontSize: 9, marginRight: 4 }}>{t("an_pattern_label")}:</Text>
                {deep.patterns.slice(0, 5).map((p, i) => (
                  <View key={`${p}${i}`} style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 999, backgroundColor: c.muted }}>
                    <Text style={{ color: c.foreground, fontSize: 9, fontWeight: "600" }}>{p}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </View>

        {/* Indicator Verdict Table */}
        {deep && deep.readings.length > 0 && (
          <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
            <IndicatorVerdictTable readings={deep.readings} />
          </View>
        )}

        {/* Liquidity Monitor */}
        {deep && deep.liquidity.length > 0 && payload && (
          <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
            <LiquidityPanel
              liquidity={deep.liquidity}
              price={livePrice ?? payload.candles[payload.candles.length - 1]?.close ?? 0}
              decimals={decimals}
            />
          </View>
        )}

        {/* Market Sentiment */}
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <SentimentGauge symbol={symbol} />
        </View>

        {/* Pattern Detection */}
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <PatternOverlay symbol={symbol} timeframe={tf} />
        </View>

        {/* Volume Profile */}
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <VolumeProfile symbol={symbol} timeframe={tf} />
        </View>

        {/* Heikin-Ashi */}
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 }}>
          <HeikinAshiChart symbol={symbol} timeframe={tf} />
        </View>
      </ScrollView>

      <SymbolPicker visible={pickerOpen} current={symbol} onSelect={setSymbol} onClose={() => setPickerOpen(false)} />
      <IndicatorPanel visible={indOpen} layers={layers} onChange={setLayers} onClose={() => setIndOpen(false)} />
    </SafeAreaView>
  );
}

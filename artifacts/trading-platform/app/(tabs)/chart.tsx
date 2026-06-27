import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions, StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { CandleChart } from "@/components/CandleChart";
import { IndicatorPanel, DEFAULT_LAYERS, type ChartLayers } from "@/components/IndicatorPanel";
import { IndicatorManagerModal, ALL_INDICATORS, type ManagedIndicator } from "@/components/IndicatorManagerModal";
import { SupplyDemandPanel } from "@/components/SupplyDemandPanel";
import { SymbolPicker } from "@/components/SymbolPicker";
import { SignalBadge } from "@/components/SignalBadge";
import { Card } from "@/components/Card";
import { Dropdown } from "@/components/Dropdown";
import { SetupTable } from "@/components/SetupTable";
import { IndicatorVerdictTable } from "@/components/IndicatorVerdictTable";
import { LiquidityPanel } from "@/components/LiquidityPanel";
import { SentimentGauge } from "@/components/SentimentGauge";
import { TopBar } from "@/components/TopBar";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";

import { analyzeDeep, buildSignalFromDeep, type DeepAnalysis } from "@/lib/analysisEngine";
import { fetchCandles, type CandlePayload } from "@/lib/dataProviders";
import { useLivePrice } from "@/contexts/LivePriceContext";
import { ALL_MODES } from "@/lib/modes";
import { formatPrice } from "@/lib/format";
import { explainSignal } from "@/lib/explain";
import type { MarketSymbol, Signal, Timeframe, TradingMode } from "@/lib/types";
import { useAnalytics, getTopSignal, getRegimeLabel, getQualityLabel } from "@/lib/useAnalytics";

const TFS: Timeframe[] = ["M1", "M3", "M5", "M10", "M15", "M20", "M30", "M45", "H1", "H2", "H4", "D1", "W1", "MN"];
const POLL_MS = 15_000;

export default function ChartScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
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
  const [chartExpanded, setChartExpanded] = useState(false);
  const [indMgrOpen, setIndMgrOpen] = useState(false);
  const [managedInds, setManagedInds] = useState<ManagedIndicator[]>(ALL_INDICATORS);

  const [payload, setPayload] = useState<CandlePayload | null>(null);
  const [deep, setDeep] = useState<DeepAnalysis | null>(null);
  const [signal, setSignal] = useState<Signal | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastRun, setLastRun] = useState<number | null>(null);

  const reqId = useRef(0);

  // Chart height: 30% default, 45% when expanded
  const chartH = Math.round(screenH * (chartExpanded ? 0.45 : 0.30));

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
      /* silent */
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  }, [symbol, tf, mode]);

  const liveQ = useLivePrice(symbol);
  const livePrice = liveQ?.price ?? payload?.candles[payload.candles.length - 1]?.close ?? null;
  const liveChange = liveQ?.change ?? 0;
  const livePctChange = liveQ?.changePct ?? 0;
  const liveSource = liveQ?.source ?? payload?.source ?? "—";

  // ── Backend Analytics ───────────────────────────────────────────────────
  const tradeMode: "scalp" | "swing" = mode === "Scalp Fast" || mode === "Balanced" || mode === "Day" ? "scalp" : "swing";
  const { data: analyticsData, refresh: refreshAnalytics } = useAnalytics(symbol, tf, tradeMode, true);
  const topAnalyticsSignal = getTopSignal(analyticsData);

  useEffect(() => {
    setDeep(null); setSignal(null); setPayload(null);
    runAnalysis();
  }, [symbol, tf, mode]);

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
  const sourceColor = liveSource === "yahoo" ? c.primary : liveSource === "binance" ? "#F7931A" : c.bullish;
  const lastUpdateStr = lastRun ? new Date(lastRun).toLocaleTimeString(undefined, { hour12: false }) : "—";
  const activeKillZone = deep?.killZones.find((kz) => kz.active);
  const pdZone = deep?.premiumDiscount;
  const pdColor = pdZone?.currentZone === "discount" ? c.bullish : pdZone?.currentZone === "premium" ? c.bearish : c.mutedForeground;

  // Signal reasons
  const reasons = useMemo(() => {
    if (!signal || !deep) return [];
    try { return explainSignal(signal, language as "en" | "ar"); } catch { return []; }
  }, [signal, deep, language]);

  const isActionable = signal && ["BUY", "SELL"].includes(signal.state);
  const sigColor = signal?.state === "BUY" ? c.bullish : signal?.state === "SELL" ? c.bearish : c.mutedForeground;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={symbol} />

      {/* Toolbar — Row 1: symbol + actions */}
      <View style={[styles.toolbarRow, { borderBottomColor: "transparent", flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={[styles.symbolBtn, { borderColor: c.border, backgroundColor: c.card, flexDirection: isRTL ? "row-reverse" : "row" }]}
        >
          <Text style={[styles.symbolText, { color: c.foreground, fontFamily: "Inter_700Bold" }]}>{symbol}</Text>
          <Feather name="chevron-down" size={10} color={c.mutedForeground} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => setContinuous((v) => !v)}
          style={[styles.iconBtn, { borderColor: continuous ? c.primary : c.border, backgroundColor: continuous ? c.primary + "18" : c.card }]}
        >
          <Feather name={continuous ? "play-circle" : "pause-circle"} size={14} color={continuous ? c.primary : c.mutedForeground} />
        </Pressable>
        <Pressable onPress={() => setIndOpen(true)} style={[styles.iconBtn, { borderColor: c.border, backgroundColor: c.card }]}>
          <Feather name="sliders" size={14} color={c.foreground} />
        </Pressable>
        <Pressable onPress={() => setIndMgrOpen(true)} style={[styles.iconBtn, { borderColor: c.primary + "50", backgroundColor: c.primary + "12" }]}>
          <Feather name="layers" size={14} color={c.primary} />
        </Pressable>
        <Pressable
          onPress={runAnalysis}
          disabled={busy}
          style={[styles.analyzeBtn, { backgroundColor: c.primary, opacity: busy ? 0.6 : 1, flexDirection: isRTL ? "row-reverse" : "row" }]}
        >
          {busy ? <ActivityIndicator size="small" color={c.primaryForeground} /> : <Feather name="zap" size={12} color={c.primaryForeground} />}
          <Text style={[styles.analyzeBtnText, { color: c.primaryForeground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
            {busy ? (language === "ar" ? "..." : "...") : (language === "ar" ? "تحليل" : "Analyze")}
          </Text>
        </Pressable>
      </View>

      {/* Toolbar — Row 2: TF + Mode */}
      <View style={[styles.toolbarRow, { borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Text style={{ color: c.mutedForeground, fontSize: 10, fontFamily: "Inter_400Regular" }}>
          {language === "ar" ? "الإطار" : "TF"}
        </Text>
        <Dropdown<Timeframe> value={tf} onChange={setTf} width={58} options={TFS.map((s) => ({ value: s, label: s }))} />
        <View style={{ width: 1, height: 16, backgroundColor: c.border }} />
        <Text style={{ color: c.mutedForeground, fontSize: 10, fontFamily: "Inter_400Regular" }}>
          {language === "ar" ? "النمط" : "Mode"}
        </Text>
        <Dropdown<TradingMode> value={mode} onChange={setMode} width={110} options={ALL_MODES.map((m) => ({ value: m, label: m }))} />
        <View style={{ flex: 1 }} />
        <Text style={{ color: c.mutedForeground, fontSize: 9, fontFamily: "Inter_400Regular" }}>
          {lastUpdateStr}
        </Text>
      </View>

      {/* Live price bar */}
      <View style={[styles.priceBar, { backgroundColor: c.card, borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: sourceColor }} />
            <Text style={[styles.sourceText, { color: c.mutedForeground }]}>{liveSource.toUpperCase()}</Text>
          </View>
          {displayPrice ? (
            <Text style={[styles.priceValue, { color: c.foreground, fontFamily: "Inter_700Bold" }]}>
              {formatPrice(symbol, displayPrice)}
            </Text>
          ) : <ActivityIndicator size="small" color={c.mutedForeground} />}
          <Text style={[styles.changeValue, { color: priceColor, fontFamily: "Inter_600SemiBold" }]}>
            {liveChange >= 0 ? "+" : ""}{liveChange.toFixed(decimals > 3 ? 4 : 2)} ({livePctChange >= 0 ? "+" : ""}{livePctChange.toFixed(2)}%)
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {pdZone && (
            <View style={[styles.badge, { backgroundColor: pdColor + "22" }]}>
              <Text style={[styles.badgeText, { color: pdColor }]}>
                {pdZone.currentZone === "premium" ? "PREMIUM" : pdZone.currentZone === "discount" ? "DISCOUNT" : "EQ"} {Math.abs(pdZone.currentPct)}%
              </Text>
            </View>
          )}
          {activeKillZone && (
            <View style={[styles.badge, { backgroundColor: activeKillZone.color + "33" }]}>
              <Text style={[styles.badgeText, { color: activeKillZone.color }]}>{activeKillZone.name.toUpperCase()} KZ</Text>
            </View>
          )}
          <Text style={[styles.lastUpdateText, { color: c.mutedForeground }]}>
            {lastUpdateStr} · {signal ? `${signal.confidence}%` : "—"}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false} bounces={false}>
        {/* Chart with expand button */}
        <View style={{ position: "relative" }}>
          {deep ? (
            <CandleChart
              analysis={deep} symbol={symbol} width={W} height={chartH}
              layers={layers} setup={setup} showHeader={false}
              fib={layers.fib ? deep.fib : null} livePrice={livePrice ?? undefined}
            />
          ) : (
            <View style={{ height: chartH, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}>
              <ActivityIndicator color={c.primary} size="large" />
              <Text style={[styles.loadingText, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
                {language === "ar" ? "جارٍ التحليل..." : "Analyzing..."}
              </Text>
            </View>
          )}
          {/* Expand/collapse button */}
          <Pressable
            onPress={() => setChartExpanded((v) => !v)}
            style={[styles.expandBtn, { backgroundColor: c.card, borderColor: c.border, [isRTL ? "left" : "right"]: 8 }]}
          >
            <Feather name={chartExpanded ? "minimize-2" : "maximize-2"} size={13} color={c.foreground} />
          </Pressable>
        </View>

        <Text style={[styles.zoomHint, { color: c.mutedForeground }]}>
          {language === "ar" ? "ابسط إصبعين للتكبير · اسحب للتحريك" : "Pinch to zoom · drag to pan"}
        </Text>

        {/* Supply & Demand / S&R Panel */}
        {deep && (
          <SupplyDemandPanel
            orderBlocks={deep.orderBlocks}
            supportResistance={deep.zones.support.concat(deep.zones.resistance)}
            symbol={symbol}
            currentPrice={livePrice ?? undefined}
          />
        )}

        {/* Backend Analytics Panel */}
        {analyticsData && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.primary + "30" }}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <View style={{ width: 26, height: 26, borderRadius: 7, backgroundColor: c.primary + "18", alignItems: "center", justifyContent: "center" }}>
                  <Feather name="cpu" size={12} color={c.primary} />
                </View>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11 }}>
                  {language === "ar" ? "المحرك الذكي" : "AI Engine"}
                </Text>
                <View style={{ flex: 1, alignItems: isRTL ? "flex-start" : "flex-end" }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 8 }}>
                    {getRegimeLabel(analyticsData.market_regime.name, language as "en" | "ar")}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, alignItems: "center" }}>
                <View style={{ flex: 1, padding: 6, borderRadius: 8, backgroundColor: analyticsData.decision.action === "BUY" ? c.bullish + "18" : analyticsData.decision.action === "SELL" ? c.bearish + "18" : c.muted + "40", borderWidth: 1, borderColor: analyticsData.decision.action === "BUY" ? c.bullish + "40" : analyticsData.decision.action === "SELL" ? c.bearish + "40" : c.border, alignItems: "center" }}>
                  <Text style={{ color: analyticsData.decision.action === "BUY" ? c.bullish : analyticsData.decision.action === "SELL" ? c.bearish : c.mutedForeground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                    {analyticsData.decision.action}
                  </Text>
                  <Text style={{ color: c.mutedForeground, fontSize: 7 }}>
                    {analyticsData.decision.confidence}% · {getQualityLabel(analyticsData.decision.quality, language as "en" | "ar")}
                  </Text>
                </View>
                {topAnalyticsSignal && (
                  <View style={{ flex: 1, padding: 6, borderRadius: 8, backgroundColor: c.muted + "40", borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
                    <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10 }}>
                      {topAnalyticsSignal.engine.replace(/([A-Z])/g, " $1").trim()}
                    </Text>
                    <Text style={{ color: c.mutedForeground, fontSize: 7 }}>
                      {topAnalyticsSignal.direction} {topAnalyticsSignal.confidence}%
                    </Text>
                  </View>
                )}
                <View style={{ padding: 6, borderRadius: 8, backgroundColor: c.muted + "40", borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10 }}>
                    {analyticsData.confluence.overall}
                  </Text>
                  <Text style={{ color: c.mutedForeground, fontSize: 7 }}>
                    {language === "ar" ? "توافق" : "Confluence"}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Trade Execution Box */}
        {isActionable && signal && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <View style={[styles.executionBox, { backgroundColor: c.card, borderColor: sigColor + "40", borderWidth: 1.5 }]}>
              <View style={[styles.executionHeader, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: c.border }]}>
                <View style={[styles.directionBadge, { backgroundColor: sigColor + "18", borderColor: sigColor + "40" }]}>
                  <Feather name={signal.state === "BUY" ? "trending-up" : "trending-down"} size={14} color={sigColor} />
                  <Text style={[styles.directionText, { color: sigColor, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
                    {signal.state === "BUY" ? (language === "ar" ? "شراء" : "BUY") : (language === "ar" ? "بيع" : "SELL")}
                  </Text>
                </View>
                <Text style={[styles.executionTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
                  {language === "ar" ? "تفاصيل الصفقة" : "Trade Execution"}
                </Text>
                <View style={[styles.rrBadge, { backgroundColor: c.primary + "18" }]}>
                  <Text style={[styles.rrText, { color: c.primary, fontFamily: "Inter_700Bold" }]}>
                    R/R 1:{signal.rr.toFixed(1)}
                  </Text>
                </View>
              </View>
              <View style={[styles.executionGrid, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <ExecCell label={language === "ar" ? "الدخول" : "Entry"} value={formatPrice(symbol, signal.entry)} color={c.foreground} isRTL={isRTL} />
                <ExecCell label={language === "ar" ? "وقف الخسارة" : "Stop Loss"} value={formatPrice(symbol, signal.sl)} color={c.bearish} isRTL={isRTL} />
                <ExecCell label="TP 1" value={formatPrice(symbol, signal.tp1)} color={c.bullish} isRTL={isRTL} />
                {signal.tp2 > 0 && <ExecCell label="TP 2" value={formatPrice(symbol, signal.tp2)} color={c.bullish} isRTL={isRTL} />}
                {signal.tp3 > 0 && <ExecCell label="TP 3" value={formatPrice(symbol, signal.tp3)} color={c.bullish} isRTL={isRTL} />}
                <ExecCell label={language === "ar" ? "الثقة" : "Confidence"} value={`${signal.confidence}%`} color={c.primary} isRTL={isRTL} />
              </View>
            </View>
          </View>
        )}

        {/* Trade Reasons Box */}
        {isActionable && reasons.length > 0 && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <View style={[styles.reasonsBox, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={[styles.reasonsHeader, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: c.border }]}>
                <Feather name="info" size={14} color={c.primary} />
                <Text style={[styles.reasonsTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
                  {language === "ar" ? "أسباب الإشارة" : "Signal Reasons"}
                </Text>
              </View>
              <View style={{ gap: 6 }}>
                {reasons.map((reason, i) => (
                  <View key={i} style={[styles.reasonItem, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                    <View style={[styles.reasonDot, { backgroundColor: c.primary }]} />
                    <Text style={[styles.reasonText, { color: c.foreground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular", textAlign: isRTL ? "right" : "left" }]}>
                      {reason}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* Setup Table */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <SetupTable signal={signal} decimals={decimals} />
        </View>

        {/* Signal Summary */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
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

        {/* Indicator Verdict */}
        {deep && deep.readings.length > 0 && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <IndicatorVerdictTable readings={deep.readings} />
          </View>
        )}

        {/* Liquidity Monitor */}
        {deep && deep.liquidity.length > 0 && payload && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <LiquidityPanel
              liquidity={deep.liquidity}
              price={livePrice ?? payload.candles[payload.candles.length - 1]?.close ?? 0}
              decimals={decimals}
            />
          </View>
        )}

        {/* Sentiment */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <SentimentGauge symbol={symbol} />
        </View>
      </ScrollView>

      <SymbolPicker visible={pickerOpen} current={symbol} onSelect={setSymbol} onClose={() => setPickerOpen(false)} />
      <IndicatorPanel visible={indOpen} layers={layers} onChange={setLayers} onClose={() => setIndOpen(false)} />
      <IndicatorManagerModal visible={indMgrOpen} indicators={managedInds} onUpdate={setManagedInds} onClose={() => setIndMgrOpen(false)} />
    </SafeAreaView>
  );
}

function ExecCell({ label, value, color, isRTL }: { label: string; value: string; color: string; isRTL: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.execCell, { borderRightColor: c.border, alignItems: isRTL ? "flex-end" : "flex-start" }]}>
      <Text style={[styles.execLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>{label}</Text>
      <Text style={[styles.execValue, { color, fontFamily: "Inter_700Bold" }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbarRow: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    gap: 6,
  },
  symbolBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minWidth: 80,
  },
  symbolText: {
    fontSize: 13,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  analyzeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  analyzeBtnText: {
    fontSize: 11,
  },
  priceBar: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: "space-between",
    alignItems: "center",
  },
  sourceText: {
    fontSize: 9,
    fontFamily: "Inter_500Medium",
  },
  priceValue: {
    fontSize: 16,
  },
  changeValue: {
    fontSize: 11,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
  },
  lastUpdateText: {
    fontSize: 9,
    fontFamily: "Inter_400Regular",
  },
  loadingText: {
    fontSize: 12,
    marginTop: 8,
  },
  expandBtn: {
    position: "absolute",
    bottom: 8,
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomHint: {
    fontSize: 9,
    textAlign: "center",
    paddingVertical: 4,
    fontFamily: "Inter_400Regular",
  },
  executionBox: {
    borderRadius: 12,
    overflow: "hidden",
  },
  executionHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "space-between",
  },
  directionBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  directionText: {
    fontSize: 13,
  },
  executionTitle: {
    fontSize: 14,
  },
  rrBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rrText: {
    fontSize: 12,
  },
  executionGrid: {
    flexWrap: "wrap",
    padding: 8,
  },
  execCell: {
    width: "33.33%",
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  execLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  execValue: {
    fontSize: 13,
  },
  reasonsBox: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  reasonsHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    gap: 8,
  },
  reasonsTitle: {
    fontSize: 14,
  },
  reasonItem: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    alignItems: "flex-start",
    gap: 8,
  },
  reasonDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 7,
    flexShrink: 0,
  },
  reasonText: {
    fontSize: 13,
    flex: 1,
    lineHeight: 20,
  },
});

import { useMemo, useState } from "react";
import { View, Text, Dimensions, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";

import { CandleChart } from "@/components/CandleChart";
import { TimeframeBar } from "@/components/TimeframeBar";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { SymbolPicker } from "@/components/SymbolPicker";
import { IndicatorPanel, DEFAULT_LAYERS, type ChartLayers } from "@/components/IndicatorPanel";
import { SignalBadge } from "@/components/SignalBadge";
import { Card } from "@/components/Card";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { analyze, generateSignal } from "@/lib/strategy";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol, Timeframe } from "@/lib/types";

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
  const [showSetup, setShowSetup] = useState(true);

  const analysis = useMemo(() => analyze(symbol, tf, mode), [symbol, tf, mode]);
  const signal = useMemo(() => generateSignal(symbol, tf, mode, analysis), [symbol, tf, mode, analysis]);

  const W = Dimensions.get("window").width;
  const chartH = Dimensions.get("window").height * 0.55;

  const setup =
    showSetup && (signal.direction === "BUY" || signal.direction === "SELL")
      ? {
          entry: signal.entry,
          sl: signal.sl,
          tp1: signal.tp1,
          tp2: signal.tp2,
          tp3: signal.tp3,
          direction: signal.direction,
        }
      : null;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {/* Header bar */}
      <View
        style={{
          paddingHorizontal: 14,
          paddingVertical: 8,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: c.border,
        }}
      >
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={{
            flexDirection: isRTL ? "row-reverse" : "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 6,
            backgroundColor: c.card,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{symbol}</Text>
          <SymbolView name="chevron.down" size={10} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>▾</Text>} />
        </Pressable>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6 }}>
          <Pressable
            onPress={() => setShowSetup((v) => !v)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              backgroundColor: showSetup ? c.primary : c.card,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: showSetup ? c.primary : c.border,
            }}
          >
            <Text style={{ color: showSetup ? c.primaryForeground : c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
              {t("signals_setup")}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setIndOpen(true)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              backgroundColor: c.card,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: c.border,
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              gap: 4,
            }}
          >
            <SymbolView name="slider.horizontal.3" size={12} tintColor={c.foreground} fallback={<Text style={{ color: c.foreground }}>·</Text>} />
            <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>{t("chart_indicators")}</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <TimeframeBar value={tf} onChange={setTf} />
      </View>

      <CandleChart analysis={analysis} symbol={symbol} width={W} height={chartH} layers={layers} setup={setup} showHeader />

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <ModeSwitcher value={mode} onChange={setMode} />
        </View>

        {/* Signal preview */}
        <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
          <Card padding={14}>
            <View
              style={{
                flexDirection: isRTL ? "row-reverse" : "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
              <SignalBadge state={signal.state} size="md" />
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                {t("confidence")}: {signal.confidence}%
              </Text>
            </View>
            {signal.direction === "NEUTRAL" ? (
              <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{t("no_signal")}</Text>
            ) : (
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", gap: 8 }}>
                {[
                  { l: t("entry"), v: formatPrice(symbol, signal.entry), col: c.foreground },
                  { l: t("sl"), v: formatPrice(symbol, signal.sl), col: c.bearish },
                  { l: t("tp1"), v: formatPrice(symbol, signal.tp1), col: c.bullish },
                  { l: t("tp2"), v: formatPrice(symbol, signal.tp2), col: c.bullish },
                  { l: t("tp3"), v: formatPrice(symbol, signal.tp3), col: c.bullish },
                  { l: t("rr"), v: String(signal.rr), col: c.primary },
                ].map((r) => (
                  <View
                    key={r.l}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      backgroundColor: c.muted,
                      borderRadius: 8,
                      minWidth: 90,
                    }}
                  >
                    <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{r.l}</Text>
                    <Text style={{ color: r.col, fontFamily: "Inter_700Bold", fontSize: 13, marginTop: 2 }}>{r.v}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </View>
      </ScrollView>

      <SymbolPicker visible={pickerOpen} current={symbol} onSelect={setSymbol} onClose={() => setPickerOpen(false)} />
      <IndicatorPanel visible={indOpen} layers={layers} onChange={setLayers} onClose={() => setIndOpen(false)} />
    </SafeAreaView>
  );
}

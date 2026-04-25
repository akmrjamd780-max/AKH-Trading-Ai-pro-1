import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { generateCandles } from "@/lib/mockData";
import { generateSignal } from "@/lib/strategy";
import { getSignalExplanation } from "@/lib/explain";
import { CandleChart } from "@/components/CandleChart";
import { MarketSymbol, Timeframe } from "@/lib/types";

const TIMEFRAMES: Timeframe[] = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"];
const SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD", "ETHUSD", "US30", "NAS100"];

export default function ChartScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, language } = useLanguage();
  const { mode } = useTradingMode();

  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [timeframe, setTimeframe] = useState<Timeframe>("H1");

  const candles = React.useMemo(() => generateCandles(symbol, timeframe, 100), [symbol, timeframe]);
  const signal = React.useMemo(() => generateSignal(symbol, timeframe, mode, candles), [symbol, timeframe, mode, candles]);

  const { width } = Dimensions.get("window");
  const chartHeight = 350;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.symbolRow}>
          {SYMBOLS.map(s => (
            <TouchableOpacity key={s} onPress={() => setSymbol(s)} style={[styles.chip, symbol === s && { backgroundColor: colors.primary }]}>
              <Text style={{ color: symbol === s ? colors.primaryForeground : colors.text, fontWeight: "600" }}>{s}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tfRow}>
          {TIMEFRAMES.map(tf => (
            <TouchableOpacity key={tf} onPress={() => setTimeframe(tf)} style={[styles.chip, timeframe === tf && { backgroundColor: colors.secondary }]}>
              <Text style={{ color: colors.text, fontWeight: "600" }}>{tf}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={[styles.chartContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <CandleChart candles={candles} signal={signal} width={width - 32} height={chartHeight} />
      </View>

      <ScrollView style={styles.drawer}>
        <View style={[styles.signalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.signalHeader}>
            <Text style={[styles.signalTitle, { color: colors.text }]}>{t("signal." + signal.direction.toLowerCase())}</Text>
            {signal.state !== "NEUTRAL" && (
              <View style={[styles.badge, { backgroundColor: colors.primary + "20" }]}>
                <Text style={{ color: colors.primary, fontWeight: "700" }}>{signal.confidence}%</Text>
              </View>
            )}
          </View>
          <Text style={[styles.explanation, { color: colors.mutedForeground, textAlign: language === "ar" ? "right" : "left" }]}>
            {getSignalExplanation(signal, language)}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: 16, gap: 12 },
  symbolRow: { gap: 8 },
  tfRow: { gap: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: "transparent" },
  chartContainer: { marginHorizontal: 16, borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  drawer: { padding: 16 },
  signalCard: { padding: 16, borderRadius: 16, borderWidth: 1 },
  signalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  signalTitle: { fontSize: 24, fontWeight: "bold" },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  explanation: { fontSize: 15, lineHeight: 24 },
});

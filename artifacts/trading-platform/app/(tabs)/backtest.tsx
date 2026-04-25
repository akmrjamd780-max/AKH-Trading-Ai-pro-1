import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { MarketSymbol, Timeframe, TradingMode } from "@/lib/types";

const STRATEGIES = [
  "Scalp BOS+FVG",
  "Balanced Trend Pullback",
  "Institutional MTF Confluence",
  "Swing Pivot Reversal",
  "Gold Pullback XAUUSD"
];

const SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD", "ETHUSD", "US30", "NAS100"];
const TIMEFRAMES: Timeframe[] = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"];

export default function BacktestScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();

  const [strategy, setStrategy] = useState(STRATEGIES[0]);
  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [timeframe, setTimeframe] = useState<Timeframe>("H1");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<any>(null);

  const runBacktest = () => {
    setRunning(true);
    setResults(null);
    setTimeout(() => {
      // Deterministic mock results
      const seed = symbol.length + timeframe.length + strategy.length;
      const winRate = 45 + (seed % 30);
      const totalTrades = 100 + (seed % 500);
      const profitFactor = 1.2 + ((seed % 100) / 100);
      const maxDrawdown = 5 + (seed % 20);
      
      setResults({
        winRate,
        totalTrades,
        profitFactor,
        maxDrawdown,
        avgR: 1.5,
        expectancy: 0.2,
      });
      setRunning(false);
    }, 1500);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Text style={[styles.title, { color: colors.text, textAlign: isRTL ? "right" : "left" }]}>
        {t("nav.backtest")}
      </Text>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.text }]}>Strategy Template</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {STRATEGIES.map(s => (
              <TouchableOpacity key={s} onPress={() => setStrategy(s)} style={[styles.chip, strategy === s && { backgroundColor: colors.primary }]}>
                <Text style={{ color: strategy === s ? colors.primaryForeground : colors.text }}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={[styles.label, { color: colors.text, marginTop: 16 }]}>MarketSymbol</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {SYMBOLS.map(s => (
              <TouchableOpacity key={s} onPress={() => setSymbol(s)} style={[styles.chip, symbol === s && { backgroundColor: colors.primary }]}>
                <Text style={{ color: symbol === s ? colors.primaryForeground : colors.text }}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={[styles.label, { color: colors.text, marginTop: 16 }]}>Timeframe</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {TIMEFRAMES.map(tf => (
              <TouchableOpacity key={tf} onPress={() => setTimeframe(tf)} style={[styles.chip, timeframe === tf && { backgroundColor: colors.primary }]}>
                <Text style={{ color: timeframe === tf ? colors.primaryForeground : colors.text }}>{tf}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <TouchableOpacity 
            style={[styles.btn, { backgroundColor: colors.primary, opacity: running ? 0.7 : 1 }]}
            onPress={runBacktest}
            disabled={running}
          >
            <Text style={[styles.btnText, { color: colors.primaryForeground }]}>
              {running ? "Running..." : "Run Backtest"}
            </Text>
          </TouchableOpacity>
        </View>

        {results && (
          <View style={[styles.resultsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.resultsTitle, { color: colors.text }]}>Results: {strategy}</Text>
            <View style={styles.metricsGrid}>
              <View style={styles.metric}>
                <Text style={[styles.metricValue, { color: colors.bullish }]}>{results.winRate}%</Text>
                <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Win Rate</Text>
              </View>
              <View style={styles.metric}>
                <Text style={[styles.metricValue, { color: colors.text }]}>{results.profitFactor.toFixed(2)}</Text>
                <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Profit Factor</Text>
              </View>
              <View style={styles.metric}>
                <Text style={[styles.metricValue, { color: colors.bearish }]}>{results.maxDrawdown}%</Text>
                <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Max DD</Text>
              </View>
              <View style={styles.metric}>
                <Text style={[styles.metricValue, { color: colors.text }]}>{results.totalTrades}</Text>
                <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Trades</Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 28, fontWeight: "bold", paddingHorizontal: 16, paddingVertical: 12 },
  scroll: { padding: 16, paddingBottom: 100 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1 },
  label: { fontSize: 16, fontWeight: "600", marginBottom: 8 },
  chipRow: { flexDirection: "row", marginBottom: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: "transparent", marginRight: 8 },
  btn: { padding: 16, borderRadius: 12, alignItems: "center", marginTop: 24 },
  btnText: { fontSize: 16, fontWeight: "bold" },
  resultsCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginTop: 16 },
  resultsTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 16 },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  metric: { width: "45%", marginBottom: 16 },
  metricValue: { fontSize: 24, fontWeight: "bold" },
  metricLabel: { fontSize: 14 }
});

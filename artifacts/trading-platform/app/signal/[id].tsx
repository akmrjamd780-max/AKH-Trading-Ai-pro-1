import React from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { generateCandles } from "@/lib/mockData";
import { generateSignal } from "@/lib/strategy";
import { getSignalExplanation } from "@/lib/explain";
import * as Haptics from "expo-haptics";

export default function SignalDetailScreen() {
  const { id } = useLocalSearchParams();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, isRTL, language } = useLanguage();
  const { watchlist } = useWatchlist();
  const { mode } = useTradingMode();

  // Find the signal
  const signal = React.useMemo(() => {
    for (const sym of watchlist) {
      const candles = generateCandles(sym, "H1", 50);
      const sig = generateSignal(sym, "H1", mode, candles);
      if (sig.id === id) return sig;
      // In a real app we'd fetch by ID from DB. Here we regenerate or find.
      // If not exact match by ID, just return the generated one for the symbol if it was passed via param,
      // but here we just show the first active one for demo if ID doesn't match
    }
    // Fallback
    const fallbackSym = watchlist[0] || "XAUUSD";
    return generateSignal(fallbackSym, "H1", mode, generateCandles(fallbackSym, "H1", 50));
  }, [id, watchlist, mode]);

  const isBull = signal.direction === "BUY";
  const dirColor = isBull ? colors.bullish : colors.bearish;

  const handlePaperTrade = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    alert("Paper trade opened!");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 20 }]}>
        
        <View style={styles.header}>
          <Text style={[styles.symbol, { color: colors.text }]}>{signal.symbol}</Text>
          <View style={[styles.badge, { backgroundColor: dirColor + "20" }]}>
            <Text style={{ color: dirColor, fontWeight: "bold" }}>{t(`signal.${signal.direction.toLowerCase()}`)}</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.priceGrid}>
            <View style={styles.priceCol}>
              <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>{t("signal.entry")}</Text>
              <Text style={[styles.priceValue, { color: colors.text }]}>{signal.entry.toFixed(5)}</Text>
            </View>
            <View style={styles.priceCol}>
              <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>{t("signal.sl")}</Text>
              <Text style={[styles.priceValue, { color: colors.destructive }]}>{signal.sl.toFixed(5)}</Text>
            </View>
            <View style={styles.priceCol}>
              <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>{t("signal.tp")} 1</Text>
              <Text style={[styles.priceValue, { color: colors.success }]}>{signal.tp1.toFixed(5)}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text, textAlign: isRTL ? "right" : "left" }]}>
            Analysis
          </Text>
          <Text style={{ color: colors.mutedForeground, lineHeight: 24, textAlign: isRTL ? "right" : "left" }}>
            {getSignalExplanation(signal, language)}
          </Text>
        </View>

        <TouchableOpacity 
          style={[styles.btn, { backgroundColor: colors.primary }]}
          onPress={handlePaperTrade}
        >
          <Text style={[styles.btnText, { color: colors.primaryForeground }]}>Paper Trade</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.btn, { backgroundColor: colors.secondary, marginTop: 8 }]}
          onPress={() => router.back()}
        >
          <Text style={[styles.btnText, { color: colors.secondaryForeground }]}>{t("general.close")}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  symbol: { fontSize: 32, fontWeight: "bold" },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  card: { padding: 20, borderRadius: 16, borderWidth: 1 },
  priceGrid: { flexDirection: "row", justifyContent: "space-between" },
  priceCol: { alignItems: "center" },
  priceLabel: { fontSize: 14, marginBottom: 4 },
  priceValue: { fontSize: 18, fontWeight: "bold", fontVariant: ["tabular-nums"] },
  sectionTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 12 },
  btn: { padding: 16, borderRadius: 12, alignItems: "center", marginTop: 8 },
  btnText: { fontSize: 16, fontWeight: "bold" }
});

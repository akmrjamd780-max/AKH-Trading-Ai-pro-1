import React from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { generateCandles } from "@/lib/mockData";
import { generateSignal } from "@/lib/strategy";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRouter } from "expo-router";
import { Signal } from "@/lib/types";

export default function SignalsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { watchlist } = useWatchlist();
  const { mode } = useTradingMode();
  const { t, isRTL } = useLanguage();
  const router = useRouter();

  const signals = React.useMemo(() => {
    return watchlist.map(sym => {
      const candles = generateCandles(sym, "H1", 50);
      return generateSignal(sym, "H1", mode, candles);
    }).filter(s => s.state !== "NEUTRAL").sort((a, b) => b.confidence - a.confidence);
  }, [watchlist, mode]);

  const renderItem = ({ item }: { item: Signal }) => {
    const isBull = item.direction === "BUY";
    const color = isBull ? colors.bullish : colors.bearish;
    
    return (
      <TouchableOpacity 
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
        onPress={() => router.push(`/signal/${item.id}`)}
      >
        <View style={[styles.row, isRTL && styles.rowReverse]}>
          <View>
            <Text style={[styles.symbol, { color: colors.text }]}>{item.symbol}</Text>
            <Text style={{ color: colors.mutedForeground, marginTop: 4 }}>{item.timeframe} • {item.mode}</Text>
          </View>
          <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
            <View style={[styles.badge, { backgroundColor: color + "20" }]}>
              <Text style={{ color, fontWeight: "bold" }}>{t(`signal.${item.direction.toLowerCase()}`)}</Text>
            </View>
            <Text style={{ color: colors.text, marginTop: 4, fontWeight: "600" }}>{item.confidence}% {t("signal.confidence")}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Text style={[styles.title, { color: colors.text, textAlign: isRTL ? "right" : "left" }]}>
        {t("nav.signals")}
      </Text>
      
      <FlatList
        data={signals}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ color: colors.mutedForeground }}>No active signals right now.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 28, fontWeight: "bold", paddingHorizontal: 16, paddingVertical: 12 },
  list: { padding: 16, gap: 12, paddingBottom: 100 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowReverse: { flexDirection: "row-reverse" },
  symbol: { fontSize: 18, fontWeight: "bold" },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  empty: { padding: 32, alignItems: "center" }
});

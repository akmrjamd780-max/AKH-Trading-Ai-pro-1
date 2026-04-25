import React from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { WatchlistItem } from "@/components/WatchlistItem";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function MarketsDashboard() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const { watchlist } = useWatchlist();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, isRTL && styles.rowReverse]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t("nav.markets")}</Text>
      </View>
      
      <ModeSwitcher />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={[styles.pulseCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.pulseTitle, { color: colors.mutedForeground }]}>{t("markets.pulse")}</Text>
          <View style={[styles.pulseRow, isRTL && styles.rowReverse]}>
            <Text style={[styles.pulseValue, { color: colors.bullish }]}>{t("markets.riskOn")}</Text>
            <View style={[styles.gaugeContainer, { backgroundColor: colors.muted }]}>
              <View style={[styles.gaugeFill, { backgroundColor: colors.bullish, width: "75%" }]} />
            </View>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text, textAlign: isRTL ? "right" : "left" }]}>
          {t("markets.watchlist")}
        </Text>
        
        <View style={styles.list}>
          {watchlist.map((symbol) => (
            <WatchlistItem key={symbol} symbol={symbol} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowReverse: {
    flexDirection: "row-reverse",
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "700",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100, // Tab bar clearance
  },
  pulseCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 24,
  },
  pulseTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
    textTransform: "uppercase",
  },
  pulseRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pulseValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  gaugeContainer: {
    height: 8,
    width: 100,
    borderRadius: 4,
    overflow: "hidden",
  },
  gaugeFill: {
    height: "100%",
    borderRadius: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 16,
  },
  list: {
    gap: 8,
  }
});

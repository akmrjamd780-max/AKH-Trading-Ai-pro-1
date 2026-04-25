import React from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";

export default function PortfolioScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  const { paperTrades } = useJournal();

  const openTrades = paperTrades.filter(t => t.status === "OPEN");
  const closedTrades = paperTrades.filter(t => t.status === "CLOSED");

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Text style={[styles.title, { color: colors.text, textAlign: isRTL ? "right" : "left" }]}>
        {t("nav.portfolio")}
      </Text>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.equityCard, { backgroundColor: colors.primary }]}>
          <Text style={[styles.equityLabel, { color: colors.primaryForeground }]}>{t("portfolio.equity")}</Text>
          <Text style={[styles.equityValue, { color: colors.primaryForeground }]}>$10,000.00</Text>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t("portfolio.openPositions")} ({openTrades.length})</Text>
        {openTrades.length === 0 && (
          <Text style={{ color: colors.mutedForeground }}>No open positions.</Text>
        )}

        <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 24 }]}>{t("portfolio.closedTrades")} ({closedTrades.length})</Text>
        {closedTrades.length === 0 && (
          <Text style={{ color: colors.mutedForeground }}>No closed trades.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 28, fontWeight: "bold", paddingHorizontal: 16, paddingVertical: 12 },
  scroll: { padding: 16, paddingBottom: 100 },
  equityCard: { padding: 24, borderRadius: 20, marginBottom: 24, alignItems: "center" },
  equityLabel: { fontSize: 16, opacity: 0.8, marginBottom: 8 },
  equityValue: { fontSize: 36, fontWeight: "bold" },
  sectionTitle: { fontSize: 20, fontWeight: "bold", marginBottom: 12 }
});

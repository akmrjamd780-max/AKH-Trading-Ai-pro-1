import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { IndicatorReading } from "@/lib/indicators_advanced";

export function IndicatorVerdictTable({ readings }: { readings: IndicatorReading[] }) {
  const c = useColors();
  const { t } = useLanguage();

  const colorFor = (v: IndicatorReading["verdict"]) =>
    v === "BUY" ? c.success : v === "SELL" ? c.danger : c.mutedForeground;

  return (
    <View style={[styles.container, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.title, { color: c.foreground }]}>{t("verdict_title")}</Text>
      <View style={[styles.row, styles.headRow, { borderBottomColor: c.border }]}>
        <Text style={[styles.cell, styles.flex3, { color: c.mutedForeground, fontSize: 11 }]}>{t("verdict_indicator")}</Text>
        <Text style={[styles.cell, styles.flex3, { color: c.mutedForeground, fontSize: 11 }]}>{t("verdict_reading")}</Text>
        <Text style={[styles.cell, styles.flex2, { color: c.mutedForeground, fontSize: 11, textAlign: "right" }]}>{t("verdict_view")}</Text>
        <Text style={[styles.cell, styles.flex2, { color: c.mutedForeground, fontSize: 11, textAlign: "right" }]}>{t("verdict_weight")}</Text>
      </View>
      <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled>
        {readings.map((r, i) => (
          <View key={r.key + i} style={[styles.row, { borderBottomColor: c.border }]}>
            <Text style={[styles.cell, styles.flex3, { color: c.foreground, fontSize: 12, fontWeight: "600" }]}>{t(r.nameKey, r.key)}</Text>
            <Text style={[styles.cell, styles.flex3, { color: c.mutedForeground, fontSize: 11 }]}>{r.reading}</Text>
            <View style={[styles.cell, styles.flex2, { alignItems: "flex-end" }]}>
              <View style={[styles.pill, { backgroundColor: colorFor(r.verdict) + "26", borderColor: colorFor(r.verdict) }]}>
                <Text style={[styles.pillText, { color: colorFor(r.verdict) }]}>{r.verdict}</Text>
              </View>
            </View>
            <Text style={[styles.cell, styles.flex2, { color: c.foreground, fontSize: 12, textAlign: "right", fontWeight: "600" }]}>{r.weight}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderRadius: 12, padding: 12, marginVertical: 8 },
  title: { fontSize: 14, fontWeight: "700", marginBottom: 8 },
  row: { flexDirection: "row", paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "center" },
  headRow: { paddingVertical: 6 },
  cell: { paddingHorizontal: 4 },
  flex2: { flex: 2 },
  flex3: { flex: 3 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  pillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
});

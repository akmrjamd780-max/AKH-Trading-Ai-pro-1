import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Signal, Direction } from "@/lib/types";

function fmt(price: number, decimals: number): string {
  if (!Number.isFinite(price)) return "—";
  return price.toFixed(decimals);
}

export function SetupTable({ signal, decimals = 4 }: { signal: Signal | null; decimals?: number }) {
  const c = useColors();
  const { t } = useLanguage();

  const rows = useMemo(() => {
    if (!signal) return [];
    const dir: Direction = signal.direction;
    const accent = dir === "BUY" ? c.success : dir === "SELL" ? c.danger : c.mutedForeground;
    const slDist = Math.abs(signal.entry - signal.sl);
    const r1 = Math.abs(signal.tp1 - signal.entry) / Math.max(slDist, 1e-9);
    const r2 = Math.abs(signal.tp2 - signal.entry) / Math.max(slDist, 1e-9);
    const r3 = Math.abs(signal.tp3 - signal.entry) / Math.max(slDist, 1e-9);
    return [
      { label: t("setup_entry"), price: signal.entry, color: accent, rr: "" },
      { label: t("setup_sl"), price: signal.sl, color: c.danger, rr: "1R" },
      { label: t("setup_tp1"), price: signal.tp1, color: c.success, rr: `${r1.toFixed(2)}R` },
      { label: t("setup_tp2"), price: signal.tp2, color: c.success, rr: `${r2.toFixed(2)}R` },
      { label: t("setup_tp3"), price: signal.tp3, color: c.success, rr: `${r3.toFixed(2)}R` },
    ];
  }, [signal, c, t]);

  return (
    <View style={[styles.container, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: c.foreground }]}>{t("setup_title")}</Text>
        {signal ? (
          <Text style={[styles.dir, {
            color: signal.direction === "BUY" ? c.success : signal.direction === "SELL" ? c.danger : c.mutedForeground,
          }]}>
            {t("setup_direction")}: {signal.direction}
          </Text>
        ) : null}
      </View>
      {signal ? (
        <>
          <View style={[styles.row, styles.headRow, { borderBottomColor: c.border }]}>
            <Text style={[styles.cell, styles.flex2, { color: c.mutedForeground, fontSize: 11 }]}>{t("setup_level")}</Text>
            <Text style={[styles.cell, styles.flex3, { color: c.mutedForeground, fontSize: 11, textAlign: "right" }]}>{t("setup_price")}</Text>
            <Text style={[styles.cell, styles.flex2, { color: c.mutedForeground, fontSize: 11, textAlign: "right" }]}>{t("setup_rr")}</Text>
          </View>
          {rows.map((r, i) => (
            <View key={i} style={[styles.row, { borderBottomColor: c.border }]}>
              <Text style={[styles.cell, styles.flex2, styles.label, { color: r.color }]}>{r.label}</Text>
              <Text style={[styles.cell, styles.flex3, styles.price, { color: c.foreground, textAlign: "right" }]}>{fmt(r.price, decimals)}</Text>
              <Text style={[styles.cell, styles.flex2, { color: c.mutedForeground, textAlign: "right" }]}>{r.rr}</Text>
            </View>
          ))}
          <View style={[styles.footer, { borderTopColor: c.border }]}>
            <Text style={[styles.metaLabel, { color: c.mutedForeground }]}>{t("setup_confidence")}</Text>
            <Text style={[styles.metaVal, { color: c.foreground }]}>{signal.confidence}%</Text>
            <Text style={[styles.metaLabel, { color: c.mutedForeground, marginLeft: 12 }]}>RR</Text>
            <Text style={[styles.metaVal, { color: c.foreground }]}>1:{signal.rr.toFixed(2)}</Text>
            <Text style={[styles.metaLabel, { color: c.mutedForeground, marginLeft: 12 }]}>{t("setup_state")}</Text>
            <Text style={[styles.metaVal, { color: c.foreground }]}>{signal.state}</Text>
          </View>
        </>
      ) : (
        <Text style={[styles.empty, { color: c.mutedForeground }]}>{t("setup_empty")}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderRadius: 12, padding: 12, marginVertical: 8 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  title: { fontSize: 14, fontWeight: "700" },
  dir: { fontSize: 12, fontWeight: "700" },
  row: { flexDirection: "row", paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "center" },
  headRow: { paddingVertical: 6 },
  cell: { fontSize: 13 },
  flex2: { flex: 2 },
  flex3: { flex: 3 },
  label: { fontWeight: "600" },
  price: { fontWeight: "600", fontVariant: ["tabular-nums"] },
  footer: { flexDirection: "row", alignItems: "center", paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6, flexWrap: "wrap" },
  metaLabel: { fontSize: 11 },
  metaVal: { fontSize: 13, fontWeight: "700", marginLeft: 4 },
  empty: { fontSize: 12, textAlign: "center", paddingVertical: 12 },
});

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { LiquidityLevel } from "@/lib/types";

export function LiquidityPanel({
  liquidity,
  price,
  decimals = 4,
}: {
  liquidity: LiquidityLevel[];
  price: number;
  decimals?: number;
}) {
  const c = useColors();
  const { t } = useLanguage();

  const buySide = liquidity.filter((l) => l.type === "buy_side").sort((a, b) => a.price - b.price).slice(0, 3);
  const sellSide = liquidity.filter((l) => l.type === "sell_side").sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price)).slice(0, 3);

  return (
    <View style={[styles.container, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.title, { color: c.foreground }]}>{t("liq_title")}</Text>
      <View style={styles.row}>
        <View style={styles.col}>
          <Text style={[styles.colHead, { color: c.danger }]}>{t("liq_buyside")}</Text>
          {buySide.length === 0 ? (
            <Text style={[styles.empty, { color: c.mutedForeground }]}>—</Text>
          ) : buySide.map((l, i) => (
            <View key={i} style={styles.lvl}>
              <Text style={[styles.lvlPrice, { color: c.foreground }]}>{l.price.toFixed(decimals)}</Text>
              <Text style={[styles.lvlDist, { color: c.mutedForeground }]}>
                {Math.abs(((l.price - price) / price) * 100).toFixed(2)}%
              </Text>
            </View>
          ))}
        </View>
        <View style={[styles.divider, { backgroundColor: c.border }]} />
        <View style={styles.col}>
          <Text style={[styles.colHead, { color: c.success }]}>{t("liq_sellside")}</Text>
          {sellSide.length === 0 ? (
            <Text style={[styles.empty, { color: c.mutedForeground }]}>—</Text>
          ) : sellSide.map((l, i) => (
            <View key={i} style={styles.lvl}>
              <Text style={[styles.lvlPrice, { color: c.foreground }]}>{l.price.toFixed(decimals)}</Text>
              <Text style={[styles.lvlDist, { color: c.mutedForeground }]}>
                {Math.abs(((l.price - price) / price) * 100).toFixed(2)}%
              </Text>
            </View>
          ))}
        </View>
      </View>
      <Text style={[styles.foot, { color: c.mutedForeground }]}>{t("liq_hint")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderRadius: 12, padding: 12, marginVertical: 8 },
  title: { fontSize: 14, fontWeight: "700", marginBottom: 10 },
  row: { flexDirection: "row" },
  col: { flex: 1 },
  colHead: { fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 },
  divider: { width: StyleSheet.hairlineWidth, marginHorizontal: 12 },
  lvl: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  lvlPrice: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  lvlDist: { fontSize: 11, fontVariant: ["tabular-nums"] },
  empty: { fontSize: 12 },
  foot: { fontSize: 10, marginTop: 10, textAlign: "center" },
});

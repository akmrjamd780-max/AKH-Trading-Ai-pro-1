import React, { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { TopBar } from "@/components/TopBar";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { useSelectedSymbol } from "@/contexts/SelectedSymbolContext";
import { formatPrice } from "@/lib/format";
import { symbolMeta, ALL_SYMBOLS } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";

const DRIVER_CATEGORIES = [
  { id: "momentum", icon: "trending-up" as const, color: "#3B82F6" },
  { id: "volatility", icon: "activity" as const, color: "#F59E0B" },
  { id: "volume", icon: "bar-chart-2" as const, color: "#10B981" },
  { id: "sentiment", icon: "thermometer" as const, color: "#8B5CF6" },
];

function PriceDriverCard({
  sym, color, icon, label, value, trend, c, language,
}: {
  sym: MarketSymbol; color: string; icon: any; label: string;
  value: string; trend: "up" | "down" | "neutral"; c: any; language: string;
}) {
  const trendColor = trend === "up" ? c.bullish : trend === "down" ? c.bearish : c.mutedForeground;
  return (
    <View style={[styles.driverCard, { backgroundColor: c.card, borderColor: color + "33", borderWidth: 1 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: color + "20", alignItems: "center", justifyContent: "center" }}>
          <Feather name={icon} size={16} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{sym}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{label}</Text>
        </View>
        <Feather name={trend === "up" ? "arrow-up-right" : trend === "down" ? "arrow-down-right" : "minus"} size={16} color={trendColor} />
      </View>
      <Text style={{ color: trendColor, fontFamily: "Inter_700Bold", fontSize: 16 }}>{value}</Text>
    </View>
  );
}

export default function DriversScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { quotes } = useLivePrices();
  const { selectedSymbol } = useSelectedSymbol();

  const topMovers = useMemo(() => {
    return ALL_SYMBOLS
      .map((sym) => {
        const q = quotes.get(sym as MarketSymbol);
        const meta = symbolMeta(sym as MarketSymbol);
        const price = q?.price ?? meta.basePrice;
        const changePct = q?.changePct ?? 0;
        return { sym, price, changePct, meta };
      })
      .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  }, [quotes]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "المحركات السوقية" : "Market Drivers"} />

      <ScrollView contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: 14, paddingTop: 8 }} showsVerticalScrollIndicator={false}>

        {/* Live Price Strip */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border, marginBottom: 12 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.bullish }} />
          <Text style={{ color: c.primary, fontFamily: "Inter_700Bold", fontSize: 14 }}>{selectedSymbol}</Text>
          <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>
            {formatPrice(selectedSymbol, quotes.get(selectedSymbol)?.price ?? symbolMeta(selectedSymbol).basePrice)}
          </Text>
          <Text style={{ color: (quotes.get(selectedSymbol)?.changePct ?? 0) >= 0 ? c.bullish : c.bearish, fontSize: 11 }}>
            {(quotes.get(selectedSymbol)?.changePct ?? 0) >= 0 ? "▲" : "▼"}{Math.abs(quotes.get(selectedSymbol)?.changePct ?? 0).toFixed(2)}%
          </Text>
        </View>

        {/* Section: Top Movers */}
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15, marginBottom: 10 }}>
          {language === "ar" ? "أكثر الرموز تحركاً" : "Top Movers"}
        </Text>

        {topMovers.slice(0, 8).map(({ sym, price, changePct, meta }) => {
          const isUp = changePct >= 0;
          const catColor = meta.category === "metals" ? "#F59E0B"
            : meta.category === "crypto" ? "#8B5CF6"
            : meta.category === "indices" ? "#3B82F6"
            : "#10B981";
          return (
            <View key={sym} style={[styles.moverRow, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: catColor + "20", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: catColor, fontSize: 10, fontWeight: "800" }}>{meta.category.slice(0, 3).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{sym}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{meta.display}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
                  {formatPrice(sym as MarketSymbol, price)}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                  <Feather name={isUp ? "arrow-up-right" : "arrow-down-right"} size={11} color={isUp ? c.bullish : c.bearish} />
                  <Text style={{ color: isUp ? c.bullish : c.bearish, fontSize: 11, fontWeight: "700" }}>
                    {Math.abs(changePct).toFixed(2)}%
                  </Text>
                </View>
              </View>
            </View>
          );
        })}

        {/* Section: Market Strength */}
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15, marginBottom: 10, marginTop: 20 }}>
          {language === "ar" ? "قوة القطاعات" : "Sector Strength"}
        </Text>

        {[
          { label: language === "ar" ? "المعادن" : "Metals", pct: 72, color: "#F59E0B" },
          { label: language === "ar" ? "الفوركس" : "Forex", pct: 58, color: "#10B981" },
          { label: language === "ar" ? "العملات الرقمية" : "Crypto", pct: 81, color: "#8B5CF6" },
          { label: language === "ar" ? "المؤشرات" : "Indices", pct: 65, color: "#3B82F6" },
          { label: language === "ar" ? "الطاقة" : "Energy", pct: 43, color: "#EF4444" },
        ].map((sector) => (
          <View key={sector.label} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
              <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>{sector.label}</Text>
              <Text style={{ color: sector.color, fontSize: 12, fontWeight: "700" }}>{sector.pct}%</Text>
            </View>
            <View style={{ height: 6, backgroundColor: c.muted, borderRadius: 3, overflow: "hidden" }}>
              <View style={{ width: `${sector.pct}%`, height: "100%", backgroundColor: sector.color, borderRadius: 3 }} />
            </View>
          </View>
        ))}

        {/* Coming soon */}
        <View style={[styles.comingSoon, { backgroundColor: c.card, borderColor: c.border }]}>
          <Feather name="clock" size={14} color={c.mutedForeground} />
          <Text style={{ color: c.mutedForeground, fontSize: 12, fontFamily: "Inter_500Medium", marginLeft: 6 }}>
            {language === "ar" ? "المزيد من المحركات قريباً..." : "More drivers coming soon..."}
          </Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  driverCard: { borderRadius: 12, padding: 12, marginBottom: 8 },
  moverRow: {
    flexDirection: "row", alignItems: "center", padding: 10,
    borderRadius: 10, borderWidth: 1, marginBottom: 6,
  },
  comingSoon: {
    flexDirection: "row", alignItems: "center", padding: 14,
    borderRadius: 10, borderWidth: 1, marginTop: 8,
  },
});

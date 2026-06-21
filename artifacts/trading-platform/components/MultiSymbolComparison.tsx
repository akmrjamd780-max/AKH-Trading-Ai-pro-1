import { View, Text, ScrollView } from "react-native";
import { useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { generateCandles } from "@/lib/mockData";
import { formatPrice, formatPercent } from "@/lib/format";
import { Sparkline } from "./Sparkline";
import type { MarketSymbol } from "@/lib/types";

const COMPARE_SYMBOLS: MarketSymbol[] = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "BTCUSD"];

export function MultiSymbolComparison() {
  const c = useColors();
  const { t } = useLanguage();
  const { quotes } = useLivePrices();

  const data = useMemo(() => {
    return COMPARE_SYMBOLS.map((symbol) => {
      const candles = generateCandles(symbol, "H1", 24);
      const changes = candles.map((c, i) => {
        if (i === 0) return 0;
        return ((c.close - candles[i - 1].close) / candles[i - 1].close) * 100;
      });
      const totalChange = candles.length > 1
        ? ((candles[candles.length - 1].close - candles[0].close) / candles[0].close) * 100
        : 0;
      const volatility = changes.reduce((s, v) => s + Math.abs(v), 0) / changes.length;
      const q = quotes.get(symbol);
      return {
        symbol,
        price: q?.price ?? candles[candles.length - 1].close,
        change: totalChange,
        volatility,
        changes: changes.slice(1),
      };
    });
  }, [quotes]);

  return (
    <View style={{ width: "100%" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
          {t("multi_comparison") ?? "Multi-Symbol Comparison"}
        </Text>
      </View>

      <View style={{ gap: 8 }}>
        {data.map((d) => (
          <View
            key={d.symbol}
            style={{
              padding: 12,
              borderRadius: 8,
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.border,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
                {d.symbol}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
                {formatPrice(d.symbol, d.price)}
              </Text>
            </View>

            <View style={{ alignItems: "center" }}>
              <Sparkline
                values={d.changes.map((v) => v + 3)}
                width={60}
                height={28}
                positive={d.change >= 0}
              />
            </View>

            <View style={{ alignItems: "flex-end" }}>
              <Text style={{
                color: d.change >= 0 ? c.bullish : c.bearish,
                fontSize: 13,
                fontFamily: "Inter_700Bold",
              }}>
                {d.change >= 0 ? "+" : ""}{d.change.toFixed(2)}%
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 2 }}>
                Vol: {d.volatility.toFixed(2)}%
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

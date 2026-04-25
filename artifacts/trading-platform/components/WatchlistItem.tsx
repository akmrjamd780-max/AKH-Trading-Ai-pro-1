import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useLanguage } from "@/contexts/LanguageContext";
import { MarketSymbol } from "@/lib/types";
import { generateCandles } from "@/lib/mockData";
import { generateSignal } from "@/lib/strategy";
import { useTradingMode } from "@/contexts/TradingModeContext";

export function WatchlistItem({ symbol }: { symbol: MarketSymbol }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const { mode } = useTradingMode();

  const candles = React.useMemo(() => generateCandles(symbol, "H1", 50), [symbol]);
  const currentPrice = candles[candles.length - 1].close;
  const prevPrice = candles[candles.length - 24]?.close || candles[0].close;
  const change = ((currentPrice - prevPrice) / prevPrice) * 100;
  
  const signal = React.useMemo(() => generateSignal(symbol, "H1", mode, candles), [symbol, mode, candles]);

  const isPositive = change >= 0;
  const changeColor = isPositive ? colors.bullish : colors.bearish;

  let signalColor = colors.neutral;
  if (signal.direction === "BUY") signalColor = colors.bullish;
  if (signal.direction === "SELL") signalColor = colors.bearish;

  return (
    <TouchableOpacity style={[styles.container, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.row, isRTL && styles.rowReverse]}>
        <View style={styles.left}>
          <Text style={[styles.symbol, { color: colors.text }]}>{symbol}</Text>
          <View style={[styles.signalBadge, { backgroundColor: signalColor + "20" }]}>
            <Text style={[styles.signalText, { color: signalColor }]}>
              {t(`signal.${signal.direction.toLowerCase()}`)}
            </Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text style={[styles.price, { color: colors.text }]}>
            {currentPrice.toFixed(symbol.includes("JPY") ? 3 : 5)}
          </Text>
          <Text style={[styles.change, { color: changeColor }]}>
            {isPositive ? "+" : ""}{change.toFixed(2)}%
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rowReverse: {
    flexDirection: "row-reverse",
  },
  left: {
    gap: 4,
  },
  right: {
    alignItems: "flex-end",
    gap: 4,
  },
  symbol: {
    fontSize: 16,
    fontWeight: "700",
  },
  price: {
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  change: {
    fontSize: 14,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  signalBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-start",
  },
  signalText: {
    fontSize: 10,
    fontWeight: "700",
  },
});

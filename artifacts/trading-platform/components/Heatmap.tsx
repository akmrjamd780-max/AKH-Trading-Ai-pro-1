import { View, Text, ScrollView, Pressable } from "react-native";
import { useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { generateMarketHeatmap, HeatmapCell } from "@/lib/heatmap";
import { formatPrice } from "@/lib/format";
import { MarketSymbol } from "@/lib/types";

interface Props {
  onSelectSymbol?: (symbol: MarketSymbol) => void;
}

export function Heatmap({ onSelectSymbol }: Props) {
  const c = useColors();
  const { t } = useLanguage();
  const [timeframe, setTimeframe] = useState<"1h" | "4h" | "1d" | "1w">("1d");
  const cells = generateMarketHeatmap();

  const getChange = (cell: HeatmapCell) => {
    switch (timeframe) {
      case "1h": return cell.change1h;
      case "4h": return cell.change4h;
      case "1d": return cell.change1d;
      case "1w": return cell.change1w;
    }
  };

  const groupByCategory = (cells: HeatmapCell[]) => {
    const groups: Record<string, HeatmapCell[]> = {};
    for (const cell of cells) {
      if (!groups[cell.category]) groups[cell.category] = [];
      groups[cell.category].push(cell);
    }
    return groups;
  };

  const groups = groupByCategory(cells);
  const categories = Object.keys(groups);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 6, marginBottom: 12 }}>
        {(["1h", "4h", "1d", "1w"] as const).map((tf) => (
          <Pressable
            key={tf}
            onPress={() => setTimeframe(tf)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 16,
              backgroundColor: timeframe === tf ? c.primary : c.muted,
            }}
          >
            <Text style={{ color: timeframe === tf ? c.primaryForeground : c.foreground, fontSize: 12, fontFamily: "Inter_500Medium" }}>
              {tf.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {categories.map((cat) => (
          <View key={cat} style={{ marginBottom: 16 }}>
            <Text style={{ color: c.primary, fontSize: 12, fontFamily: "Inter_700Bold", marginBottom: 8, textTransform: "uppercase" }}>
              {t(`cat_${cat}`) ?? cat}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
              {groups[cat].map((cell) => {
                const change = getChange(cell);
                const intensity = Math.min(Math.abs(change) / 2, 1);
                const bgColor = change > 0
                  ? `rgba(34, 197, 94, ${0.1 + intensity * 0.8})`
                  : change < 0
                  ? `rgba(239, 68, 68, ${0.1 + intensity * 0.8})`
                  : c.muted;
                const textColor = intensity > 0.5 ? "#fff" : c.foreground;

                return (
                  <Pressable
                    key={cell.symbol}
                    onPress={() => onSelectSymbol?.(cell.symbol)}
                    style={{
                      backgroundColor: bgColor,
                      paddingHorizontal: 8,
                      paddingVertical: 6,
                      borderRadius: 6,
                      minWidth: 80,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: textColor, fontSize: 11, fontFamily: "Inter_700Bold" }}>
                      {cell.symbol}
                    </Text>
                    <Text style={{ color: textColor, fontSize: 10, fontFamily: "Inter_500Medium", marginTop: 2 }}>
                      {change > 0 ? "+" : ""}{change.toFixed(2)}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

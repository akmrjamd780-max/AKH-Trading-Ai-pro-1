import React from "react";
import { View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";

interface TradeLevelsProps {
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  formatFn: (price: number) => string;
  c: Record<string, string>;
  compact?: boolean;
  isRTL?: boolean;
}

export function TradeLevels({ entry, sl, tp1, tp2, tp3, formatFn, c, compact = false, isRTL = false }: TradeLevelsProps) {
  const rows = compact
    ? [
        { label: "En", value: entry, color: c.foreground, icon: "crosshair" as const },
        { label: "SL", value: sl, color: c.bearish, icon: "shield" as const },
        { label: "TP1", value: tp1, color: c.bullish, icon: "trending-up" as const },
      ]
    : [
        { label: "En", value: entry, color: c.foreground, icon: "crosshair" as const },
        { label: "SL", value: sl, color: c.bearish, icon: "shield" as const },
        { label: "TP1", value: tp1, color: c.bullish, icon: "trending-up" as const },
        { label: "TP2", value: tp2, color: c.bullish, icon: "target" as const },
        { label: "TP3", value: tp3, color: c.primary, icon: "award" as const },
      ];

  return (
    <View style={{ gap: compact ? 2 : 3 }}>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{
            paddingHorizontal: compact ? 4 : 6,
            paddingVertical: compact ? 1 : 2,
            borderRadius: 4,
            backgroundColor: row.color + "15",
            borderWidth: 1,
            borderColor: row.color + "30",
            flexDirection: isRTL ? "row-reverse" : "row",
            alignItems: "center",
            gap: 3,
          }}>
            <Feather name={row.icon} size={compact ? 9 : 11} color={row.color} />
            <Text style={{ color: row.color, fontSize: compact ? 9 : 11, fontWeight: "700" }}>{row.label}</Text>
          </View>
          <Text style={{ color: row.color, fontSize: compact ? 10 : 12, fontFamily: "Inter_600SemiBold" }}>
            {formatFn(row.value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

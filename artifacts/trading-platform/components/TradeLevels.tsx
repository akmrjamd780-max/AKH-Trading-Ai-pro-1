import React from "react";
import { View, Text } from "react-native";

interface TradeLevelsProps {
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  formatFn: (price: number) => string;
  c: Record<string, string>;
  compact?: boolean;
}

export function TradeLevels({ entry, sl, tp1, tp2, tp3, formatFn, c, compact = false }: TradeLevelsProps) {
  const rows = compact
    ? [
        { label: "En", value: entry, color: c.foreground },
        { label: "SL", value: sl, color: c.bearish },
        { label: "TP1", value: tp1, color: c.bullish },
      ]
    : [
        { label: "En", value: entry, color: c.foreground },
        { label: "SL", value: sl, color: c.bearish },
        { label: "TP1", value: tp1, color: c.bullish },
        { label: "TP2", value: tp2, color: c.bullish },
        { label: "TP3", value: tp3, color: c.primary },
      ];

  return (
    <View style={{ gap: compact ? 2 : 3 }}>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ paddingHorizontal: compact ? 4 : 6, paddingVertical: compact ? 1 : 2, borderRadius: 4, backgroundColor: row.color + "15", borderWidth: 1, borderColor: row.color + "30" }}>
            <Text style={{ color: row.color, fontSize: compact ? 7 : 8, fontWeight: "700" }}>{row.label}</Text>
          </View>
          <Text style={{ color: row.color, fontSize: compact ? 8 : 9, fontFamily: "Inter_600SemiBold" }}>
            {formatFn(row.value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

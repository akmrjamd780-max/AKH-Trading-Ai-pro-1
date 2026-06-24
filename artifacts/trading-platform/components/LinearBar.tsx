import React from "react";
import { View, Text } from "react-native";

interface LinearBarProps {
  value: number;
  max?: number;
  color: string;
  label: string;
  width?: number;
  height?: number;
}

export function LinearBar({
  value,
  max = 100,
  color,
  label,
  width = 100,
  height = 6,
}: LinearBarProps) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <View style={{ width, gap: 3 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: "#94A3B8", fontSize: 8, fontWeight: "600" }}>{label}</Text>
        <Text style={{ color, fontSize: 8, fontWeight: "700" }}>{Math.round(value)}%</Text>
      </View>
      <View style={{ width, height, borderRadius: height / 2, backgroundColor: color + "20", overflow: "hidden" }}>
        <View style={{ width: `${pct}%`, height: "100%", borderRadius: height / 2, backgroundColor: color }} />
      </View>
    </View>
  );
}

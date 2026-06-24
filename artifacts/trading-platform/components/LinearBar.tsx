import React from "react";
import { View, Text } from "react-native";

interface LinearBarProps {
  value: number;
  max?: number;
  color: string;
  label: string;
  width?: number;
  height?: number;
  icon?: string;
  trackAlpha?: string;
}

export function LinearBar({
  value,
  max = 100,
  color,
  label,
  width = 100,
  height = 6,
  trackAlpha = "20",
}: LinearBarProps) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <View style={{ width, gap: 3 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: "#94A3B8", fontSize: 8, fontWeight: "600" }}>{label}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Text style={{ color, fontSize: 8, fontWeight: "700" }}>{Math.round(value)}%</Text>
        </View>
      </View>
      <View style={{ width, height, borderRadius: height / 2, backgroundColor: color + trackAlpha, overflow: "hidden" }}>
        <View style={{ width: `${pct}%`, height: "100%", borderRadius: height / 2, backgroundColor: color }}>
          {/* shine */}
          <View style={{ position: "absolute", top: 0, right: 0, width: height * 2, height: "100%", backgroundColor: "#FFFFFF33", borderRadius: height / 2 }} />
        </View>
      </View>
    </View>
  );
}

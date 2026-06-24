import React from "react";
import { View, Text } from "react-native";
import Svg, { Circle, G } from "react-native-svg";

interface RadialBarProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
}

export function RadialBar({
  value,
  max = 100,
  size = 80,
  strokeWidth = 8,
  color = "#10B981",
  trackColor = "#334155",
  label,
  sublabel,
}: RadialBarProps) {
  const v = Math.max(0, Math.min(max, value));
  const pct = v / max;
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const dash = pct * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${cx}, ${cy}`}>
          <Circle cx={cx} cy={cy} r={r} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={color}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={`${dash} ${circumference}`}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ color, fontFamily: "Inter_700Bold", fontSize: size * 0.22 }}>
          {Math.round(v)}%
        </Text>
        {label ? (
          <Text style={{ color: "#94A3B8", fontSize: size * 0.12, marginTop: 1 }}>{label}</Text>
        ) : null}
        {sublabel ? (
          <Text style={{ color: "#94A3B8", fontSize: size * 0.1 }}>{sublabel}</Text>
        ) : null}
      </View>
    </View>
  );
}

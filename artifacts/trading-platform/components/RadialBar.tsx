import React from "react";
import { View, Text } from "react-native";
import Svg, { Circle, G, Defs, LinearGradient, Stop } from "react-native-svg";

interface RadialBarProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
  glow?: boolean;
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
  glow = true,
}: RadialBarProps) {
  const v = Math.max(0, Math.min(max, value));
  const pct = v / max;
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const dash = pct * circumference;

  // lighter/darker for gradient
  const colorLight = color + "88";
  const colorDark = color + "DD";
  const gradientId = `grad-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={colorLight} />
            <Stop offset="100%" stopColor={colorDark} />
          </LinearGradient>
        </Defs>
        <G rotation={-90} origin={`${cx}, ${cy}`}>
          {/* Track */}
          <Circle cx={cx} cy={cy} r={r} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
          {/* Glow layer */}
          {glow && (
            <Circle
              cx={cx} cy={cy} r={r}
              stroke={`url(#${gradientId})`}
              strokeWidth={strokeWidth + 3}
              fill="none"
              strokeDasharray={`${dash} ${circumference}`}
              strokeLinecap="round"
              opacity={0.2}
            />
          )}
          {/* Main bar */}
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={`url(#${gradientId})`}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={`${dash} ${circumference}`}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{
          color,
          fontFamily: "Inter_700Bold",
          fontSize: size * 0.22,
        }}>
          {Math.round(v)}%
        </Text>
        {label ? (
          <Text style={{ color: "#94A3B8", fontSize: size * 0.12, marginTop: 1, fontWeight: "600" }}>{label}</Text>
        ) : null}
        {sublabel ? (
          <Text style={{ color: "#94A3B8", fontSize: size * 0.1, fontWeight: "500" }}>{sublabel}</Text>
        ) : null}
      </View>
    </View>
  );
}

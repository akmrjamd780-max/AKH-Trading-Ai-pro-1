import { View, Text } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useColors } from "@/contexts/ThemeContext";

interface RingProps {
  value: number; // 0..100
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
}

export function ConfidenceRing({ value, size = 56, stroke = 5, color, label }: RingProps) {
  const c = useColors();
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const dash = (v / 100) * circumference;
  const fg = color ?? (v >= 70 ? c.bullish : v >= 45 ? c.primary : c.bearish);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cy} r={r} stroke={c.border} strokeWidth={stroke} fill="none" />
        <Circle
          cx={cx}
          cy={cy}
          r={r}
          stroke={fg}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="round"
          rotation={-90}
          origin={`${cx}, ${cy}`}
        />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: size * 0.28 }}>{Math.round(v)}</Text>
        {label ? (
          <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: -2 }}>{label}</Text>
        ) : null}
      </View>
    </View>
  );
}

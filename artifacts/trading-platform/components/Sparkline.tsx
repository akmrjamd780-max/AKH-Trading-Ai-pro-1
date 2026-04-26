import { View } from "react-native";
import Svg, { Path, Defs, LinearGradient, Stop } from "react-native-svg";

import { useColors } from "@/contexts/ThemeContext";

interface SparklineProps {
  values: number[];
  width: number;
  height: number;
  positive?: boolean;
  fill?: boolean;
  strokeWidth?: number;
}

export function Sparkline({
  values,
  width,
  height,
  positive,
  fill = true,
  strokeWidth = 1.5,
}: SparklineProps) {
  const c = useColors();
  if (!values || values.length < 2) return <View style={{ width, height }} />;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1e-9);
  const dx = width / (values.length - 1);

  const last = values[values.length - 1];
  const first = values[0];
  const isUp = positive ?? last >= first;
  const color = isUp ? c.bullish : c.bearish;

  let d = "";
  values.forEach((v, i) => {
    const x = i * dx;
    const y = height - ((v - min) / range) * height;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)} `;
  });
  const fillPath = `${d} L${width},${height} L0,${height} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={`spark-${color}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.32} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {fill ? <Path d={fillPath} fill={`url(#spark-${color})`} /> : null}
      <Path d={d} stroke={color} strokeWidth={strokeWidth} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

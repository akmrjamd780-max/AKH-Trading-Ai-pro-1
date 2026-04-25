import React, { useState } from "react";
import { View, StyleSheet, PanResponder } from "react-native";
import Svg, { Rect, Line, G, Text as SvgText } from "react-native-svg";
import { useColors } from "@/hooks/useColors";
import { Candle, Signal } from "@/lib/types";

interface Props {
  candles: Candle[];
  signal?: Signal;
  height: number;
  width: number;
}

export function CandleChart({ candles, signal, height, width }: Props) {
  const colors = useColors();
  const [panX, setPanX] = useState(0);
  const [zoom, setZoom] = useState(1);

  if (candles.length === 0) return null;

  const minPrice = Math.min(...candles.map(c => c.low));
  const maxPrice = Math.max(...candles.map(c => c.high));
  const range = maxPrice - minPrice || 1;

  const paddedMin = minPrice - range * 0.1;
  const paddedMax = maxPrice + range * 0.1;
  const paddedRange = paddedMax - paddedMin;

  const visibleCandles = Math.max(10, Math.floor(candles.length / zoom));
  const startIdx = Math.max(0, Math.min(candles.length - visibleCandles, Math.floor(-panX / 10)));
  const sliced = candles.slice(startIdx, startIdx + visibleCandles);

  const candleWidth = width / Math.max(1, sliced.length);

  const getY = (price: number) => height - ((price - paddedMin) / paddedRange) * height;

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (e, gs) => {
      setPanX(prev => prev + gs.dx);
    }
  });

  return (
    <View style={{ width, height, overflow: 'hidden' }} {...panResponder.panHandlers}>
      <Svg width={width} height={height}>
        {sliced.map((c, i) => {
          const x = i * candleWidth;
          const isBull = c.close >= c.open;
          const color = isBull ? colors.bullish : colors.bearish;
          const halfW = candleWidth / 2;
          
          return (
            <G key={c.time}>
              <Line x1={x + halfW} y1={getY(c.high)} x2={x + halfW} y2={getY(c.low)} stroke={color} strokeWidth={1} />
              <Rect 
                x={x + 1} 
                y={getY(Math.max(c.open, c.close))} 
                width={Math.max(1, candleWidth - 2)} 
                height={Math.max(1, Math.abs(getY(c.open) - getY(c.close)))} 
                fill={color} 
              />
            </G>
          );
        })}
        {signal && signal.state !== "NEUTRAL" && (
          <G>
            <Line x1={0} y1={getY(signal.entry)} x2={width} y2={getY(signal.entry)} stroke={colors.info} strokeWidth={1} strokeDasharray="4 4" />
            <Line x1={0} y1={getY(signal.sl)} x2={width} y2={getY(signal.sl)} stroke={colors.destructive} strokeWidth={1} strokeDasharray="4 4" />
            <Line x1={0} y1={getY(signal.tp1)} x2={width} y2={getY(signal.tp1)} stroke={colors.success} strokeWidth={1} strokeDasharray="4 4" />
          </G>
        )}
      </Svg>
    </View>
  );
}

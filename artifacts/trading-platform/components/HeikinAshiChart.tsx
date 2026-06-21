import { View, Text, Dimensions } from "react-native";
import { useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { generateCandles } from "@/lib/mockData";
import type { Candle, MarketSymbol } from "@/lib/types";

export function toHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const ha: Candle[] = [];

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const close = (c.open + c.high + c.low + c.close) / 4;
    const open = i === 0 ? (c.open + c.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2;
    const high = Math.max(c.high, open, close);
    const low = Math.min(c.low, open, close);
    ha.push({ open, high, low, close, volume: c.volume, time: c.time });
  }

  return ha;
}

interface HeikinAshiChartProps {
  symbol: MarketSymbol;
  timeframe?: string;
  bars?: number;
}

export function HeikinAshiChart({ symbol, timeframe = "H1", bars = 24 }: HeikinAshiChartProps) {
  const c = useColors();
  const { t } = useLanguage();
  const { width } = Dimensions.get("window");

  const haCandles = useMemo(() => {
    const candles = generateCandles(symbol, timeframe as any, bars + 5);
    return toHeikinAshi(candles).slice(-bars);
  }, [symbol, timeframe, bars]);

  const min = Math.min(...haCandles.map((c) => c.low));
  const max = Math.max(...haCandles.map((c) => c.high));
  const range = max - min || 1;
  const barW = (width - 40) / bars;
  const chartH = 120;

  return (
    <View style={{ width: "100%", paddingVertical: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
          {t("heikin_ashi") ?? "Heikin-Ashi"}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
          {haCandles.length} {t("bars") ?? "bars"}
        </Text>
      </View>

      <View style={{ width: width - 40, height: chartH, backgroundColor: c.card, borderRadius: 8, borderWidth: 1, borderColor: c.border, padding: 6 }}>
        {haCandles.map((can, i) => {
          const h = ((can.high - min) / range) * chartH;
          const l = ((can.low - min) / range) * chartH;
          const o = ((can.open - min) / range) * chartH;
          const cl = ((can.close - min) / range) * chartH;
          const top = Math.min(o, cl);
          const bottom = Math.max(o, cl);
          const body = bottom - top;
          const isGreen = can.close > can.open;

          return (
            <View key={i} style={{ position: "absolute", left: i * barW + 4, top: 0, width: barW - 2, height: chartH }}>
              {/* Wick */}
              <View
                style={{
                  position: "absolute",
                  left: barW / 2 - 0.5,
                  top: chartH - h,
                  width: 1,
                  height: h - l,
                  backgroundColor: isGreen ? c.bullish : c.bearish,
                  opacity: 0.6,
                }}
              />
              {/* Body */}
              <View
                style={{
                  position: "absolute",
                  left: 2,
                  top: chartH - bottom,
                  width: barW - 4,
                  height: Math.max(body, 1),
                  backgroundColor: isGreen ? c.bullish : c.bearish,
                  borderRadius: 1,
                  opacity: 0.8,
                }}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

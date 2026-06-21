import { View, Text, Pressable } from "react-native";
import { useMemo, useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { generateCandles } from "@/lib/mockData";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol } from "@/lib/types";

interface TrendLineToolProps {
  symbol: MarketSymbol;
  timeframe?: string;
  bars?: number;
}

export function TrendLineTool({ symbol, timeframe = "H1", bars = 30 }: TrendLineToolProps) {
  const c = useColors();
  const { t } = useLanguage();
  const [selected, setSelected] = useState<number[]>([]);

  const candles = useMemo(() => {
    return generateCandles(symbol, timeframe as any, bars + 5).slice(-bars);
  }, [symbol, timeframe, bars]);

  const min = Math.min(...candles.map((c) => c.low));
  const max = Math.max(...candles.map((c) => c.high));
  const range = max - min || 1;

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = [...prev];
      if (next.includes(index)) {
        return next.filter((i) => i !== index);
      }
      if (next.length >= 2) return next;
      return [...next, index].sort((a, b) => a - b);
    });
  };

  const trendLine = useMemo(() => {
    if (selected.length < 2) return null;
    const [i1, i2] = selected;
    const c1 = candles[i1];
    const c2 = candles[i2];
    const p1 = (c1.low + c1.high) / 2;
    const p2 = (c2.low + c2.high) / 2;
    const slope = (p2 - p1) / (i2 - i1);
    const direction = slope > 0 ? "uptrend" : "downtrend";
    const resistance = Math.max(...selected.map((i) => candles[i].high));
    const support = Math.min(...selected.map((i) => candles[i].low));
    return { slope, direction, resistance, support, p1, p2 };
  }, [selected, candles]);

  return (
    <View style={{ width: "100%" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
          {t("trend_line_tool") ?? "Trend Line Tool"}
        </Text>
        {trendLine && (
          <Text style={{
            color: trendLine.direction === "uptrend" ? c.bullish : c.bearish,
            fontSize: 11,
            fontFamily: "Inter_700Bold",
          }}>
            {trendLine.direction === "uptrend" ? "Uptrend" : "Downtrend"}
          </Text>
        )}
      </View>

      <View style={{ flexDirection: "row", gap: 2, height: 60, marginBottom: 10 }}>
        {candles.map((can, i) => {
          const h = ((can.high - min) / range) * 60;
          const l = ((can.low - min) / range) * 60;
          const isSelected = selected.includes(i);
          return (
            <Pressable
              key={i}
              onPress={() => toggle(i)}
              style={{ flex: 1, height: 60, justifyContent: "flex-end" }}
            >
              <View
                style={{
                  position: "absolute",
                  bottom: (can.close - min) / range * 60,
                  left: 0,
                  right: 0,
                  height: Math.max((can.close - can.open) / range * 60, 1),
                  backgroundColor: isSelected ? c.primary : c.bullish,
                  opacity: isSelected ? 1 : 0.6,
                  borderRadius: 1,
                }}
              />
              {isSelected && (
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: 0,
                    right: 0,
                    borderWidth: 1,
                    borderColor: c.primary,
                    borderRadius: 2,
                  }}
                />
              )}
            </Pressable>
          );
        })}
      </View>

      {selected.length === 0 && (
        <Text style={{ color: c.mutedForeground, fontSize: 11, textAlign: "center", marginBottom: 8 }}>
          {t("trend_line_hint") ?? "Tap 2 candles to draw trend line"}
        </Text>
      )}

      {trendLine && (
        <View style={{ gap: 6, padding: 10, backgroundColor: c.card, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Resistance</Text>
            <Text style={{ color: c.bearish, fontSize: 11, fontFamily: "Inter_700Bold" }}>
              {formatPrice(symbol, trendLine.resistance)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Support</Text>
            <Text style={{ color: c.bullish, fontSize: 11, fontFamily: "Inter_700Bold" }}>
              {formatPrice(symbol, trendLine.support)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Slope</Text>
            <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_700Bold" }}>
              {trendLine.slope.toFixed(4)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Angle</Text>
            <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_700Bold" }}>
              {Math.abs(Math.atan(trendLine.slope) * (180 / Math.PI)).toFixed(1)}°
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

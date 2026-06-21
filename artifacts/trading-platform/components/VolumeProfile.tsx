import { View, Text } from "react-native";
import { useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { generateCandles } from "@/lib/mockData";
import type { MarketSymbol } from "@/lib/types";

interface VolumeProfileProps {
  symbol: MarketSymbol;
  timeframe?: string;
  bars?: number;
}

export function VolumeProfile({ symbol, timeframe = "H1", bars = 24 }: VolumeProfileProps) {
  const c = useColors();
  const { t } = useLanguage();

  const profile = useMemo(() => {
    const candles = generateCandles(symbol, timeframe as any, bars + 5);
    const recent = candles.slice(-bars);

    const minPrice = Math.min(...recent.map((c) => c.low));
    const maxPrice = Math.max(...recent.map((c) => c.high));
    const range = maxPrice - minPrice;
    const rowCount = 12;
    const rowSize = range / rowCount;

    const rows: { price: number; volume: number; bidVol: number; askVol: number }[] = [];

    for (let i = 0; i < rowCount; i++) {
      const low = minPrice + i * rowSize;
      const high = low + rowSize;
      let volume = 0;
      let bidVol = 0;
      let askVol = 0;

      recent.forEach((c) => {
        const overlap = Math.min(c.high, high) - Math.max(c.low, low);
        if (overlap > 0) {
          const frac = overlap / (c.high - c.low);
          const vol = c.volume * frac;
          volume += vol;
          if (c.close > c.open) askVol += vol;
          else bidVol += vol;
        }
      });

      rows.push({ price: (low + high) / 2, volume, bidVol, askVol });
    }

    const maxVol = Math.max(...rows.map((r) => r.volume), 1);
    const pocIndex = rows.reduce((best, r, i) => (r.volume > rows[best].volume ? i : best), 0);

    return { rows, maxVol, pocIndex, minPrice, maxPrice };
  }, [symbol, timeframe, bars]);

  return (
    <View style={{ width: "100%" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
          {t("volume_profile") ?? "Volume Profile"}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
          POC: {profile.rows[profile.pocIndex]?.price.toFixed(2) ?? "--"}
        </Text>
      </View>

      <View style={{ gap: 2 }}>
        {profile.rows.map((row, i) => {
          const width = (row.volume / profile.maxVol) * 100;
          const isPOC = i === profile.pocIndex;
          return (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ color: c.mutedForeground, fontSize: 9, width: 50, textAlign: "right" }} numberOfLines={1}>
                {row.price.toFixed(2)}
              </Text>
              <View style={{ flex: 1, height: 14, backgroundColor: c.muted, borderRadius: 2, overflow: "hidden" }}>
                <View
                  style={{
                    width: `${width}%`,
                    height: "100%",
                    backgroundColor: isPOC ? c.primary : c.bullish,
                    borderRadius: 2,
                    opacity: isPOC ? 1 : 0.6,
                  }}
                />
              </View>
              <Text style={{ color: c.mutedForeground, fontSize: 9, width: 40 }}>
                {(row.volume / 1000).toFixed(0)}K
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

import { View, Text, ScrollView } from "react-native";
import { useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { generateCandles } from "@/lib/mockData";
import { detectPatterns, getPatternName, PatternKey } from "@/lib/patterns";
import type { MarketSymbol } from "@/lib/types";

interface PatternOverlayProps {
  symbol: MarketSymbol;
  timeframe?: string;
  maxPatterns?: number;
}

export function PatternOverlay({ symbol, timeframe = "H1", maxPatterns = 5 }: PatternOverlayProps) {
  const c = useColors();
  const { t } = useLanguage();

  const patterns = useMemo(() => {
    const candles = generateCandles(symbol, timeframe as any, 30);
    return detectPatterns(candles).slice(0, maxPatterns);
  }, [symbol, timeframe, maxPatterns]);

  if (patterns.length === 0) {
    return (
      <View style={{ padding: 12, backgroundColor: c.card, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
        <Text style={{ color: c.mutedForeground, fontSize: 12, textAlign: "center" }}>
          {t("no_patterns") ?? "No patterns detected"}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {patterns.map((p, i) => {
        const isBullish = p.direction === "bullish";
        const isBearish = p.direction === "bearish";
        return (
          <View
            key={i}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: isBullish ? c.bullish + "10" : isBearish ? c.bearish + "10" : c.muted + "30",
              borderWidth: 1,
              borderColor: isBullish ? c.bullish + "30" : isBearish ? c.bearish + "30" : c.border,
              minWidth: 140,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: isBullish ? c.bullish : isBearish ? c.bearish : c.mutedForeground,
                }}
              />
              <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
                {getPatternName(p.key)}
              </Text>
            </View>
            <Text style={{ color: c.mutedForeground, fontSize: 9, lineHeight: 14 }}>
              {p.description}
            </Text>
            <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 4 }}>
              {t("confidence") ?? "Confidence"}: {p.confidence}%
            </Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

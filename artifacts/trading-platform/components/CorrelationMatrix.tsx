import { View, Text, ScrollView } from "react-native";
import { useState, useEffect } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { MarketSymbol } from "@/lib/types";
import { ALL_SYMBOLS } from "@/lib/symbols";
import { generateCorrelationMatrix, CorrelationResult } from "@/lib/calculators";

export function CorrelationMatrix() {
  const c = useColors();
  const { t } = useLanguage();
  const [correlations, setCorrelations] = useState<CorrelationResult[]>([]);
  const [loading, setLoading] = useState(false);

  const runCorrelation = () => {
    setLoading(true);
    setTimeout(() => {
      const results = generateCorrelationMatrix(ALL_SYMBOLS);
      setCorrelations(results);
      setLoading(false);
    }, 800);
  };

  useEffect(() => {
    runCorrelation();
  }, []);

  const getColor = (correlation: number) => {
    const abs = Math.abs(correlation);
    if (abs > 0.7) return correlation > 0 ? c.bullish : c.bearish;
    if (abs > 0.4) return correlation > 0 ? c.bullish + "AA" : c.bearish + "AA";
    return c.mutedForeground;
  };

  const getBg = (correlation: number) => {
    const abs = Math.abs(correlation);
    if (abs > 0.7) return correlation > 0 ? c.bullish + "15" : c.bearish + "15";
    if (abs > 0.4) return correlation > 0 ? c.bullish + "08" : c.bearish + "08";
    return "transparent";
  };

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 12 }}>
        {t("correlation_title") ?? "Correlation Matrix"}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {/* Header row */}
          <View style={{ flexDirection: "row" }}>
            <View style={{ width: 60, height: 40, justifyContent: "center", alignItems: "center" }}>
              <Text style={{ color: c.mutedForeground, fontSize: 10 }}></Text>
            </View>
            {ALL_SYMBOLS.map((s) => (
              <View key={s} style={{ width: 60, height: 40, justifyContent: "center", alignItems: "center" }}>
                <Text style={{ color: c.foreground, fontSize: 9, fontFamily: "Inter_600SemiBold" }} numberOfLines={1}>
                  {s}
                </Text>
              </View>
            ))}
          </View>

          {/* Matrix rows */}
          {ALL_SYMBOLS.map((rowSymbol) => (
            <View key={rowSymbol} style={{ flexDirection: "row" }}>
              <View style={{ width: 60, height: 40, justifyContent: "center", alignItems: "center", backgroundColor: c.muted + "30" }}>
                <Text style={{ color: c.foreground, fontSize: 9, fontFamily: "Inter_600SemiBold" }} numberOfLines={1}>
                  {rowSymbol}
                </Text>
              </View>
              {ALL_SYMBOLS.map((colSymbol) => {
                if (rowSymbol === colSymbol) {
                  return (
                    <View key={colSymbol} style={{ width: 60, height: 40, justifyContent: "center", alignItems: "center", backgroundColor: c.muted + "20" }}>
                      <Text style={{ color: c.mutedForeground, fontSize: 10 }}>1.00</Text>
                    </View>
                  );
                }
                const corr = correlations.find(
                  (c) => (c.symbolA === rowSymbol && c.symbolB === colSymbol) || (c.symbolA === colSymbol && c.symbolB === rowSymbol)
                );
                return (
                  <View
                    key={colSymbol}
                    style={{
                      width: 60,
                      height: 40,
                      justifyContent: "center",
                      alignItems: "center",
                      backgroundColor: corr ? getBg(corr.correlation) : "transparent",
                    }}
                  >
                    <Text style={{ color: corr ? getColor(corr.correlation) : c.mutedForeground, fontSize: 10, fontFamily: "Inter_500Medium" }}>
                      {corr ? corr.correlation.toFixed(2) : "--"}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Legend */}
      <View style={{ flexDirection: "row", gap: 16, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <View style={{ width: 12, height: 12, backgroundColor: c.bullish + "15", borderRadius: 2 }} />
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("correlation_strong_positive") ?? "Strong +"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <View style={{ width: 12, height: 12, backgroundColor: c.bearish + "15", borderRadius: 2 }} />
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("correlation_strong_negative") ?? "Strong -"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <View style={{ width: 12, height: 12, backgroundColor: c.mutedForeground, borderRadius: 2 }} />
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("correlation_weak") ?? "Weak"}</Text>
        </View>
      </View>
    </View>
  );
}

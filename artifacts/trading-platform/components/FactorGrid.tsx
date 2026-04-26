import { View, Text } from "react-native";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { FactorScore } from "@/lib/types";
import type { TranslationKey } from "@/lib/i18n";

const FACTOR_KEYS: Record<FactorScore["name"], TranslationKey> = {
  trend: "factor_trend",
  structure: "factor_structure",
  momentum: "factor_momentum",
  volatility: "factor_volatility",
  liquidity: "factor_liquidity",
  volume: "factor_volume",
  support_resistance: "factor_support_resistance",
  mtf_confluence: "factor_mtf_confluence",
  pattern: "factor_pattern",
};

export function FactorGrid({ factors }: { factors: FactorScore[] }) {
  const c = useColors();
  const { t, isRTL } = useLanguage();

  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", marginHorizontal: -4 }}>
      {factors.map((f) => {
        const v = f.score;
        const intensity = Math.abs(v) / 2;
        const color = v > 0 ? c.bullish : v < 0 ? c.bearish : c.mutedForeground;
        const bg = v === 0 ? c.muted : color + Math.round(intensity * 40 + 20).toString(16).padStart(2, "0");
        return (
          <View
            key={f.name}
            style={{
              width: "33.333%",
              padding: 4,
            }}
          >
            <View
              style={{
                backgroundColor: bg,
                borderRadius: 10,
                padding: 10,
                alignItems: "center",
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <Text style={{ color: c.mutedForeground, fontSize: 10, marginBottom: 4 }} numberOfLines={1}>
                {t(FACTOR_KEYS[f.name])}
              </Text>
              <Text style={{ color, fontFamily: "Inter_700Bold", fontSize: 16 }}>
                {v > 0 ? "+" : ""}
                {v}
              </Text>
              <View style={{ flexDirection: "row", marginTop: 6, gap: 2 }}>
                {[-2, -1, 1, 2].map((n) => (
                  <View
                    key={n}
                    style={{
                      width: 6,
                      height: 4,
                      borderRadius: 1,
                      backgroundColor:
                        (v > 0 && n > 0 && n <= v) || (v < 0 && n < 0 && n >= v) ? color : c.border,
                    }}
                  />
                ))}
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

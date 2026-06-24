import { ScrollView, Pressable, Text } from "react-native";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Timeframe } from "@/lib/types";

const ALL_TF: Timeframe[] = ["M1", "M3", "M5", "M10", "M15", "M20", "M30", "M45", "H1", "H2", "H4", "D1", "W1", "MN"];

export function TimeframeBar({
  value,
  onChange,
  options = ALL_TF,
}: {
  value: Timeframe;
  onChange: (tf: Timeframe) => void;
  options?: Timeframe[];
}) {
  const c = useColors();
  const { isRTL } = useLanguage();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 6, flexDirection: isRTL ? "row-reverse" : "row" }}
    >
      {options.map((tf) => {
        const active = tf === value;
        return (
          <Pressable
            key={tf}
            onPress={() => onChange(tf)}
            style={{
              minWidth: 44,
              alignItems: "center",
              paddingVertical: 6,
              paddingHorizontal: 10,
              borderRadius: 8,
              backgroundColor: active ? c.primary + "22" : "transparent",
              borderWidth: 1,
              borderColor: active ? c.primary : c.border,
            }}
          >
            <Text
              style={{
                color: active ? c.primary : c.mutedForeground,
                fontFamily: active ? "Inter_700Bold" : "Inter_500Medium",
                fontSize: 12,
              }}
            >
              {tf}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

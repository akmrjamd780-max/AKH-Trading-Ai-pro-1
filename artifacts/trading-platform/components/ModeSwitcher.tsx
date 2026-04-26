import { ScrollView, Pressable, Text } from "react-native";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { ALL_MODES } from "@/lib/modes";
import type { TradingMode } from "@/lib/types";

interface ModeSwitcherProps {
  value: TradingMode;
  onChange: (m: TradingMode) => void;
}

export function ModeSwitcher({ value, onChange }: ModeSwitcherProps) {
  const c = useColors();
  const { isRTL } = useLanguage();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 8, flexDirection: isRTL ? "row-reverse" : "row" }}
    >
      {ALL_MODES.map((m) => {
        const active = m === value;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: active ? c.primary : c.card,
              borderWidth: 1,
              borderColor: active ? c.primary : c.border,
            }}
          >
            <Text
              style={{
                color: active ? c.primaryForeground : c.foreground,
                fontFamily: "Inter_600SemiBold",
                fontSize: 12,
              }}
            >
              {m}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

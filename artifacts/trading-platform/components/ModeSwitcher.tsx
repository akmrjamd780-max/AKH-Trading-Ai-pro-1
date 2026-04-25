import React from "react";
import { ScrollView, TouchableOpacity, Text, StyleSheet } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { TradingMode } from "@/lib/types";

const MODES: TradingMode[] = ["Scalp Fast", "Balanced", "Institutional", "Swing", "Day", "Medium", "Long"];

export function ModeSwitcher() {
  const colors = useColors();
  const { mode, setMode } = useTradingMode();

  return (
    <ScrollView 
      horizontal 
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {MODES.map((m) => {
        const isActive = mode === m;
        return (
          <TouchableOpacity
            key={m}
            onPress={() => setMode(m)}
            style={[
              styles.chip,
              { 
                backgroundColor: isActive ? colors.primary : colors.card,
                borderColor: isActive ? colors.primary : colors.border
              }
            ]}
          >
            <Text
              style={[
                styles.text,
                { color: isActive ? colors.primaryForeground : colors.text }
              ]}
            >
              {m}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  text: {
    fontSize: 14,
    fontWeight: "600",
  },
});

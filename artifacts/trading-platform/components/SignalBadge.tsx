import { View, Text } from "react-native";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { SignalState } from "@/lib/types";
import type { TranslationKey } from "@/lib/i18n";

interface SignalBadgeProps {
  state: SignalState;
  size?: "sm" | "md";
}

const KEY_MAP: Record<SignalState, TranslationKey> = {
  BUY: "buy",
  SELL: "sell",
  NEUTRAL: "neutral",
  PENDING_BUY: "pending_buy",
  PENDING_SELL: "pending_sell",
  WAIT: "wait",
  INVALID: "invalid",
  HIGH_RISK: "high_risk",
};

export function SignalBadge({ state, size = "sm" }: SignalBadgeProps) {
  const c = useColors();
  const { t } = useLanguage();
  const isBuy = state === "BUY" || state === "PENDING_BUY";
  const isSell = state === "SELL" || state === "PENDING_SELL";
  const isWarn = state === "WAIT" || state === "INVALID" || state === "HIGH_RISK";
  const bg = isBuy ? c.bullish + "1F" : isSell ? c.bearish + "1F" : isWarn ? c.primary + "1F" : c.muted;
  const fg = isBuy ? c.bullish : isSell ? c.bearish : isWarn ? c.primary : c.mutedForeground;
  return (
    <View
      style={{
        backgroundColor: bg,
        paddingHorizontal: size === "sm" ? 8 : 12,
        paddingVertical: size === "sm" ? 3 : 5,
        borderRadius: 6,
        alignSelf: "flex-start",
      }}
    >
      <Text
        style={{
          color: fg,
          fontFamily: "Inter_700Bold",
          fontSize: size === "sm" ? 10 : 12,
          letterSpacing: 0.4,
        }}
      >
        {t(KEY_MAP[state]).toUpperCase()}
      </Text>
    </View>
  );
}

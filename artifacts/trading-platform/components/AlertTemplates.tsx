import { View, Text, Pressable } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { hapticLight, hapticSuccess } from "@/lib/haptic";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import { Platform } from "react-native";
import type { AlertType } from "@/lib/types";

interface AlertTemplate {
  id: string;
  label: string;
  type: AlertType;
  condition: "above" | "below";
  offsetPercent: number;
}

const TEMPLATES: AlertTemplate[] = [
  { id: "breakout_up", label: "Breakout Above", type: "price_above", condition: "above", offsetPercent: 0.5 },
  { id: "breakout_down", label: "Breakout Below", type: "price_below", condition: "below", offsetPercent: 0.5 },
  { id: "support_test", label: "Support Test", type: "price_below", condition: "below", offsetPercent: 0.2 },
  { id: "resistance_test", label: "Resistance Test", type: "price_above", condition: "above", offsetPercent: 0.2 },
  { id: "buy_signal", label: "Buy Signal Trigger", type: "signal_buy", condition: "above", offsetPercent: 0 },
  { id: "sell_signal", label: "Sell Signal Trigger", type: "signal_sell", condition: "below", offsetPercent: 0 },
];

export function AlertTemplates() {
  const c = useColors();
  const { t } = useLanguage();
  const { add } = useAlerts();
  const isIOS = Platform.OS === "ios";

  return (
    <View style={{ width: "100%" }}>
      <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 10 }}>
        {t("alert_templates") ?? "Alert Templates"}
      </Text>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {TEMPLATES.map((template) => (
          <Pressable
            key={template.id}
            onPress={() => {
              hapticLight();
              // In a real app, this would show a symbol picker first
              // For now, we just show a toast-like feedback
              hapticSuccess();
            }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.border,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            {isIOS ? (
              <SymbolView name="bell.badge" size={14} tintColor={c.primary} />
            ) : (
              <Feather name="bell" size={14} color={c.primary} />
            )}
            <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_500Medium" }}>
              {template.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

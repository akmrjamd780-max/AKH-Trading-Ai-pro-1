import { View, Text, Pressable } from "react-native";
import { useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface CheckItem {
  id: string;
  label: string;
  required: boolean;
}

export function TradeChecklist() {
  const c = useColors();
  const { t } = useLanguage();
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const items: CheckItem[] = [
    { id: "trend", label: t("check_trend") ?? "Trend identified (HTF aligned)", required: true },
    { id: "structure", label: t("check_structure") ?? "Structure clear (BOS/CHoCH)", required: true },
    { id: "zone", label: t("check_zone") ?? "Entry zone valid (premium/discount)", required: true },
    { id: "signal", label: t("check_signal") ?? "Signal active on chosen TF", required: true },
    { id: "rr", label: t("check_rr") ?? "R:R acceptable (≥1.5)", required: true },
    { id: "risk", label: t("check_risk") ?? "Risk within limit (≤2%)", required: true },
    { id: "liquidity", label: t("check_liquidity") ?? "Liquidity pool targeted", required: false },
    { id: "confluence", label: t("check_confluence") ?? "Multi-timeframe confluence", required: false },
    { id: "news", label: t("check_news") ?? "No high-impact news soon", required: false },
    { id: "emotions", label: t("check_emotions") ?? "Emotional state calm", required: false },
  ];

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const requiredItems = items.filter((i) => i.required);
  const requiredChecked = requiredItems.filter((i) => checked.has(i.id)).length;
  const allRequired = requiredChecked === requiredItems.length;
  const totalChecked = checked.size;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold" }}>
          {t("checklist_title") ?? "Pre-Trade Checklist"}
        </Text>
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: allRequired ? c.bullish + "15" : c.bearish + "15" }}>
          <Text style={{ color: allRequired ? c.bullish : c.bearish, fontSize: 11, fontFamily: "Inter_700Bold" }}>
            {requiredChecked}/{requiredItems.length} {t("required") ?? "required"}
          </Text>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        {items.map((item) => {
          const isChecked = checked.has(item.id);
          return (
            <Pressable
              key={item.id}
              onPress={() => toggle(item.id)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                padding: 12,
                borderRadius: 8,
                backgroundColor: isChecked ? c.bullish + "08" : c.card,
                borderWidth: 1,
                borderColor: isChecked ? c.bullish + "30" : c.border,
              }}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 4,
                  borderWidth: 2,
                  borderColor: isChecked ? c.bullish : c.border,
                  backgroundColor: isChecked ? c.bullish : "transparent",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                {isChecked && (
                  <Text style={{ color: "#fff", fontSize: 12, fontWeight: "800" }}>
                    ✓
                  </Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.foreground, fontSize: 13, fontFamily: isChecked ? "Inter_500Medium" : "Inter_400Regular" }}>
                  {item.label}
                </Text>
                {item.required && (
                  <Text style={{ color: c.bearish, fontSize: 10, marginTop: 2 }}>
                    {t("required") ?? "Required"}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      {allRequired && (
        <View style={{ marginTop: 16, padding: 12, backgroundColor: c.bullish + "10", borderRadius: 8, borderWidth: 1, borderColor: c.bullish + "30" }}>
          <Text style={{ color: c.bullish, fontSize: 13, fontFamily: "Inter_700Bold", textAlign: "center" }}>
            {t("checklist_ready") ?? "Ready to trade — all required checks passed"}
          </Text>
        </View>
      )}
    </View>
  );
}

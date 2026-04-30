import { Modal, View, Text, Pressable, Switch, ScrollView } from "react-native";
import { SymbolView } from "expo-symbols";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/lib/i18n";

export interface ChartLayers {
  ema: boolean;
  bb: boolean;
  vwap: boolean;
  rsi: boolean;
  macd: boolean;
  volume: boolean;
  sr: boolean;
  fvg: boolean;
  structure: boolean;
  liquidity: boolean;
  fib: boolean;
}

export const DEFAULT_LAYERS: ChartLayers = {
  ema: true,
  bb: false,
  vwap: false,
  rsi: true,
  macd: false,
  volume: true,
  sr: true,
  fvg: true,
  structure: true,
  liquidity: false,
  fib: true,
};

interface Row {
  key: keyof ChartLayers;
  labelKey: TranslationKey;
}

const ROWS: Row[] = [
  { key: "ema", labelKey: "indicator_ema" },
  { key: "bb", labelKey: "indicator_bb" },
  { key: "vwap", labelKey: "indicator_vwap" },
  { key: "rsi", labelKey: "indicator_rsi" },
  { key: "macd", labelKey: "indicator_macd" },
  { key: "volume", labelKey: "indicator_volume" },
  { key: "sr", labelKey: "indicator_sr" },
  { key: "fvg", labelKey: "indicator_fvg" },
  { key: "structure", labelKey: "indicator_structure" },
  { key: "liquidity", labelKey: "indicator_liquidity" },
  { key: "fib", labelKey: "ind_fib" },
];

export function IndicatorPanel({
  visible,
  layers,
  onChange,
  onClose,
}: {
  visible: boolean;
  layers: ChartLayers;
  onChange: (l: ChartLayers) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "#0008", justifyContent: "flex-end" }}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{ backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12, maxHeight: "75%" }}
        >
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <View style={{ width: 40, height: 4, backgroundColor: c.border, borderRadius: 2 }} />
          </View>
          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              marginBottom: 4,
            }}
          >
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>{t("chart_indicators")}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name="xmark" size={20} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>×</Text>} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, paddingBottom: 24 }}>
            {ROWS.map((r) => (
              <View
                key={r.key}
                style={{
                  flexDirection: isRTL ? "row-reverse" : "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: c.border,
                }}
              >
                <Text style={{ color: c.foreground, fontFamily: "Inter_500Medium", fontSize: 14 }}>{t(r.labelKey)}</Text>
                <Switch
                  value={layers[r.key]}
                  onValueChange={(v) => onChange({ ...layers, [r.key]: v })}
                  trackColor={{ true: c.primary, false: c.border }}
                  thumbColor={c.card}
                />
              </View>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

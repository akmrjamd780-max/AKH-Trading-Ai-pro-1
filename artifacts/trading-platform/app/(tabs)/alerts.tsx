import { useState } from "react";
import { View, Text, ScrollView, Pressable, Modal, TextInput, Switch } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { SymbolPicker } from "@/components/SymbolPicker";
import { AlertTemplates } from "@/components/AlertTemplates";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { formatPrice, formatRelative } from "@/lib/format";
import { lastClose } from "@/lib/mockData";
import { useLivePrices } from "@/contexts/LivePriceContext";
import type { AlertType, MarketSymbol } from "@/lib/types";
import type { TranslationKey } from "@/lib/i18n";

const TYPES: { v: AlertType; key: TranslationKey }[] = [
  { v: "price_above", key: "alert_price_above" },
  { v: "price_below", key: "alert_price_below" },
  { v: "signal_buy", key: "alert_signal_buy" },
  { v: "signal_sell", key: "alert_signal_sell" },
  { v: "structure_break", key: "alert_structure_break" },
];

export default function AlertsScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { alerts, add, remove, toggle, clearAll } = useAlerts();
  const [open, setOpen] = useState(false);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>{t("alerts_title")}</Text>
        <Pressable
          onPress={() => setOpen(true)}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            backgroundColor: c.primary,
            borderRadius: 10,
            flexDirection: isRTL ? "row-reverse" : "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          <SymbolView name="plus" size={12} tintColor={c.primaryForeground} fallback={<Text style={{ color: c.primaryForeground }}>+</Text>} />
          <Text style={{ color: c.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 12 }}>{t("alerts_new")}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {/* Alert Templates */}
        <View style={{ marginBottom: 16 }}>
          <AlertTemplates />
        </View>

        {alerts.length === 0 ? (
          <View style={{ alignItems: "center", paddingVertical: 60 }}>
            <SymbolView name="bell.slash" size={36} tintColor={c.mutedForeground} fallback={<Text>·</Text>} />
            <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 12 }}>{t("alerts_no_alerts")}</Text>
          </View>
        ) : (
          <Card padding={0}>
            {alerts.map((a, i) => {
              const typeKey = TYPES.find((x) => x.v === a.type)?.key ?? "alert_price_above";
              return (
                <View
                  key={a.id}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    borderBottomWidth: i === alerts.length - 1 ? 0 : 1,
                    borderBottomColor: c.border,
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{a.symbol}</Text>
                      <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{t(typeKey)}</Text>
                    </View>
                    {a.threshold !== undefined ? (
                      <Text style={{ color: c.foreground, fontSize: 12, marginTop: 2 }}>
                        {formatPrice(a.symbol, a.threshold)}
                      </Text>
                    ) : null}
                    <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                      {formatRelative(a.createdAt, language)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
                    <Switch
                      value={a.active}
                      onValueChange={() => toggle(a.id)}
                      trackColor={{ true: c.primary, false: c.border }}
                      thumbColor={c.card}
                    />
                    <Pressable onPress={() => remove(a.id)} hitSlop={6}>
                      <SymbolView name="trash" size={16} tintColor={c.bearish} fallback={<Text style={{ color: c.bearish }}>×</Text>} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </Card>
        )}

        {alerts.length > 0 ? (
          <Pressable
            onPress={clearAll}
            style={{
              marginTop: 16,
              alignSelf: "center",
              paddingVertical: 8,
              paddingHorizontal: 16,
            }}
          >
            <Text style={{ color: c.bearish, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
              {t("settings_clear_alerts")}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <NewAlertModal visible={open} onClose={() => setOpen(false)} onAdd={(a) => add(a)} />
    </SafeAreaView>
  );
}

function NewAlertModal({
  visible,
  onClose,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (a: { symbol: MarketSymbol; type: AlertType; threshold?: number }) => void;
}) {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const [sym, setSym] = useState<MarketSymbol>("XAUUSD");
  const [type, setType] = useState<AlertType>("price_above");
  const [thr, setThr] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const { getQuote } = useLivePrices();

  const needsThreshold = type === "price_above" || type === "price_below";
  const liveNow = getQuote(sym)?.price ?? lastClose(sym);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "#0008", justifyContent: "flex-end" }}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: c.background,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 12,
            paddingBottom: 24,
          }}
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
              marginBottom: 12,
            }}
          >
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>{t("alerts_new")}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name="xmark" size={18} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>×</Text>} />
            </Pressable>
          </View>

          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            <View>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 6 }}>{t("symbol")}</Text>
              <Pressable
                onPress={() => setPickerOpen(true)}
                style={{
                  backgroundColor: c.muted,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 12,
                  flexDirection: isRTL ? "row-reverse" : "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{sym}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 11 }}>
                  Now: {formatPrice(sym, liveNow)}
                </Text>
              </Pressable>
            </View>

            <View>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 6 }}>{t("alerts_type")}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, flexDirection: isRTL ? "row-reverse" : "row" }}
              >
                {TYPES.map((tp) => {
                  const active = type === tp.v;
                  return (
                    <Pressable
                      key={tp.v}
                      onPress={() => setType(tp.v)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 999,
                        backgroundColor: active ? c.primary : c.muted,
                      }}
                    >
                      <Text style={{ color: active ? c.primaryForeground : c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                        {t(tp.key)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {needsThreshold ? (
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 6 }}>{t("alerts_threshold")}</Text>
                <TextInput
                  value={thr}
                  onChangeText={setThr}
                  keyboardType="decimal-pad"
                  placeholder={String(liveNow.toFixed(4))}
                  placeholderTextColor={c.mutedForeground}
                  style={{
                    backgroundColor: c.muted,
                    color: c.foreground,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 12,
                    fontSize: 14,
                    fontFamily: "Inter_600SemiBold",
                  }}
                />
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                onAdd({
                  symbol: sym,
                  type,
                  threshold: needsThreshold ? Number(thr) || liveNow : undefined,
                });
                setThr("");
                onClose();
              }}
              style={{
                backgroundColor: c.primary,
                paddingVertical: 12,
                borderRadius: 10,
                alignItems: "center",
                marginTop: 6,
              }}
            >
              <Text style={{ color: c.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{t("save")}</Text>
            </Pressable>
          </View>
          <SymbolPicker visible={pickerOpen} current={sym} onSelect={setSym} onClose={() => setPickerOpen(false)} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

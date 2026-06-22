import { useState } from "react";
import { View, Text, ScrollView, Pressable, Modal, TextInput, Switch, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { SymbolPicker } from "@/components/SymbolPicker";
import { TopBar } from "@/components/TopBar";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { formatPrice, formatRelative } from "@/lib/format";
import { lastClose } from "@/lib/mockData";
import { useLivePrices } from "@/contexts/LivePriceContext";
import type { AlertType, MarketSymbol } from "@/lib/types";

const ALERT_TYPES: { v: AlertType; ar: string; en: string; icon: string }[] = [
  { v: "price_above", ar: "السعر فوق", en: "Price Above", icon: "trending-up" },
  { v: "price_below", ar: "السعر دون", en: "Price Below", icon: "trending-down" },
  { v: "signal_buy", ar: "إشارة شراء", en: "Buy Signal", icon: "arrow-up-circle" },
  { v: "signal_sell", ar: "إشارة بيع", en: "Sell Signal", icon: "arrow-down-circle" },
  { v: "structure_break", ar: "كسر هيكلي", en: "Structure Break", icon: "activity" },
];

const SESSION_ALERTS = [
  { id: "london_open", ar: "افتتاح لندن", en: "London Open" },
  { id: "ny_open", ar: "افتتاح نيويورك", en: "New York Open" },
  { id: "london_close", ar: "إغلاق لندن", en: "London Close" },
  { id: "overlap", ar: "تداخل لندن/نيويورك", en: "London/NY Overlap" },
];

export default function AlertsScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { alerts, add, remove, toggle, clearAll } = useAlerts();
  const [modalOpen, setModalOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "triggered">("all");

  const filtered = alerts.filter((a) => {
    if (activeFilter === "active") return a.active;
    if (activeFilter === "triggered") return !a.active;
    return true;
  });

  const typeLabel = (type: AlertType) => {
    const found = ALERT_TYPES.find((t) => t.v === type);
    return found ? (language === "ar" ? found.ar : found.en) : type;
  };

  const typeIcon = (type: AlertType) => (ALERT_TYPES.find((t) => t.v === type)?.icon ?? "bell") as any;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "التنبيهات" : "Alerts"} />

      {/* Header action */}
      <View style={[styles.headerRow, { borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <View style={[styles.filterRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          {(["all", "active", "triggered"] as const).map((f) => {
            const labels: Record<string, { ar: string; en: string }> = {
              all: { ar: "الكل", en: "All" },
              active: { ar: "نشط", en: "Active" },
              triggered: { ar: "مُفعَّل", en: "Triggered" },
            };
            const active = activeFilter === f;
            return (
              <Pressable key={f} onPress={() => setActiveFilter(f)} style={[styles.filterBtn, { backgroundColor: active ? c.primary + "18" : "transparent", borderColor: active ? c.primary : c.border }]}>
                <Text style={[styles.filterText, { color: active ? c.primary : c.mutedForeground, fontFamily: isRTL ? (active ? "Cairo_700Bold" : "Cairo_400Regular") : (active ? "Inter_700Bold" : "Inter_400Regular") }]}>
                  {language === "ar" ? labels[f].ar : labels[f].en}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => setModalOpen(true)}
          style={[styles.addBtn, { backgroundColor: c.primary, flexDirection: isRTL ? "row-reverse" : "row" }]}
        >
          <Feather name="plus" size={14} color={c.primaryForeground} />
          <Text style={[styles.addBtnText, { color: c.primaryForeground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
            {language === "ar" ? "جديد" : "New"}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 10 }} showsVerticalScrollIndicator={false}>
        {/* Session alerts info */}
        <View style={[styles.sessionCard, { backgroundColor: c.primary + "0e", borderColor: c.primary + "30" }]}>
          <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginBottom: 8 }]}>
            <Feather name="globe" size={14} color={c.primary} />
            <Text style={[styles.sessionTitle, { color: c.primary, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
              {language === "ar" ? "تنبيهات الجلسات" : "Session Alerts"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {SESSION_ALERTS.map((s) => (
              <View key={s.id} style={[styles.sessionBadge, { backgroundColor: c.card, borderColor: c.border }]}>
                <Text style={[styles.sessionBadgeText, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
                  {language === "ar" ? s.ar : s.en}
                </Text>
              </View>
            ))}
          </View>
          <Text style={[styles.sessionNote, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular", textAlign: isRTL ? "right" : "left" }]}>
            {language === "ar" ? "تنبيهات الجلسات ستكون متاحة قريباً مع إشعارات الهاتف." : "Session alerts will be available soon with push notifications."}
          </Text>
        </View>

        {filtered.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="bell-off" size={36} color={c.mutedForeground} />
            <Text style={[styles.emptyText, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
              {language === "ar" ? "لا توجد تنبيهات" : "No alerts configured"}
            </Text>
          </View>
        ) : (
          <Card padding={0}>
            {filtered.map((a, i) => (
              <View key={a.id} style={[styles.alertRow, { borderBottomWidth: i === filtered.length - 1 ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <View style={[styles.alertIcon, { backgroundColor: a.active ? c.primary + "18" : c.muted }]}>
                  <Feather name={typeIcon(a.type)} size={14} color={a.active ? c.primary : c.mutedForeground} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }]}>
                    <Text style={[styles.alertSymbol, { color: c.foreground, fontFamily: "Inter_700Bold" }]}>{a.symbol}</Text>
                    <Text style={[styles.alertType, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>{typeLabel(a.type)}</Text>
                  </View>
                  {a.threshold !== undefined && (
                    <Text style={[styles.alertThreshold, { color: c.foreground, fontFamily: "Inter_600SemiBold" }]}>
                      {formatPrice(a.symbol, a.threshold)}
                    </Text>
                  )}
                  <Text style={[styles.alertTime, { color: c.mutedForeground }]}>{formatRelative(a.createdAt, language)}</Text>
                </View>
                <View style={[styles.alertActions, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                  <Switch value={a.active} onValueChange={() => toggle(a.id)} trackColor={{ true: c.primary, false: c.border }} thumbColor={c.card} />
                  <Pressable onPress={() => remove(a.id)} hitSlop={6}>
                    <Feather name="trash-2" size={16} color={c.bearish} />
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
        )}

        {alerts.length > 0 && (
          <Pressable onPress={clearAll} style={styles.clearBtn}>
            <Text style={[styles.clearText, { color: c.bearish, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
              {language === "ar" ? "مسح جميع التنبيهات" : "Clear All Alerts"}
            </Text>
          </Pressable>
        )}
      </ScrollView>

      <NewAlertModal visible={modalOpen} onClose={() => setModalOpen(false)} onAdd={(a) => add(a)} />
    </SafeAreaView>
  );
}

function NewAlertModal({ visible, onClose, onAdd }: { visible: boolean; onClose: () => void; onAdd: (a: { symbol: MarketSymbol; type: AlertType; threshold?: number }) => void }) {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const [sym, setSym] = useState<MarketSymbol>("XAUUSD");
  const [type, setType] = useState<AlertType>("price_above");
  const [thr, setThr] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const { getQuote } = useLivePrices();

  const needsThreshold = type === "price_above" || type === "price_below";
  const liveNow = getQuote(sym)?.price ?? lastClose(sym);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "#0009", justifyContent: "flex-end" }}>
        <Pressable onPress={(e) => e.stopPropagation()} style={[styles.modal, { backgroundColor: c.background }]}>
          <View style={styles.handleBar}>
            <View style={[styles.handle, { backgroundColor: c.border }]} />
          </View>
          <View style={[styles.modalHeader, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <Text style={[styles.modalTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
              {language === "ar" ? "تنبيه جديد" : "New Alert"}
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Feather name="x" size={20} color={c.mutedForeground} />
            </Pressable>
          </View>

          <View style={{ paddingHorizontal: 16, gap: 14 }}>
            <View>
              <Text style={[styles.modalLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                {language === "ar" ? "الرمز" : "Symbol"}
              </Text>
              <Pressable onPress={() => setPickerOpen(true)} style={[styles.symBtn, { backgroundColor: c.muted, borderColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15 }}>{sym}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{language === "ar" ? "الآن:" : "Now:"} {formatPrice(sym, liveNow)}</Text>
              </Pressable>
            </View>

            <View>
              <Text style={[styles.modalLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                {language === "ar" ? "نوع التنبيه" : "Alert Type"}
              </Text>
              <View style={{ gap: 8 }}>
                {ALERT_TYPES.map((at) => (
                  <Pressable key={at.v} onPress={() => setType(at.v)} style={[styles.typeOption, { backgroundColor: type === at.v ? c.primary + "18" : c.muted, borderColor: type === at.v ? c.primary : c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
                    <Feather name={at.icon as any} size={14} color={type === at.v ? c.primary : c.mutedForeground} />
                    <Text style={[styles.typeText, { color: type === at.v ? c.primary : c.foreground, fontFamily: isRTL ? (type === at.v ? "Cairo_700Bold" : "Cairo_400Regular") : (type === at.v ? "Inter_700Bold" : "Inter_400Regular") }]}>
                      {language === "ar" ? at.ar : at.en}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {needsThreshold && (
              <View>
                <Text style={[styles.modalLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                  {language === "ar" ? "السعر المستهدف" : "Target Price"}
                </Text>
                <TextInput
                  value={thr} onChangeText={setThr} keyboardType="decimal-pad"
                  placeholder={String(liveNow.toFixed(4))} placeholderTextColor={c.mutedForeground}
                  style={[styles.thrInput, { backgroundColor: c.muted, color: c.foreground, fontFamily: "Inter_600SemiBold", textAlign: isRTL ? "right" : "left" }]}
                />
              </View>
            )}

            <Pressable
              onPress={() => { onAdd({ symbol: sym, type, threshold: needsThreshold ? Number(thr) || liveNow : undefined }); setThr(""); onClose(); }}
              style={[styles.saveBtn, { backgroundColor: c.primary }]}
            >
              <Text style={[styles.saveBtnText, { color: c.primaryForeground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
                {language === "ar" ? "حفظ التنبيه" : "Save Alert"}
              </Text>
            </Pressable>
          </View>
          <SymbolPicker visible={pickerOpen} current={sym} onSelect={setSym} onClose={() => setPickerOpen(false)} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  headerRow: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "space-between" },
  filterRow: { flexDirection: "row", gap: 6 },
  filterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  filterText: { fontSize: 12 },
  addBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, alignItems: "center", gap: 6 },
  addBtnText: { fontSize: 12 },
  sessionCard: { borderRadius: 12, borderWidth: 1, padding: 14 },
  sessionTitle: { fontSize: 13 },
  sessionBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  sessionBadgeText: { fontSize: 11 },
  sessionNote: { fontSize: 11, marginTop: 8 },
  emptyState: { paddingVertical: 60, alignItems: "center", gap: 12 },
  emptyText: { fontSize: 13 },
  alertRow: { paddingHorizontal: 14, paddingVertical: 12, alignItems: "center", gap: 12 },
  alertIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  alertSymbol: { fontSize: 14 },
  alertType: { fontSize: 12 },
  alertThreshold: { fontSize: 13, marginTop: 2 },
  alertTime: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2 },
  alertActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  clearBtn: { alignSelf: "center", paddingVertical: 12, paddingHorizontal: 20 },
  clearText: { fontSize: 13 },
  modal: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 32 },
  handleBar: { alignItems: "center", paddingTop: 12, paddingBottom: 8 },
  handle: { width: 40, height: 4, borderRadius: 2 },
  modalHeader: { paddingHorizontal: 16, paddingBottom: 16, justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18 },
  modalLabel: { fontSize: 12, marginBottom: 6 },
  symBtn: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12, justifyContent: "space-between", alignItems: "center" },
  typeOption: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, alignItems: "center", gap: 10 },
  typeText: { fontSize: 13, flex: 1 },
  thrInput: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14 },
  saveBtn: { borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 4 },
  saveBtnText: { fontSize: 14 },
});

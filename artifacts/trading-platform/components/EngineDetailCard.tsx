import React, { useState } from "react";
import { View, Text, Pressable, Modal, ScrollView, Switch, StyleSheet, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { EngineConfig, EngineSignalDetail } from "@/lib/engineModels";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol, Timeframe } from "@/lib/types";
import { Dropdown } from "@/components/Dropdown";
import { ALL_SYMBOLS } from "@/lib/symbols";

const ALL_TFS: Timeframe[] = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"];

interface Props {
  config: EngineConfig;
  onStart: () => void;
  onStop: () => void;
  onRefresh: () => void;
  onUpdate: (patch: Partial<EngineConfig>) => void;
  busy?: boolean;
}

function StatusDot({ status }: { status: EngineConfig["status"] }) {
  const color = status === "active" ? "#10B981" : status === "warming" ? "#F59E0B" : status === "error" ? "#EF4444" : "#6B7280";
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

function SignalRow({ label, value, color, c }: { label: string; value: string; color: string; c: any }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.muted + "30", borderRadius: 7, padding: 6, alignItems: "center", minWidth: 58 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 1 }}>{label}</Text>
      <Text style={{ color, fontFamily: "Inter_700Bold", fontSize: 10 }}>{value}</Text>
    </View>
  );
}

function TFChip({ tf, selected, onPress, c }: { tf: Timeframe; selected: boolean; onPress: () => void; c: any }) {
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: selected ? c.primary : c.muted + "50", marginRight: 4, marginBottom: 4 }}>
      <Text style={{ color: selected ? c.primaryForeground : c.mutedForeground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{tf}</Text>
    </Pressable>
  );
}

export function EngineDetailCard({ config, onStart, onStop, onRefresh, onUpdate, busy }: Props) {
  const c = useColors();
  const { language, isRTL } = useLanguage();
  const ar = language === "ar";
  const [showDetail, setShowDetail] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const sig = config.lastSignal;
  const isActive = config.status === "active";
  const isWarming = config.status === "warming";

  const dirColor = (sig?.direction === "BUY") ? c.bullish : (sig?.direction === "SELL") ? c.bearish : c.mutedForeground;
  const dirText = !sig ? (ar ? "لا توجد إشارة" : "No Signal")
    : sig.direction === "BUY" ? (ar ? "شراء" : "BUY")
    : sig.direction === "SELL" ? (ar ? "بيع" : "SELL")
    : (ar ? "محايد" : "NEUTRAL");

  const biasIcon = sig?.direction === "BUY" ? "arrow-up-right" : sig?.direction === "SELL" ? "arrow-down-right" : "minus";
  const statusText = config.status === "active" ? (ar ? "نشط" : "Active")
    : config.status === "warming" ? (ar ? "تشغيل..." : "Starting...")
    : config.status === "error" ? (ar ? "خطأ" : "Error")
    : (ar ? "متوقف" : "Stopped");

  const toggleTf = (tf: Timeframe) => {
    const cur = config.selectedTimeframes;
    const next = cur.includes(tf) ? cur.filter((t) => t !== tf) : [...cur, tf];
    if (next.length === 0) return;
    onUpdate({ selectedTimeframes: next });
  };

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: isActive ? dirColor + "40" : c.border, borderWidth: isActive ? 1.5 : 1 }]}>
      {/* Header */}
      <View style={[styles.header, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <View style={[styles.iconBox, { backgroundColor: dirColor + "18" }]}>
          <Feather name={biasIcon} size={15} color={dirColor} />
        </View>
        <View style={{ flex: 1, marginHorizontal: 8 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
            {ar ? config.nameAr : config.name}
          </Text>
          <View style={[styles.statusRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <StatusDot status={config.status} />
            <Text style={{ color: c.mutedForeground, fontSize: 9, marginHorizontal: 4 }}>{statusText}</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 9 }}>· {config.symbol} · {config.selectedTimeframes.join(",")}</Text>
          </View>
        </View>
        <View style={{ alignItems: "center" }}>
          <Text style={{ color: dirColor, fontFamily: "Inter_700Bold", fontSize: 13 }}>{dirText}</Text>
          {sig && <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{sig.confidence}%</Text>}
        </View>
      </View>

      {/* Signal levels */}
      {sig && sig.direction !== "NEUTRAL" && (
        <View style={[styles.levels, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <SignalRow label={ar ? "دخول" : "Entry"} value={formatPrice(config.symbol, sig.entry)} color={c.foreground} c={c} />
          <SignalRow label="SL" value={formatPrice(config.symbol, sig.sl)} color={c.bearish} c={c} />
          <SignalRow label="TP1" value={formatPrice(config.symbol, sig.tp1)} color={c.bullish} c={c} />
          <SignalRow label="TP2" value={formatPrice(config.symbol, sig.tp2)} color={c.bullish} c={c} />
          <SignalRow label="R:R" value={`1:${sig.rr.toFixed(1)}`} color={c.primary} c={c} />
        </View>
      )}

      {/* Actions row */}
      <View style={[styles.actions, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable onPress={() => setShowDetail(true)} style={[styles.actionBtn, { backgroundColor: c.primary + "15", borderColor: c.primary + "30" }]}>
          <Feather name="search" size={12} color={c.primary} />
          <Text style={{ color: c.primary, fontSize: 9, marginLeft: 3 }}>{ar ? "تفاصيل" : "Details"}</Text>
        </Pressable>
        <Pressable onPress={() => setShowSettings(true)} style={[styles.actionBtn, { backgroundColor: c.muted + "40", borderColor: c.border }]}>
          <Feather name="settings" size={12} color={c.mutedForeground} />
          <Text style={{ color: c.mutedForeground, fontSize: 9, marginLeft: 3 }}>{ar ? "إعدادات" : "Settings"}</Text>
        </Pressable>
        {isActive ? (
          <Pressable onPress={onStop} style={[styles.actionBtn, { backgroundColor: c.bearish + "15", borderColor: c.bearish + "30", flex: 1 }]}>
            <Feather name="pause-circle" size={12} color={c.bearish} />
            <Text style={{ color: c.bearish, fontSize: 9, marginLeft: 3 }}>{ar ? "إيقاف" : "Stop"}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={onStart} disabled={isWarming} style={[styles.actionBtn, { backgroundColor: c.bullish + "15", borderColor: c.bullish + "30", flex: 1, opacity: isWarming ? 0.6 : 1 }]}>
            {isWarming ? <ActivityIndicator size="small" color={c.bullish} /> : <Feather name="play-circle" size={12} color={c.bullish} />}
            <Text style={{ color: c.bullish, fontSize: 9, marginLeft: 3 }}>{isWarming ? (ar ? "جارٍ..." : "Starting...") : (ar ? "تشغيل" : "Start")}</Text>
          </Pressable>
        )}
        <Pressable onPress={onRefresh} disabled={busy} style={[styles.iconActionBtn, { borderColor: c.border }]}>
          {busy ? <ActivityIndicator size="small" color={c.primary} /> : <Feather name="refresh-cw" size={12} color={c.primary} />}
        </Pressable>
      </View>

      {/* Signal Detail Modal */}
      <Modal visible={showDetail} transparent animationType="slide" onRequestClose={() => setShowDetail(false)}>
        <View style={[styles.modalOverlay]}>
          <View style={[styles.modalBox, { backgroundColor: c.background }]}>
            <View style={[styles.modalHeader, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: c.border }]}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14, flex: 1 }}>
                {ar ? "تفاصيل الإشارة" : "Signal Details"}
              </Text>
              <Pressable onPress={() => setShowDetail(false)}>
                <Feather name="x" size={18} color={c.mutedForeground} />
              </Pressable>
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
              {/* Engine info */}
              <View style={{ marginBottom: 12, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13, marginBottom: 4 }}>
                  {ar ? config.nameAr : config.name}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 10, lineHeight: 16 }}>
                  {ar ? config.descriptionAr : config.description}
                </Text>
              </View>

              {sig ? (
                <>
                  {/* Direction badge */}
                  <View style={{ padding: 12, borderRadius: 10, backgroundColor: dirColor + "15", borderWidth: 1.5, borderColor: dirColor + "40", alignItems: "center", marginBottom: 12 }}>
                    <Text style={{ color: dirColor, fontFamily: "Inter_700Bold", fontSize: 18 }}>{dirText}</Text>
                    <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{ar ? "ثقة" : "Confidence"}: {sig.confidence}%</Text>
                  </View>

                  {/* Levels */}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                    {[
                      { label: ar ? "دخول" : "Entry", v: formatPrice(config.symbol, sig.entry), color: c.foreground },
                      { label: "Stop Loss", v: formatPrice(config.symbol, sig.sl), color: c.bearish },
                      { label: "TP 1", v: formatPrice(config.symbol, sig.tp1), color: c.bullish },
                      { label: "TP 2", v: formatPrice(config.symbol, sig.tp2), color: c.bullish },
                      { label: "TP 3", v: formatPrice(config.symbol, sig.tp3), color: c.bullish },
                      { label: "R:R", v: `1:${sig.rr.toFixed(1)}`, color: c.primary },
                    ].map((item) => (
                      <View key={item.label} style={{ minWidth: "30%", flex: 1, padding: 8, borderRadius: 8, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
                        <Text style={{ color: c.mutedForeground, fontSize: 9, marginBottom: 2 }}>{item.label}</Text>
                        <Text style={{ color: item.color, fontFamily: "Inter_700Bold", fontSize: 11 }}>{item.v}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Reasons */}
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11, marginBottom: 8 }}>
                    {ar ? "أسباب الإشارة" : "Signal Reasons"}
                  </Text>
                  {sig.reasons.map((r, i) => (
                    <View key={i} style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "flex-start", marginBottom: 6, gap: 8 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dirColor, marginTop: 4 }} />
                      <Text style={{ color: c.foreground, fontSize: 10, flex: 1, lineHeight: 16, textAlign: isRTL ? "right" : "left" }}>{r}</Text>
                    </View>
                  ))}

                  {sig.drawingData && sig.drawingData.length > 0 && (
                    <>
                      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11, marginTop: 12, marginBottom: 8 }}>
                        {ar ? "بيانات الرسم على الشارت" : "Chart Drawing Data"}
                      </Text>
                      {sig.drawingData.map((d, i) => (
                        <View key={i} style={{ padding: 8, borderRadius: 8, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, marginBottom: 4 }}>
                          <Text style={{ color: c.foreground, fontSize: 10 }}>
                            {d.type === "rectangle" ? `Rectangle: ${d.startPrice?.toFixed(2)} – ${d.endPrice?.toFixed(2)}`
                              : `Line @ ${d.price?.toFixed(2)} — ${d.label ?? ""}`}
                          </Text>
                        </View>
                      ))}
                    </>
                  )}
                </>
              ) : (
                <View style={{ padding: 20, alignItems: "center" }}>
                  <Feather name="clock" size={32} color={c.mutedForeground} />
                  <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 8, textAlign: "center" }}>
                    {ar ? "لا توجد إشارة بعد. قم بتشغيل المحرك أولاً" : "No signal yet. Start the engine first."}
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal visible={showSettings} transparent animationType="slide" onRequestClose={() => setShowSettings(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: c.background }]}>
            <View style={[styles.modalHeader, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: c.border }]}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14, flex: 1 }}>
                {ar ? "إعدادات المحرك" : "Engine Settings"}
              </Text>
              <Pressable onPress={() => setShowSettings(false)}>
                <Feather name="x" size={18} color={c.mutedForeground} />
              </Pressable>
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
              {/* Symbol selector */}
              <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 11, marginBottom: 6 }}>
                {ar ? "الأصل" : "Symbol"}
              </Text>
              <Dropdown<MarketSymbol>
                value={config.symbol}
                onChange={(s) => onUpdate({ symbol: s })}
                width={120}
                options={ALL_SYMBOLS.map((s) => ({ value: s, label: s }))}
              />

              {/* Timeframe multi-select */}
              <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 11, marginTop: 14, marginBottom: 6 }}>
                {ar ? "الإطارات الزمنية" : "Timeframes"}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {config.supportedTimeframes.map((tf) => (
                  <TFChip key={tf} tf={tf} selected={config.selectedTimeframes.includes(tf)} onPress={() => toggleTf(tf)} c={c} />
                ))}
              </View>

              {/* Draw on chart toggle */}
              {config.canDraw && (
                <>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 11, marginTop: 14, marginBottom: 6 }}>
                    {ar ? "رسم تفاصيل المحرك على الشارت" : "Draw Engine Details on Chart"}
                  </Text>
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 10 }}>
                    <Switch
                      value={config.drawEnabled}
                      onValueChange={(v) => onUpdate({ drawEnabled: v })}
                      trackColor={{ false: c.muted, true: c.primary + "80" }}
                      thumbColor={config.drawEnabled ? c.primary : c.mutedForeground}
                    />
                    <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
                      {config.drawEnabled ? (ar ? "مفعّل" : "Enabled") : (ar ? "معطّل" : "Disabled")}
                    </Text>
                  </View>
                </>
              )}

              <Pressable
                onPress={() => setShowSettings(false)}
                style={{ marginTop: 20, padding: 12, borderRadius: 10, backgroundColor: c.primary, alignItems: "center" }}
              >
                <Text style={{ color: c.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                  {ar ? "حفظ الإعدادات" : "Save Settings"}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: 12, marginBottom: 10 },
  header: { alignItems: "center", marginBottom: 10 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  statusRow: { alignItems: "center", marginTop: 2 },
  levels: { gap: 4, marginBottom: 10 },
  actions: { gap: 6 },
  actionBtn: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  iconActionBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalBox: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%", minHeight: "50%" },
  modalHeader: { padding: 16, borderBottomWidth: 1, alignItems: "center" },
});

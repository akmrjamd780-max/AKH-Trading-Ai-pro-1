import { useState } from "react";
import { View, Text, ScrollView, Pressable, Switch, TextInput, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { TopBar } from "@/components/TopBar";
import { useColors, useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { useJournal } from "@/contexts/JournalContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ThemeMode } from "@/lib/types";

const FONT_SCALES = [0.9, 1.0, 1.1, 1.2, 1.3];
const CANDLE_COLORS_UP = ["#10B981", "#22c55e", "#16a34a", "#00b4d8", "#f59e0b"];
const CANDLE_COLORS_DOWN = ["#EF4444", "#dc2626", "#f97316", "#8b5cf6", "#e11d48"];

export default function SettingsScreen() {
  const c = useColors();
  const { theme, setTheme, resolved } = useTheme();
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const { accountSize, riskPercent, fontScale, candleUpColor, candleDownColor, showGrid, setAccountSize, setRiskPercent, setFontScale, setCandleUpColor, setCandleDownColor, setShowGrid } = useSettings();
  const { clearAll } = useAlerts();
  const { paperTrades } = useJournal();
  const { addSymbol } = useWatchlist();

  const themes: { v: ThemeMode; label: string }[] = [
    { v: "system", label: language === "ar" ? "النظام" : "System" },
    { v: "light", label: language === "ar" ? "فاتح" : "Light" },
    { v: "dark", label: language === "ar" ? "داكن" : "Dark" },
    { v: "medium", label: language === "ar" ? "متوسط" : "Medium" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "الإعدادات" : "Settings"} />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>

        {/* Language */}
        <Section title={language === "ar" ? "اللغة" : "Language"}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              <View style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                {(["en", "ar"] as const).map((lang) => {
                  const active = language === lang;
                  return (
                    <Pressable key={lang} onPress={() => setLanguage(lang)} style={[styles.segBtn, { flex: 1, backgroundColor: active ? c.primary : c.muted }]}>
                      <Text style={[styles.segText, { color: active ? c.primaryForeground : c.foreground, fontFamily: active ? "Inter_700Bold" : "Inter_400Regular" }]}>
                        {lang === "en" ? "English" : "العربية"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          </View>
        </Section>

        {/* Theme */}
        <Section title={language === "ar" ? "المظهر" : "Appearance"}>
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Card padding={14}>
              <Text style={[styles.fieldLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                {language === "ar" ? "السمة" : "Theme"}
              </Text>
              <View style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row", marginTop: 8 }]}>
                {themes.map((th) => {
                  const active = theme === th.v;
                  return (
                    <Pressable key={th.v} onPress={() => setTheme(th.v)} style={[styles.segBtn, { flex: 1, backgroundColor: active ? c.primary : c.muted }]}>
                      <Text style={[styles.segTextSm, { color: active ? c.primaryForeground : c.foreground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                        {th.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            {/* Font Scale */}
            <Card padding={14}>
              <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }]}>
                <Text style={[styles.fieldLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                  {language === "ar" ? "حجم الخط" : "Font Size"}
                </Text>
                <View style={[styles.scaleBadge, { backgroundColor: c.primary + "18" }]}>
                  <Text style={[styles.scaleValue, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{fontScale.toFixed(1)}x</Text>
                </View>
              </View>
              <View style={[styles.scaleRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                {FONT_SCALES.map((s) => (
                  <Pressable key={s} onPress={() => setFontScale(s)} style={[styles.scaleBtn, { backgroundColor: fontScale === s ? c.primary : c.muted, borderColor: fontScale === s ? c.primary : c.border }]}>
                    <Text style={[{ fontSize: 10 * s, color: fontScale === s ? c.primaryForeground : c.foreground, fontFamily: "Inter_600SemiBold" }]}>{s}x</Text>
                  </Pressable>
                ))}
              </View>
            </Card>

            {/* Candle Colors */}
            <Card padding={14}>
              <Text style={[styles.fieldLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium", marginBottom: 12 }]}>
                {language === "ar" ? "ألوان الشموع" : "Candle Colors"}
              </Text>
              <View style={{ gap: 10 }}>
                <View>
                  <Text style={[styles.colorLabel, { color: c.bullish, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                    {language === "ar" ? "لون الارتفاع" : "Bullish Color"}
                  </Text>
                  <View style={[styles.colorRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                    {CANDLE_COLORS_UP.map((col) => (
                      <Pressable key={col} onPress={() => setCandleUpColor(col)} style={[styles.colorDot, { backgroundColor: col, borderWidth: candleUpColor === col ? 2.5 : 1, borderColor: candleUpColor === col ? c.foreground : "transparent" }]} />
                    ))}
                  </View>
                </View>
                <View>
                  <Text style={[styles.colorLabel, { color: c.bearish, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                    {language === "ar" ? "لون الانخفاض" : "Bearish Color"}
                  </Text>
                  <View style={[styles.colorRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                    {CANDLE_COLORS_DOWN.map((col) => (
                      <Pressable key={col} onPress={() => setCandleDownColor(col)} style={[styles.colorDot, { backgroundColor: col, borderWidth: candleDownColor === col ? 2.5 : 1, borderColor: candleDownColor === col ? c.foreground : "transparent" }]} />
                    ))}
                  </View>
                </View>
                {/* Grid toggle */}
                <View style={[styles.switchRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                  <Text style={[styles.switchLabel, { color: c.foreground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                    {language === "ar" ? "إظهار خطوط الشبكة" : "Show Chart Grid"}
                  </Text>
                  <Switch value={showGrid} onValueChange={setShowGrid} trackColor={{ true: c.primary, false: c.border }} thumbColor={c.card} />
                </View>
              </View>
            </Card>
          </View>
        </Section>

        {/* Trading */}
        <Section title={language === "ar" ? "إعدادات التداول" : "Trading Settings"}>
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Card padding={14}>
              <Text style={[styles.fieldLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium", marginBottom: 10 }]}>
                {language === "ar" ? "النمط الافتراضي" : "Default Mode"}
              </Text>
              <ModeSwitcher value={mode} onChange={setMode} />
            </Card>
            <Card padding={14}>
              <SettingRow label={language === "ar" ? "حجم الحساب ($)" : "Account Size ($)"} c={c} isRTL={isRTL}>
                <TextInput
                  value={String(accountSize)}
                  onChangeText={(v) => setAccountSize(Number(v) || 0)}
                  keyboardType="decimal-pad"
                  style={[styles.input, { color: c.foreground, fontFamily: "Inter_700Bold", textAlign: isRTL ? "left" : "right" }]}
                />
              </SettingRow>
              <SettingRow label={language === "ar" ? "المخاطرة لكل صفقة %" : "Risk per Trade %"} c={c} isRTL={isRTL}>
                <TextInput
                  value={String(riskPercent)}
                  onChangeText={(v) => setRiskPercent(Number(v) || 0)}
                  keyboardType="decimal-pad"
                  style={[styles.input, { color: c.foreground, fontFamily: "Inter_700Bold", textAlign: isRTL ? "left" : "right" }]}
                />
              </SettingRow>
            </Card>
          </View>
        </Section>

        {/* Data Management */}
        <Section title={language === "ar" ? "البيانات" : "Data"}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={0}>
              <ActionBtn
                icon="refresh-cw"
                label={language === "ar" ? "إعادة قائمة المتابعة" : "Reset Watchlist"}
                onPress={async () => {
                  await AsyncStorage.removeItem("sahm_watchlist");
                  ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"].forEach((s) => addSymbol(s as any));
                }}
                c={c} isRTL={isRTL}
              />
              <ActionBtn
                icon="trash-2"
                label={language === "ar" ? `مسح سجل الصفقات (${paperTrades.length})` : `Clear Trade Journal (${paperTrades.length})`}
                onPress={async () => { await AsyncStorage.removeItem("sahm_journal_trades"); await AsyncStorage.removeItem("sahm_journal_signals"); }}
                c={c} isRTL={isRTL} danger
              />
              <ActionBtn
                icon="bell-off"
                label={language === "ar" ? "مسح جميع التنبيهات" : "Clear All Alerts"}
                onPress={clearAll}
                c={c} isRTL={isRTL} danger last
              />
            </Card>
          </View>
        </Section>

        {/* About */}
        <Section title={language === "ar" ? "عن التطبيق" : "About"}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              <SettingRow label={language === "ar" ? "الإصدار" : "Version"} c={c} isRTL={isRTL}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>2.0.0</Text>
              </SettingRow>
              <Text style={[styles.disclaimer, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular", textAlign: isRTL ? "right" : "left" }]}>
                {language === "ar"
                  ? "سهم هو أداة تحليل وتعليم مالي. الإشارات للأغراض التعليمية فقط ولا تمثل نصيحة مالية. التداول ينطوي على مخاطر."
                  : "Sahm is a market analysis and education tool. Signals are for informational purposes only and do not constitute financial advice. Trading involves risk."}
              </Text>
            </Card>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingRow({ label, c, isRTL, children }: { label: string; c: any; isRTL: boolean; children: React.ReactNode }) {
  return (
    <View style={[styles.settingRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <Text style={[styles.settingLabel, { color: c.foreground }]}>{label}</Text>
      {children}
    </View>
  );
}

function ActionBtn({ icon, label, onPress, c, isRTL, danger, last }: { icon: any; label: string; onPress: () => void; c: any; isRTL: boolean; danger?: boolean; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionBtn, { borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.border, backgroundColor: pressed ? c.muted : "transparent", flexDirection: isRTL ? "row-reverse" : "row" }]}
    >
      <View style={[styles.actionIconRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Feather name={icon} size={14} color={danger ? c.bearish : c.foreground} />
        <Text style={[styles.actionLabel, { color: danger ? c.bearish : c.foreground }]}>{label}</Text>
      </View>
      <Feather name={isRTL ? "chevron-left" : "chevron-right"} size={14} color={c.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  segBtn: { paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  segText: { fontSize: 13 },
  segTextSm: { fontSize: 11 },
  fieldLabel: { fontSize: 12 },
  scaleBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  scaleValue: { fontSize: 14 },
  scaleRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  scaleBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, minWidth: 48, alignItems: "center" },
  colorLabel: { fontSize: 12, marginBottom: 8 },
  colorRow: { flexDirection: "row", gap: 10 },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8 },
  switchLabel: { fontSize: 13, flex: 1 },
  input: { fontSize: 14, minWidth: 100, paddingVertical: 4 },
  settingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 },
  settingLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 14, alignItems: "center", justifyContent: "space-between" },
  actionIconRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  actionLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  disclaimer: { fontSize: 11, marginTop: 12, lineHeight: 17 },
});

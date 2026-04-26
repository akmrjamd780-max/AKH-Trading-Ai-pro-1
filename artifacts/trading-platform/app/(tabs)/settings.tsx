import { View, Text, ScrollView, Pressable, Switch, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { useColors, useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { useJournal } from "@/contexts/JournalContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ThemeMode } from "@/lib/types";

export default function SettingsScreen() {
  const c = useColors();
  const { theme, setTheme } = useTheme();
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const { accountSize, riskPercent, setAccountSize, setRiskPercent } = useSettings();
  const { clearAll } = useAlerts();
  const { paperTrades } = useJournal();
  const { addSymbol } = useWatchlist();

  const themes: { v: ThemeMode; key: any }[] = [
    { v: "system", key: "settings_theme_system" },
    { v: "light", key: "settings_theme_light" },
    { v: "dark", key: "settings_theme_dark" },
    { v: "medium", key: "settings_theme_medium" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>{t("tab_settings")}</Text>
        </View>

        {/* Appearance */}
        <Section title={t("settings_appearance")}>
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Card padding={14}>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 8 }}>{t("settings_language")}</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["en", "ar"] as const).map((lang) => {
                  const active = language === lang;
                  return (
                    <Pressable
                      key={lang}
                      onPress={() => setLanguage(lang)}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: active ? c.primary : c.muted,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: active ? c.primaryForeground : c.foreground,
                          fontFamily: "Inter_700Bold",
                          fontSize: 13,
                        }}
                      >
                        {lang === "en" ? "English" : "العربية"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
            <Card padding={14}>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 8 }}>{t("settings_theme")}</Text>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {themes.map((th) => {
                  const active = theme === th.v;
                  return (
                    <Pressable
                      key={th.v}
                      onPress={() => setTheme(th.v)}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 8,
                        backgroundColor: active ? c.primary : c.muted,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: active ? c.primaryForeground : c.foreground,
                          fontSize: 11,
                          fontFamily: "Inter_600SemiBold",
                        }}
                      >
                        {t(th.key)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          </View>
        </Section>

        {/* Trading */}
        <Section title={t("settings_trading")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 10 }}>{t("settings_default_mode")}</Text>
              <ModeSwitcher value={mode} onChange={setMode} />
            </Card>
          </View>
        </Section>

        {/* Account */}
        <Section title={t("settings_account")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              <Row label={t("settings_account_size")} c={c} isRTL={isRTL}>
                <TextInput
                  value={String(accountSize)}
                  onChangeText={(v) => setAccountSize(Number(v) || 0)}
                  keyboardType="decimal-pad"
                  style={{
                    color: c.foreground,
                    fontFamily: "Inter_700Bold",
                    fontSize: 14,
                    minWidth: 100,
                    textAlign: isRTL ? "left" : "right",
                  }}
                />
              </Row>
              <Row label={t("settings_risk_percent")} c={c} isRTL={isRTL}>
                <TextInput
                  value={String(riskPercent)}
                  onChangeText={(v) => setRiskPercent(Number(v) || 0)}
                  keyboardType="decimal-pad"
                  style={{
                    color: c.foreground,
                    fontFamily: "Inter_700Bold",
                    fontSize: 14,
                    minWidth: 60,
                    textAlign: isRTL ? "left" : "right",
                  }}
                />
              </Row>
            </Card>
          </View>
        </Section>

        {/* Data */}
        <Section title={t("settings_data")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={0}>
              <ActionRow
                icon="arrow.counterclockwise"
                label={t("settings_reset_watchlist")}
                onPress={async () => {
                  await AsyncStorage.removeItem("sahm_watchlist");
                  ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"].forEach((s) => addSymbol(s as any));
                }}
                c={c}
                isRTL={isRTL}
              />
              <ActionRow
                icon="trash"
                label={`${t("settings_clear_journal")} (${paperTrades.length})`}
                onPress={async () => {
                  await AsyncStorage.removeItem("sahm_journal_trades");
                  await AsyncStorage.removeItem("sahm_journal_signals");
                }}
                c={c}
                isRTL={isRTL}
                danger
              />
              <ActionRow icon="bell.slash" label={t("settings_clear_alerts")} onPress={clearAll} c={c} isRTL={isRTL} danger last />
            </Card>
          </View>
        </Section>

        {/* About */}
        <Section title={t("settings_about")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              <Row label={t("settings_version")} c={c} isRTL={isRTL}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>1.0.0</Text>
              </Row>
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 12, lineHeight: 16 }}>
                {t("settings_disclaimer")}
              </Text>
            </Card>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, c, isRTL, children }: { label: string; c: any; isRTL: boolean; children: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 8,
      }}
    >
      <Text style={{ color: c.foreground, fontSize: 13, fontFamily: "Inter_500Medium" }}>{label}</Text>
      {children}
    </View>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  c,
  isRTL,
  danger,
  last,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  c: any;
  isRTL: boolean;
  danger?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 14,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.border,
      }}
    >
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 10 }}>
        <SymbolView name={icon as any} size={14} tintColor={danger ? c.bearish : c.foreground} fallback={<Text>·</Text>} />
        <Text style={{ color: danger ? c.bearish : c.foreground, fontSize: 13, fontFamily: "Inter_500Medium" }}>{label}</Text>
      </View>
      <SymbolView
        name={isRTL ? "chevron.left" : "chevron.right"}
        size={12}
        tintColor={c.mutedForeground}
        fallback={<Text style={{ color: c.mutedForeground }}>›</Text>}
      />
    </Pressable>
  );
}

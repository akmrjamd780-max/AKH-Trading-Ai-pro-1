import { useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { CalculatorPanel } from "@/components/CalculatorPanel";
import { EconomicCalendar } from "@/components/EconomicCalendar";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSettings } from "@/contexts/SettingsContext";
import { TopBar } from "@/components/TopBar";
import { symbolMeta, ALL_SYMBOLS } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";

function RiskCalculator() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { accountSize, riskPercent, setAccountSize, setRiskPercent } = useSettings();
  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [slPips, setSlPips] = useState(20);

  const riskAmount = (accountSize * riskPercent) / 100;
  const meta = symbolMeta(symbol);
  const pipValue = meta.contractSize * 0.0001;
  const lotSize = slPips > 0 ? riskAmount / (slPips * pipValue) : 0;
  const clampedLot = Math.max(0.01, Math.round(lotSize * 100) / 100);

  return (
    <View style={[styles.calcCard, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.sectionTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
        {language === "ar" ? "حاسبة المخاطر التفاعلية" : "Interactive Risk Calculator"}
      </Text>

      {/* Account Size */}
      <View style={[styles.calcRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Text style={[styles.calcLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
          {language === "ar" ? "رأس المال ($)" : "Account Size ($)"}
        </Text>
        <TextInput
          value={String(accountSize)}
          onChangeText={(v) => { const n = parseFloat(v); if (!isNaN(n) && n > 0) setAccountSize(n); }}
          keyboardType="numeric"
          style={[styles.calcInput, { color: c.foreground, borderColor: c.border, backgroundColor: c.muted, fontFamily: "Inter_600SemiBold", textAlign: isRTL ? "right" : "left" }]}
        />
      </View>

      {/* Risk % Slider */}
      <View style={{ gap: 8 }}>
        <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }]}>
          <Text style={[styles.calcLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
            {language === "ar" ? "نسبة المخاطرة" : "Risk %"}
          </Text>
          <View style={[styles.riskValueBadge, { backgroundColor: c.primary + "18" }]}>
            <Text style={[styles.riskValueText, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{riskPercent.toFixed(1)}%</Text>
          </View>
        </View>
        {/* Custom slider using pressable buttons */}
        <View style={[styles.sliderContainer, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          {[0.5, 1, 1.5, 2, 2.5, 3, 4, 5].map((v) => (
            <Pressable
              key={v}
              onPress={() => setRiskPercent(v)}
              style={[styles.sliderStep, {
                backgroundColor: riskPercent === v ? c.primary : riskPercent > v ? c.primary + "40" : c.muted,
                borderColor: riskPercent === v ? c.primary : c.border,
              }]}
            >
              <Text style={[styles.sliderStepText, {
                color: riskPercent === v ? c.primaryForeground : c.mutedForeground,
                fontFamily: "Inter_600SemiBold",
              }]}>{v}%</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* SL Pips */}
      <View style={[styles.calcRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Text style={[styles.calcLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
          {language === "ar" ? "وقف الخسارة (نقطة)" : "Stop Loss (pips)"}
        </Text>
        <TextInput
          value={String(slPips)}
          onChangeText={(v) => { const n = parseFloat(v); if (!isNaN(n) && n > 0) setSlPips(n); }}
          keyboardType="numeric"
          style={[styles.calcInput, { color: c.foreground, borderColor: c.border, backgroundColor: c.muted, fontFamily: "Inter_600SemiBold", textAlign: isRTL ? "right" : "left" }]}
        />
      </View>

      {/* Results */}
      <View style={[styles.resultsGrid, { flexDirection: isRTL ? "row-reverse" : "row", borderTopColor: c.border }]}>
        <ResultCell label={language === "ar" ? "المبلغ المخاطر" : "Risk Amount"} value={`$${riskAmount.toFixed(2)}`} color={c.bearish} isRTL={isRTL} />
        <ResultCell label={language === "ar" ? "حجم اللوت" : "Lot Size"} value={`${clampedLot}`} color={c.primary} isRTL={isRTL} />
        <ResultCell label={language === "ar" ? "العائد (1:2)" : "Reward (1:2)"} value={`$${(riskAmount * 2).toFixed(2)}`} color={c.bullish} isRTL={isRTL} />
      </View>
    </View>
  );
}

function ResultCell({ label, value, color, isRTL }: { label: string; value: string; color: string; isRTL: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.resultCell, { alignItems: isRTL ? "flex-end" : "flex-start" }]}>
      <Text style={[styles.resultLabel, { color: c.mutedForeground }]}>{label}</Text>
      <Text style={[styles.resultValue, { color, fontFamily: "Inter_700Bold" }]}>{value}</Text>
    </View>
  );
}

const TABS = [
  { id: "calc", ar: "الحاسبات", en: "Calculators" },
  { id: "calendar", ar: "التقويم", en: "Calendar" },
];

export default function ToolsScreen() {
  const c = useColors();
  const { language, isRTL } = useLanguage();
  const [activeTab, setActiveTab] = useState<"calc" | "calendar">("calc");

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "الأدوات" : "Tools"} />

      {/* Tabs */}
      <View style={[styles.tabRow, { borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id as any)}
              style={[styles.tabBtn, { borderBottomColor: active ? c.primary : "transparent", borderBottomWidth: 2 }]}
            >
              <Text style={[styles.tabText, {
                color: active ? c.primary : c.mutedForeground,
                fontFamily: isRTL ? (active ? "Cairo_700Bold" : "Cairo_500Medium") : (active ? "Inter_700Bold" : "Inter_500Medium"),
              }]}>
                {language === "ar" ? tab.ar : tab.en}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 120 }}>
        {activeTab === "calc" ? (
          <>
            <RiskCalculator />
            <CalculatorPanel />
          </>
        ) : (
          <EconomicCalendar />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tabRow: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
  },
  tabBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tabText: {
    fontSize: 14,
  },
  calcCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 16,
  },
  sectionTitle: {
    fontSize: 16,
  },
  calcRow: {
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  calcLabel: {
    fontSize: 13,
    flex: 1,
  },
  calcInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    width: 100,
  },
  riskValueBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  riskValueText: {
    fontSize: 16,
  },
  sliderContainer: {
    flexWrap: "wrap",
    gap: 6,
  },
  sliderStep: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 44,
    alignItems: "center",
  },
  sliderStepText: {
    fontSize: 11,
  },
  resultsGrid: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    justifyContent: "space-around",
  },
  resultCell: {
    flex: 1,
    gap: 4,
    alignItems: "center",
  },
  resultLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  resultValue: {
    fontSize: 17,
    textAlign: "center",
  },
});

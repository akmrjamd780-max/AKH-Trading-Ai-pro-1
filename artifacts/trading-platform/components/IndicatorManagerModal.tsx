import React, { useState } from "react";
import { View, Text, Modal, ScrollView, Pressable, Switch, StyleSheet, TextInput } from "react-native";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

export interface ManagedIndicator {
  id: string;
  name: string;
  nameAr: string;
  category: "classic" | "smc" | "harmonic" | "volume" | "pattern" | "flow";
  description: string;
  descriptionAr: string;
  enabled: boolean;
  drawn: boolean;
  favorited: boolean;
  disabled: boolean;
  settings: {
    period?: number;
    color?: string;
    style?: "line" | "histogram" | "area" | "dots";
    [key: string]: number | string | boolean | undefined;
  };
}

const FAVORITES_KEY = "@indicator_favorites_v1";
const DISABLED_KEY = "@indicator_disabled_v1";

export const ALL_INDICATORS: ManagedIndicator[] = [
  { id: "rsi", name: "RSI", nameAr: "مؤشر القوة النسبية", category: "classic", description: "Relative Strength Index — momentum oscillator", descriptionAr: "مؤشر القوة النسبية — مذبذب الزخم", enabled: true, drawn: false, favorited: false, disabled: false, settings: { period: 14, color: "#8B5CF6", style: "line" } },
  { id: "macd", name: "MACD", nameAr: "MACD", category: "classic", description: "Moving Average Convergence Divergence", descriptionAr: "تقارب وتباعد المتوسطات المتحركة", enabled: true, drawn: false, favorited: false, disabled: false, settings: { fast: 12, slow: 26, signal: 9, color: "#3B82F6", style: "histogram" } },
  { id: "bollinger", name: "Bollinger Bands", nameAr: "بولينجر باندز", category: "classic", description: "Volatility bands around moving average", descriptionAr: "نطاقات التقلب حول المتوسط المتحرك", enabled: true, drawn: false, favorited: false, disabled: false, settings: { period: 20, stdDev: 2, color: "#F59E0B", style: "line" } },
  { id: "ema", name: "EMA", nameAr: "المتوسط المتحرك الأسي", category: "classic", description: "Exponential Moving Average", descriptionAr: "المتوسط المتحرك الأسي", enabled: true, drawn: false, favorited: false, disabled: false, settings: { period: 21, color: "#10B981", style: "line" } },
  { id: "sma", name: "SMA", nameAr: "المتوسط المتحرك البسيط", category: "classic", description: "Simple Moving Average", descriptionAr: "المتوسط المتحرك البسيط", enabled: false, drawn: false, favorited: false, disabled: false, settings: { period: 50, color: "#6B7280", style: "line" } },
  { id: "atr", name: "ATR", nameAr: "متوسط المدى الحقيقي", category: "classic", description: "Average True Range — volatility measure", descriptionAr: "متوسط المدى الحقيقي — قياس التقلب", enabled: false, drawn: false, favorited: false, disabled: false, settings: { period: 14, color: "#F97316", style: "line" } },
  { id: "stochastic", name: "Stochastic", nameAr: "ستوكاستيك", category: "classic", description: "Stochastic Oscillator", descriptionAr: "مذبذب ستوكاستيك", enabled: false, drawn: false, favorited: false, disabled: false, settings: { k: 14, d: 3, smooth: 3, color: "#EC4899", style: "line" } },
  { id: "vwap", name: "VWAP", nameAr: "VWAP", category: "classic", description: "Volume Weighted Average Price", descriptionAr: "متوسط السعر المرجح بالحجم", enabled: false, drawn: false, favorited: false, disabled: false, settings: { color: "#06B6D4", style: "line" } },
  { id: "order_blocks", name: "Order Blocks", nameAr: "كتل الأوامر", category: "smc", description: "SMC Order Blocks — Demand & Supply zones", descriptionAr: "كتل الأوامر SMC — مناطق العرض والطلب", enabled: true, drawn: true, favorited: true, disabled: false, settings: { lookback: 20, color: "#10B981", strength: 3 } },
  { id: "fvg", name: "Fair Value Gaps", nameAr: "فجوات القيمة العادلة", category: "smc", description: "FVG — Imbalance zones in price action", descriptionAr: "FVG — مناطق عدم التوازن في حركة السعر", enabled: true, drawn: true, favorited: false, disabled: false, settings: { minSize: 0.0002, color: "#8B5CF6", style: "area" } },
  { id: "bos_choch", name: "BOS / CHoCH", nameAr: "كسر الهيكل / تغيير الشخصية", category: "smc", description: "Break of Structure and Change of Character", descriptionAr: "كسر هيكل السوق وتغيير الشخصية", enabled: true, drawn: true, favorited: false, disabled: false, settings: { lookback: 15, bosColor: "#3B82F6", chochColor: "#F59E0B" } },
  { id: "liquidity", name: "Liquidity Levels", nameAr: "مستويات السيولة", category: "smc", description: "Buy-side and Sell-side liquidity pools", descriptionAr: "مجمعات السيولة الشرائية والبيعية", enabled: false, drawn: false, favorited: false, disabled: false, settings: { strength: 2, color: "#EF4444" } },
  { id: "breaker", name: "Breaker Blocks", nameAr: "كتل الكسر", category: "smc", description: "SMC Breaker blocks — failed order blocks", descriptionAr: "كتل الكسر SMC — كتل أوامر فاشلة", enabled: false, drawn: false, favorited: false, disabled: false, settings: { color: "#F97316" } },
  { id: "ict_pd", name: "ICT Premium/Discount", nameAr: "ICT نطاق ممتاز/خصم", category: "smc", description: "ICT Premium and Discount arrays", descriptionAr: "نطاق الممتاز والخصم لـ ICT", enabled: false, drawn: false, favorited: false, disabled: false, settings: { color: "#8B5CF6" } },
  { id: "harmonic_patterns", name: "Harmonic Patterns", nameAr: "الأنماط الهارمونية", category: "harmonic", description: "Gartley, Bat, Butterfly, Crab patterns", descriptionAr: "أنماط جارتلي، باط، فراشة، كراب", enabled: false, drawn: false, favorited: false, disabled: false, settings: { tolerance: 0.05, color: "#EC4899" } },
  { id: "fibonacci", name: "Fibonacci Retracement", nameAr: "تصحيح فيبوناتشي", category: "harmonic", description: "Automatic Fibonacci retracement levels", descriptionAr: "مستويات تصحيح فيبوناتشي التلقائية", enabled: false, drawn: false, favorited: false, disabled: false, settings: { levels: "0.236,0.382,0.5,0.618,0.786", color: "#F59E0B" } },
  { id: "volume_profile", name: "Volume Profile", nameAr: "ملف الحجم", category: "volume", description: "Vertical volume distribution — POC, HVN, LVN", descriptionAr: "توزيع الحجم الرأسي — POC، HVN، LVN", enabled: false, drawn: false, favorited: false, disabled: false, settings: { rows: 24, color: "#3B82F6" } },
  { id: "market_profile", name: "Market Profile / TPO", nameAr: "ملف السوق / TPO", category: "volume", description: "Time Price Opportunity — market profile chart", descriptionAr: "فرصة السعر الزمنية — مخطط ملف السوق", enabled: false, drawn: false, favorited: false, disabled: false, settings: { color: "#06B6D4" } },
  { id: "footprint", name: "Footprint / Order Flow", nameAr: "البصمة السعرية / تدفق الأوامر", category: "flow", description: "Order flow delta analysis per candle", descriptionAr: "تحليل دلتا تدفق الأوامر لكل شمعة", enabled: false, drawn: false, favorited: false, disabled: false, settings: { showDelta: true, color: "#F59E0B" } },
  { id: "orb", name: "ORB Indicator", nameAr: "مؤشر نطاق الافتتاح", category: "flow", description: "Opening Range Breakout levels", descriptionAr: "مستويات كسر نطاق الافتتاح", enabled: false, drawn: false, favorited: false, disabled: false, settings: { orbCandles: 3, color: "#10B981" } },
  { id: "candle_patterns", name: "Candle Patterns", nameAr: "أنماط الشموع", category: "pattern", description: "Engulfing, Doji, Hammer, Pin Bar patterns", descriptionAr: "أنماط الابتلاع، دوجي، المطرقة، دبوس", enabled: false, drawn: false, favorited: false, disabled: false, settings: { showLabels: true, color: "#F59E0B" } },
  { id: "support_resistance", name: "Auto S/R Levels", nameAr: "مستويات دعم/مقاومة تلقائية", category: "pattern", description: "Automatic support and resistance detection", descriptionAr: "كشف الدعم والمقاومة التلقائي", enabled: false, drawn: false, favorited: false, disabled: false, settings: { strength: 3, color: "#6B7280" } },
  { id: "quant_edge", name: "Quant Edge Indicators", nameAr: "مؤشرات كوانت ايدج", category: "classic", description: "Quantitative edge momentum indicators", descriptionAr: "مؤشرات الزخم الكمي", enabled: false, drawn: false, favorited: false, disabled: false, settings: { period: 14, color: "#8B5CF6" } },
];

const CATEGORY_LABELS: Record<ManagedIndicator["category"], { en: string; ar: string; color: string }> = {
  classic: { en: "Classic", ar: "كلاسيكي", color: "#3B82F6" },
  smc: { en: "SMC / ICT", ar: "SMC / ICT", color: "#8B5CF6" },
  harmonic: { en: "Harmonic", ar: "هارموني", color: "#EC4899" },
  volume: { en: "Volume", ar: "الحجم", color: "#10B981" },
  pattern: { en: "Patterns", ar: "الأنماط", color: "#F59E0B" },
  flow: { en: "Order Flow", ar: "تدفق الأوامر", color: "#F97316" },
};

interface Props {
  visible: boolean;
  onClose: () => void;
  indicators: ManagedIndicator[];
  onUpdate: (indicators: ManagedIndicator[]) => void;
}

function IndicatorRow({ ind, onToggle, onDraw, onFavorite, onDisable, onSettings, ar, isRTL, c }: {
  ind: ManagedIndicator;
  onToggle: () => void;
  onDraw: () => void;
  onFavorite: () => void;
  onDisable: () => void;
  onSettings: () => void;
  ar: boolean;
  isRTL: boolean;
  c: any;
}) {
  const cat = CATEGORY_LABELS[ind.category];
  return (
    <View style={{ padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, marginBottom: 6 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", marginBottom: 8 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: cat.color, marginRight: 6 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 11 }}>{ar ? ind.nameAr : ind.name}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 8, marginTop: 1 }}>{ar ? cat.ar : cat.en}</Text>
        </View>
        <Switch value={ind.enabled} onValueChange={onToggle} trackColor={{ false: c.muted, true: c.primary + "80" }} thumbColor={ind.enabled ? c.primary : c.mutedForeground} />
      </View>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 4 }}>
        <Pressable onPress={onDraw} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", padding: 5, borderRadius: 6, backgroundColor: ind.drawn ? c.primary + "20" : c.muted + "40", borderWidth: 1, borderColor: ind.drawn ? c.primary + "40" : c.border }}>
          <Feather name="eye" size={10} color={ind.drawn ? c.primary : c.mutedForeground} />
          <Text style={{ color: ind.drawn ? c.primary : c.mutedForeground, fontSize: 9, marginLeft: 3 }}>{ar ? "رسم" : "Draw"}</Text>
        </Pressable>
        <Pressable onPress={onSettings} style={{ width: 30, height: 28, borderRadius: 6, backgroundColor: c.muted + "40", borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}>
          <Feather name="settings" size={10} color={c.mutedForeground} />
        </Pressable>
        <Pressable onPress={onFavorite} style={{ width: 30, height: 28, borderRadius: 6, backgroundColor: ind.favorited ? "#F59E0B20" : c.muted + "40", borderWidth: 1, borderColor: ind.favorited ? "#F59E0B40" : c.border, alignItems: "center", justifyContent: "center" }}>
          <Feather name="star" size={10} color={ind.favorited ? "#F59E0B" : c.mutedForeground} />
        </Pressable>
        <Pressable onPress={onDisable} style={{ width: 30, height: 28, borderRadius: 6, backgroundColor: ind.disabled ? c.bearish + "20" : c.muted + "40", borderWidth: 1, borderColor: ind.disabled ? c.bearish + "40" : c.border, alignItems: "center", justifyContent: "center" }}>
          <Feather name="slash" size={10} color={ind.disabled ? c.bearish : c.mutedForeground} />
        </Pressable>
      </View>
    </View>
  );
}

export function IndicatorManagerModal({ visible, onClose, indicators, onUpdate }: Props) {
  const c = useColors();
  const { language, isRTL } = useLanguage();
  const ar = language === "ar";
  const [activeTab, setActiveTab] = useState<"all" | "favorites" | "disabled">("all");
  const [search, setSearch] = useState("");
  const [settingsTarget, setSettingsTarget] = useState<string | null>(null);

  const tabs = [
    { id: "all" as const, label: ar ? "جميع المؤشرات" : "All Indicators" },
    { id: "favorites" as const, label: ar ? "المفضلة" : "Favorites" },
    { id: "disabled" as const, label: ar ? "المعطلة" : "Disabled" },
  ];

  const filtered = indicators.filter((ind) => {
    if (activeTab === "favorites" && !ind.favorited) return false;
    if (activeTab === "disabled" && !ind.disabled) return false;
    if (search) {
      const q = search.toLowerCase();
      return ind.name.toLowerCase().includes(q) || ind.nameAr.includes(q);
    }
    return true;
  });

  const activeIndicators = indicators.filter((i) => i.enabled && !i.disabled);

  const update = (id: string, patch: Partial<ManagedIndicator>) => {
    onUpdate(indicators.map((i) => i.id === id ? { ...i, ...patch } : i));
  };

  const settingsInd = settingsTarget ? indicators.find((i) => i.id === settingsTarget) : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: c.background }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15, flex: 1 }}>
              {ar ? "إدارة المؤشرات" : "Indicator Manager"}
            </Text>
            <Pressable onPress={onClose}>
              <Feather name="x" size={20} color={c.mutedForeground} />
            </Pressable>
          </View>

          {/* Search */}
          <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", backgroundColor: c.muted + "50", borderRadius: 8, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, height: 36 }}>
              <Feather name="search" size={14} color={c.mutedForeground} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={ar ? "بحث..." : "Search..."}
                placeholderTextColor={c.mutedForeground}
                style={{ flex: 1, color: c.foreground, fontSize: 12, marginLeft: 8 }}
              />
            </View>
          </View>

          {/* Tabs */}
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", paddingHorizontal: 14, paddingTop: 10, gap: 6 }}>
            {tabs.map((tab) => (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: activeTab === tab.id ? c.primary : c.muted + "40", borderWidth: 1, borderColor: activeTab === tab.id ? c.primary + "60" : c.border }}
              >
                <Text style={{ color: activeTab === tab.id ? c.primaryForeground : c.mutedForeground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{tab.label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Active strip */}
          {activeIndicators.length > 0 && (
            <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>
              <Text style={{ color: c.mutedForeground, fontSize: 9, marginBottom: 4 }}>{ar ? "المؤشرات النشطة:" : "Active indicators:"}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                {activeIndicators.map((ind) => (
                  <View key={ind.id} style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: c.primary + "15", borderWidth: 1, borderColor: c.primary + "30" }}>
                    <Text style={{ color: c.primary, fontSize: 9, fontFamily: "Inter_600SemiBold" }}>{ar ? ind.nameAr : ind.name}</Text>
                    {ind.drawn && (
                      <Pressable onPress={() => update(ind.id, { drawn: false })} style={{ marginLeft: 4 }}>
                        <Feather name="x" size={9} color={c.primary} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Indicator list */}
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14 }}>
            {filtered.length === 0 ? (
              <View style={{ alignItems: "center", paddingTop: 30 }}>
                <Feather name="inbox" size={30} color={c.mutedForeground} />
                <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 8 }}>
                  {ar ? "لا توجد مؤشرات" : "No indicators found"}
                </Text>
              </View>
            ) : (
              filtered.map((ind) => (
                <IndicatorRow
                  key={ind.id}
                  ind={ind}
                  ar={ar}
                  isRTL={isRTL}
                  c={c}
                  onToggle={() => update(ind.id, { enabled: !ind.enabled })}
                  onDraw={() => update(ind.id, { drawn: !ind.drawn, enabled: true })}
                  onFavorite={() => update(ind.id, { favorited: !ind.favorited })}
                  onDisable={() => update(ind.id, { disabled: !ind.disabled, enabled: false })}
                  onSettings={() => setSettingsTarget(ind.id)}
                />
              ))
            )}
          </ScrollView>
        </View>
      </View>

      {/* Settings sub-modal */}
      {settingsInd && (
        <Modal visible={!!settingsTarget} transparent animationType="fade" onRequestClose={() => setSettingsTarget(null)}>
          <View style={[styles.overlay, { backgroundColor: "rgba(0,0,0,0.8)" }]}>
            <View style={{ margin: 20, borderRadius: 16, backgroundColor: c.background, padding: 16, maxHeight: "70%" }}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", marginBottom: 14, alignItems: "center" }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14, flex: 1 }}>
                  {ar ? "إعدادات: " : "Settings: "}{ar ? settingsInd.nameAr : settingsInd.name}
                </Text>
                <Pressable onPress={() => setSettingsTarget(null)}>
                  <Feather name="x" size={18} color={c.mutedForeground} />
                </Pressable>
              </View>
              <ScrollView>
                {Object.entries(settingsInd.settings).filter(([k]) => k !== "style").map(([key, val]) => (
                  <View key={key} style={{ marginBottom: 10 }}>
                    <Text style={{ color: c.mutedForeground, fontSize: 10, marginBottom: 4 }}>{key}</Text>
                    <View style={{ padding: 8, borderRadius: 8, backgroundColor: c.muted + "40", borderWidth: 1, borderColor: c.border }}>
                      <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>{String(val)}</Text>
                    </View>
                  </View>
                ))}
              </ScrollView>
              <Pressable onPress={() => setSettingsTarget(null)} style={{ marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: c.primary, alignItems: "center" }}>
                <Text style={{ color: c.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 12 }}>{ar ? "حفظ" : "Save"}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  container: { borderTopLeftRadius: 20, borderTopRightRadius: 20, height: "90%" },
  header: { padding: 16, borderBottomWidth: 1, alignItems: "center" },
});

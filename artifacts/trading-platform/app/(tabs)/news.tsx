import React, { useMemo } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { TopBar } from "@/components/TopBar";

interface NewsItem {
  id: string;
  titleAr: string;
  titleEn: string;
  source: string;
  time: string;
  impact: "high" | "medium" | "low";
  symbol?: string;
  category: "central_bank" | "economic" | "commodity" | "crypto" | "equities";
}

export const MOCK_NEWS: NewsItem[] = [
  { id: "1", titleEn: "Fed Chair Powell signals potential rate pause in next meeting", titleAr: "رئيس الفيدرالي باول يلمح إلى توقف محتمل في رفع الفائدة", source: "Reuters", time: "2h", impact: "high", symbol: "EURUSD", category: "central_bank" },
  { id: "2", titleEn: "US Non-Farm Payrolls beat expectations at 275K", titleAr: "الوظائف غير الزراعية الأمريكية تتجاوز التوقعات عند 275 ألف", source: "Bloomberg", time: "4h", impact: "high", symbol: "USDJPY", category: "economic" },
  { id: "3", titleEn: "Gold breaks above $2,400 on safe-haven demand", titleAr: "الذهب يخترق 2400 دولار مدفوعاً بالطلب على الملاذ الآمن", source: "CNBC", time: "5h", impact: "medium", symbol: "XAUUSD", category: "commodity" },
  { id: "4", titleEn: "ECB keeps rates steady, hints at June cut", titleAr: "البنك المركزي الأوروبي يثبّت الفائدة مع إشارات لتخفيض يونيو", source: "Financial Times", time: "6h", impact: "high", symbol: "EURUSD", category: "central_bank" },
  { id: "5", titleEn: "Oil inventories rise unexpectedly, WTI dips to $78", titleAr: "مخزونات النفط ترتفع بشكل غير متوقع، خام WTI يتراجع لـ78 دولار", source: "Reuters", time: "7h", impact: "medium", symbol: "USOIL", category: "commodity" },
  { id: "6", titleEn: "Bitcoin ETF inflows hit $500M this week", titleAr: "تدفقات صناديق البيتكوين المتداولة تبلغ 500 مليون دولار هذا الأسبوع", source: "CoinDesk", time: "9h", impact: "medium", symbol: "BTCUSD", category: "crypto" },
  { id: "7", titleEn: "UK CPI comes in at 3.2%, above forecast", titleAr: "مؤشر أسعار المستهلك البريطاني 3.2% فوق التوقعات", source: "BBC", time: "11h", impact: "high", symbol: "GBPUSD", category: "economic" },
  { id: "8", titleEn: "Apple earnings exceed Wall Street estimates", titleAr: "أرباح آبل تتجاوز توقعات وول ستريت", source: "WSJ", time: "13h", impact: "low", symbol: "NAS100", category: "equities" },
  { id: "9", titleEn: "Bank of Japan hints at further rate hike in Q3", titleAr: "بنك اليابان يلمح إلى رفع إضافي للفائدة في الربع الثالث", source: "Nikkei", time: "15h", impact: "high", symbol: "USDJPY", category: "central_bank" },
  { id: "10", titleEn: "Silver demand surges on industrial growth outlook", titleAr: "الطلب على الفضة يرتفع مع تحسن توقعات النمو الصناعي", source: "Reuters", time: "17h", impact: "medium", symbol: "XAGUSD", category: "commodity" },
];

export default function NewsScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();

  const impactColor = (impact: string) => {
    if (impact === "high") return c.bearish;
    if (impact === "medium") return c.primary;
    return c.mutedForeground;
  };

  const impactLabel = (impact: string) => {
    const labels: Record<string, { ar: string; en: string }> = {
      high: { ar: "عالي", en: "High" },
      medium: { ar: "متوسط", en: "Medium" },
      low: { ar: "منخفض", en: "Low" },
    };
    return language === "ar" ? labels[impact]?.ar : labels[impact]?.en;
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "الأخبار الاقتصادية" : "Economic News"} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100, gap: 12 }}>
        {MOCK_NEWS.map((item) => (
          <Pressable
            key={item.id}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: c.card,
                borderColor: c.border,
                borderLeftColor: !isRTL ? impactColor(item.impact) : c.border,
                borderRightColor: isRTL ? impactColor(item.impact) : c.border,
                borderLeftWidth: !isRTL ? 3 : StyleSheet.hairlineWidth,
                borderRightWidth: isRTL ? 3 : StyleSheet.hairlineWidth,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: c.foreground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold", textAlign: isRTL ? "right" : "left" }]}>
                  {language === "ar" ? item.titleAr : item.titleEn}
                </Text>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginTop: 6 }}>
                  {item.symbol && (
                    <View style={[styles.symbolBadge, { backgroundColor: c.primary + "18" }]}>
                      <Text style={[styles.symbolText, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{item.symbol}</Text>
                    </View>
                  )}
                  <View style={[styles.impactBadge, { backgroundColor: impactColor(item.impact) + "18" }]}>
                    <Text style={[styles.impactText, { color: impactColor(item.impact), fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                      {impactLabel(item.impact)}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={{ alignItems: isRTL ? "flex-start" : "flex-end", gap: 4 }}>
                <Text style={[styles.source, { color: c.mutedForeground, fontFamily: "Inter_500Medium" }]}>{item.source}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                  <Feather name="clock" size={10} color={c.mutedForeground} />
                  <Text style={[styles.time, { color: c.mutedForeground }]}>{item.time}</Text>
                </View>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 14,
    lineHeight: 20,
  },
  symbolBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  symbolText: {
    fontSize: 11,
  },
  impactBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  impactText: {
    fontSize: 11,
  },
  source: {
    fontSize: 11,
  },
  time: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
  },
});

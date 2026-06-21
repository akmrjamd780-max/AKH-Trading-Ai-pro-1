import { View, Text, ScrollView } from "react-native";
import { useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface NewsItem {
  id: string;
  title: string;
  source: string;
  time: string;
  impact: "high" | "medium" | "low";
  symbol?: string;
}

const MOCK_NEWS: NewsItem[] = [
  { id: "1", title: "Fed Chair Powell signals potential rate pause in next meeting", source: "Reuters", time: "2h ago", impact: "high", symbol: "EURUSD" },
  { id: "2", title: "US Non-Farm Payrolls beat expectations at 275K", source: "Bloomberg", time: "4h ago", impact: "high", symbol: "USDJPY" },
  { id: "3", title: "Gold breaks above $2,400 on safe-haven demand", source: "CNBC", time: "5h ago", impact: "medium", symbol: "XAUUSD" },
  { id: "4", title: "ECB keeps rates steady, hints at June cut", source: "Financial Times", time: "6h ago", impact: "medium", symbol: "EURUSD" },
  { id: "5", title: "Oil inventories rise unexpectedly, WTI dips", source: "Reuters", time: "8h ago", impact: "low", symbol: "USOIL" },
  { id: "6", title: "Bitcoin ETF inflows hit $500M this week", source: "CoinDesk", time: "10h ago", impact: "medium", symbol: "BTCUSD" },
  { id: "7", title: "UK CPI comes in at 3.2%, above forecast", source: "BBC", time: "12h ago", impact: "medium", symbol: "GBPUSD" },
  { id: "8", title: "Apple earnings exceed Wall Street estimates", source: "WSJ", time: "14h ago", impact: "low", symbol: "NAS100" },
];

export function NewsFeed() {
  const c = useColors();
  const { t } = useLanguage();

  const news = useMemo(() => MOCK_NEWS, []);

  const impactColor = (impact: string) => {
    switch (impact) {
      case "high": return c.bearish;
      case "medium": return c.primary;
      default: return c.mutedForeground;
    }
  };

  return (
    <View style={{ width: "100%" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
          {t("news_feed") ?? "Market News"}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
          {t("news_placeholder") ?? "Live feed placeholder"}
        </Text>
      </View>

      <View style={{ gap: 8 }}>
        {news.map((item) => (
          <View
            key={item.id}
            style={{
              padding: 12,
              borderRadius: 8,
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: impactColor(item.impact),
                  }}
                />
                <Text style={{ color: c.mutedForeground, fontSize: 9, fontFamily: "Inter_500Medium" }}>
                  {item.source}
                </Text>
              </View>
              <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{item.time}</Text>
            </View>

            <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_500Medium", lineHeight: 18 }}>
              {item.title}
            </Text>

            {item.symbol && (
              <View style={{ marginTop: 6, flexDirection: "row", alignSelf: "flex-start" }}>
                <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: c.muted }}>
                  <Text style={{ color: c.primary, fontSize: 9, fontFamily: "Inter_600SemiBold" }}>
                    {item.symbol}
                  </Text>
                </View>
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

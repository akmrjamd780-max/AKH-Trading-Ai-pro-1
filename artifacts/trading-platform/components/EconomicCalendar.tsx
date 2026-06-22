import { View, Text, ScrollView, Pressable, Platform } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useState } from "react";
import { EconomicEvent, getEconomicEvents, getUpcomingHighImpact } from "@/lib/economicCalendar";
import { MarketSymbol } from "@/lib/types";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";

interface Props {
  symbolFilter?: MarketSymbol;
}

function ImpactBadge({ impact }: { impact: "high" | "medium" | "low" }) {
  const c = useColors();
  const { language } = useLanguage();
  const bg = impact === "high" ? c.bearish + "20" : impact === "medium" ? c.primary + "20" : c.muted;
  const fg = impact === "high" ? c.bearish : impact === "medium" ? c.primary : c.mutedForeground;
  const labels = {
    high: language === "ar" ? "عالٍ" : "High",
    medium: language === "ar" ? "متوسط" : "Medium",
    low: language === "ar" ? "منخفض" : "Low",
  };
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
      <Text style={{ color: fg, fontSize: 10, fontFamily: language === "ar" ? "Cairo_600SemiBold" : "Inter_600SemiBold" }}>{labels[impact]}</Text>
    </View>
  );
}

function ImpactDots({ impact }: { impact: "high" | "medium" | "low" }) {
  const c = useColors();
  const count = impact === "high" ? 3 : impact === "medium" ? 2 : 1;
  const color = impact === "high" ? c.bearish : impact === "medium" ? c.primary : c.mutedForeground;
  return (
    <View style={{ flexDirection: "row", gap: 2, alignItems: "center" }}>
      {Array.from({ length: 3 }).map((_, i) => (
        <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i < count ? color : c.muted }} />
      ))}
    </View>
  );
}

export function EconomicCalendar({ symbolFilter }: Props) {
  const c = useColors();
  const { language, isRTL } = useLanguage();
  const isIOS = Platform.OS === "ios";
  const [filter, setFilter] = useState<"all" | "high" | "today">("all");

  const allEvents = getEconomicEvents(14);
  const events = symbolFilter
    ? allEvents.filter((e) => e.affectedSymbols.includes(symbolFilter))
    : allEvents;

  const filtered = filter === "high"
    ? events.filter((e) => e.impact === "high")
    : filter === "today"
    ? events.filter((e) => e.date === new Date().toISOString().split("T")[0])
    : events;

  const upcomingHigh = getUpcomingHighImpact(events, 24);

  const FilterChip = ({ value, labelAr, labelEn }: { value: typeof filter; labelAr: string; labelEn: string }) => {
    const active = filter === value;
    return (
      <Pressable
        onPress={() => setFilter(value)}
        style={{
          paddingHorizontal: 14,
          paddingVertical: 7,
          borderRadius: 20,
          backgroundColor: active ? c.primary : c.muted,
          borderWidth: active ? 0 : 1,
          borderColor: c.border,
        }}
      >
        <Text style={{
          color: active ? c.primaryForeground : c.foreground,
          fontSize: 12,
          fontFamily: language === "ar" ? "Cairo_600SemiBold" : "Inter_500Medium",
        }}>
          {language === "ar" ? labelAr : labelEn}
        </Text>
      </Pressable>
    );
  };

  const groupByDate = (evs: EconomicEvent[]) => {
    const groups: Record<string, EconomicEvent[]> = {};
    for (const e of evs) {
      if (!groups[e.date]) groups[e.date] = [];
      groups[e.date].push(e);
    }
    return groups;
  };

  const groups = groupByDate(filtered);

  const formatDateHeader = (dateStr: string) => {
    const d = new Date(dateStr);
    const locale = language === "ar" ? "ar-SA" : "en-US";
    return d.toLocaleDateString(locale, { weekday: "long", month: "short", day: "numeric" });
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Upcoming high impact */}
      {upcomingHigh.length > 0 && (
        <View style={{ backgroundColor: c.bearish + "10", padding: 12, borderRadius: 10, marginBottom: 12, borderWidth: 1, borderColor: c.bearish + "30" }}>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            {isIOS
              ? <SymbolView name="exclamationmark.triangle" tintColor={c.bearish} size={16} />
              : <Feather name="alert-triangle" size={16} color={c.bearish} />
            }
            <Text style={{ color: c.bearish, fontFamily: language === "ar" ? "Cairo_700Bold" : "Inter_600SemiBold", fontSize: 13 }}>
              {language === "ar" ? "أحداث عالية التأثير قادمة" : "Upcoming High Impact"}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {upcomingHigh.slice(0, 5).map((e) => (
              <View key={e.id} style={{
                backgroundColor: c.card, padding: 10, borderRadius: 8,
                minWidth: 180, borderWidth: 1, borderColor: c.bearish + "30",
              }}>
                <Text style={{ color: c.foreground, fontSize: 12, fontFamily: language === "ar" ? "Cairo_600SemiBold" : "Inter_600SemiBold" }} numberOfLines={1}>
                  {e.event}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 4, fontFamily: "Inter_400Regular" }}>
                  {e.time} UTC · {e.currency}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Filters */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, marginBottom: 14 }}>
        <FilterChip value="all" labelAr="الكل" labelEn="All" />
        <FilterChip value="high" labelAr="تأثير عالٍ" labelEn="High Impact" />
        <FilterChip value="today" labelAr="اليوم" labelEn="Today" />
      </View>

      {/* Events list */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
        {Object.entries(groups).map(([date, dayEvents]) => (
          <View key={date} style={{ marginBottom: 18 }}>
            <Text style={{
              color: c.primary, fontSize: 12,
              fontFamily: language === "ar" ? "Cairo_700Bold" : "Inter_700Bold",
              marginBottom: 8, textTransform: language === "ar" ? undefined : "uppercase",
              textAlign: isRTL ? "right" : "left",
            }}>
              {formatDateHeader(date)}
            </Text>
            {dayEvents.map((e) => (
              <View key={e.id} style={{
                backgroundColor: c.card, padding: 12, borderRadius: 10,
                marginBottom: 7, borderWidth: 1, borderColor: c.border,
              }}>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <View style={{ flex: 1, marginRight: isRTL ? 0 : 8, marginLeft: isRTL ? 8 : 0 }}>
                    <Text style={{
                      color: c.foreground, fontSize: 13,
                      fontFamily: language === "ar" ? "Cairo_600SemiBold" : "Inter_600SemiBold",
                      textAlign: isRTL ? "right" : "left",
                    }}>
                      {e.event}
                    </Text>
                    <Text style={{
                      color: c.mutedForeground, fontSize: 11, marginTop: 3,
                      fontFamily: "Inter_400Regular", textAlign: isRTL ? "right" : "left",
                    }}>
                      {e.time} UTC · {e.currency}
                    </Text>
                  </View>
                  <ImpactDots impact={e.impact} />
                </View>
                {(e.forecast || e.previous) && (
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 16, marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border }}>
                    {e.forecast && (
                      <View style={{ alignItems: isRTL ? "flex-end" : "flex-start" }}>
                        <Text style={{ color: c.mutedForeground, fontSize: 10, fontFamily: "Inter_400Regular" }}>
                          {language === "ar" ? "التوقع" : "Forecast"}
                        </Text>
                        <Text style={{ color: c.primary, fontSize: 13, fontFamily: "Inter_700Bold" }}>{e.forecast}</Text>
                      </View>
                    )}
                    {e.previous && (
                      <View style={{ alignItems: isRTL ? "flex-end" : "flex-start" }}>
                        <Text style={{ color: c.mutedForeground, fontSize: 10, fontFamily: "Inter_400Regular" }}>
                          {language === "ar" ? "السابق" : "Previous"}
                        </Text>
                        <Text style={{ color: c.foreground, fontSize: 13, fontFamily: "Inter_600SemiBold" }}>{e.previous}</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            ))}
          </View>
        ))}
        {filtered.length === 0 && (
          <View style={{ paddingVertical: 40, alignItems: "center" }}>
            <Feather name="calendar" size={32} color={c.mutedForeground} style={{ marginBottom: 12 }} />
            <Text style={{ color: c.mutedForeground, fontSize: 14, fontFamily: language === "ar" ? "Cairo_500Medium" : "Inter_400Regular" }}>
              {language === "ar" ? "لا توجد أحداث مجدولة" : "No events scheduled"}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

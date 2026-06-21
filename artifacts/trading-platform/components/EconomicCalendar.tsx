import { View, Text, ScrollView, Pressable } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useState } from "react";
import { EconomicEvent, getEconomicEvents, getUpcomingHighImpact } from "@/lib/economicCalendar";
import { MarketSymbol } from "@/lib/types";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import { Platform } from "react-native";

interface Props {
  symbolFilter?: MarketSymbol;
}

function ImpactBadge({ impact }: { impact: "high" | "medium" | "low" }) {
  const c = useColors();
  const bg = impact === "high" ? c.bearish + "20" : impact === "medium" ? c.primary + "20" : c.muted;
  const fg = impact === "high" ? c.bearish : impact === "medium" ? c.primary : c.mutedForeground;
  const labels = { high: "High", medium: "Medium", low: "Low" };
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
      <Text style={{ color: fg, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{labels[impact]}</Text>
    </View>
  );
}

function ImpactDots({ impact }: { impact: "high" | "medium" | "low" }) {
  const c = useColors();
  const count = impact === "high" ? 3 : impact === "medium" ? 2 : 1;
  const color = impact === "high" ? c.bearish : impact === "medium" ? c.primary : c.mutedForeground;
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {Array.from({ length: 3 }).map((_, i) => (
        <View
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: i < count ? color : c.muted,
          }}
        />
      ))}
    </View>
  );
}

export function EconomicCalendar({ symbolFilter }: Props) {
  const c = useColors();
  const { t } = useLanguage();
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
  const isIOS = Platform.OS === "ios";

  const FilterChip = ({ value, label }: { value: typeof filter; label: string }) => {
    const active = filter === value;
    return (
      <Pressable
        onPress={() => setFilter(value)}
        style={{
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 16,
          backgroundColor: active ? c.primary : c.muted,
        }}
      >
        <Text style={{ color: active ? c.primaryForeground : c.foreground, fontSize: 12, fontFamily: "Inter_500Medium" }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  const groupByDate = (events: EconomicEvent[]) => {
    const groups: Record<string, EconomicEvent[]> = {};
    for (const e of events) {
      if (!groups[e.date]) groups[e.date] = [];
      groups[e.date].push(e);
    }
    return groups;
  };

  const groups = groupByDate(filtered);

  return (
    <View style={{ flex: 1 }}>
      {/* Upcoming high impact */}
      {upcomingHigh.length > 0 && (
        <View style={{ backgroundColor: c.bearish + "10", padding: 12, borderRadius: 8, marginBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            {isIOS ? (
              <SymbolView name="exclamationmark.triangle" tintColor={c.bearish} size={18} />
            ) : (
              <Feather name="alert-triangle" size={18} color={c.bearish} />
            )}
            <Text style={{ color: c.bearish, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
              {t("calendar_upcoming_high") ?? "Upcoming High Impact"}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {upcomingHigh.slice(0, 5).map((e) => (
              <View
                key={e.id}
                style={{
                  backgroundColor: c.card,
                  padding: 10,
                  borderRadius: 8,
                  marginRight: 8,
                  minWidth: 180,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }} numberOfLines={1}>
                  {e.event}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 4 }}>
                  {e.time} UTC · {e.currency}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Filters */}
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
        <FilterChip value="all" label={t("all") ?? "All"} />
        <FilterChip value="high" label={t("calendar_high_impact") ?? "High Impact"} />
        <FilterChip value="today" label={t("calendar_today") ?? "Today"} />
      </View>

      {/* Events list */}
      <ScrollView showsVerticalScrollIndicator={false}>
        {Object.entries(groups).map(([date, dayEvents]) => (
          <View key={date} style={{ marginBottom: 16 }}>
            <Text style={{ color: c.primary, fontSize: 12, fontFamily: "Inter_700Bold", marginBottom: 8, textTransform: "uppercase" }}>
              {new Date(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
            </Text>
            {dayEvents.map((e) => (
              <View
                key={e.id}
                style={{
                  backgroundColor: c.card,
                  padding: 12,
                  borderRadius: 8,
                  marginBottom: 6,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={{ color: c.foreground, fontSize: 13, fontFamily: "Inter_600SemiBold" }}>
                      {e.event}
                    </Text>
                    <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
                      {e.time} UTC · {e.currency}
                    </Text>
                  </View>
                  <ImpactDots impact={e.impact} />
                </View>
                {(e.forecast || e.previous) && (
                  <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
                    {e.forecast && (
                      <View>
                        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("calendar_forecast") ?? "Forecast"}</Text>
                        <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>{e.forecast}</Text>
                      </View>
                    )}
                    {e.previous && (
                      <View>
                        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("calendar_previous") ?? "Previous"}</Text>
                        <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>{e.previous}</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            ))}
          </View>
        ))}
        {filtered.length === 0 && (
          <View style={{ padding: 24, alignItems: "center" }}>
            <Text style={{ color: c.mutedForeground, fontSize: 14 }}>
              {t("calendar_no_events") ?? "No events scheduled"}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

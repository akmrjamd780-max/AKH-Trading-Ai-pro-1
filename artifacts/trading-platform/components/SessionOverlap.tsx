import { View, Text, ScrollView } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCurrentSession, getSessionOverlaps, TRADING_SESSIONS, formatSessionTime } from "@/lib/sessionOverlap";

export function SessionOverlap() {
  const c = useColors();
  const { t } = useLanguage();
  const current = getCurrentSession();
  const overlaps = getSessionOverlaps();

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {/* Current Sessions */}
      <View style={{ marginBottom: 16 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
          {t("session_current") ?? "Active Sessions"}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {TRADING_SESSIONS.map((s) => {
            const active = current.some((c) => c.name === s.name);
            return (
              <View
                key={s.name}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: active ? s.color + "20" : c.muted,
                  borderWidth: 1,
                  borderColor: active ? s.color : c.border,
                }}
              >
                <Text style={{ color: active ? s.color : c.mutedForeground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                  {s.name}
                </Text>
                <Text style={{ color: active ? c.foreground : c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                  {formatSessionTime(s.startHour)} - {formatSessionTime(s.endHour)} UTC
                </Text>
                {active && (
                  <View style={{ position: "absolute", top: -4, right: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* Overlaps */}
      {overlaps.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("session_overlaps") ?? "Key Overlaps"}
          </Text>
          {overlaps.map((o, i) => (
            <View
              key={i}
              style={{
                backgroundColor: c.card,
                padding: 12,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: c.border,
                marginBottom: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View style={{ width: 4, height: 40, borderRadius: 2, backgroundColor: o.importance >= 5 ? c.bullish : c.primary }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.foreground, fontSize: 13, fontFamily: "Inter_600SemiBold" }}>
                  {o.label}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
                  {formatSessionTime(o.startHour)} - {formatSessionTime(o.endHour)} UTC ({o.duration.toFixed(1)}h)
                </Text>
              </View>
              {o.importance >= 5 && (
                <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, backgroundColor: c.bullish + "15" }}>
                  <Text style={{ color: c.bullish, fontSize: 10, fontFamily: "Inter_700Bold" }}>
                    {t("session_high_volume") ?? "High Volume"}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

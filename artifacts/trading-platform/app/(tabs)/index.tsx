import { useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { Sparkline } from "@/components/Sparkline";
import { ConfidenceRing } from "@/components/ConfidenceRing";
import { SignalBadge } from "@/components/SignalBadge";
import { WatchlistItem } from "@/components/WatchlistItem";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { generateCandles } from "@/lib/mockData";
import { formatPrice, formatPercent, formatTime } from "@/lib/format";
import { ALL_SYMBOLS, symbolMeta } from "@/lib/symbols";
import { generateSignalsFor } from "@/lib/strategy";
import type { MarketSymbol, SymbolCategory } from "@/lib/types";

const CATS: { id: SymbolCategory | "all"; key: string }[] = [
  { id: "all", key: "all" },
  { id: "metals", key: "cat_metals" },
  { id: "fx", key: "cat_fx" },
  { id: "crypto", key: "cat_crypto" },
  { id: "indices", key: "cat_indices" },
  { id: "energy", key: "cat_energy" },
];

export default function MarketsScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode } = useTradingMode();
  const { watchlist } = useWatchlist();
  const { alerts } = useAlerts();
  const router = useRouter();
  const [cat, setCat] = useState<SymbolCategory | "all">("all");

  const topSignals = useMemo(
    () => generateSignalsFor(ALL_SYMBOLS, "H1", mode).slice(0, 5),
    [mode],
  );

  const movers = useMemo(() => {
    return ALL_SYMBOLS.map((s) => {
      const c2 = generateCandles(s, "M15", 96);
      const last = c2[c2.length - 1].close;
      const open = c2[0].open;
      return { s, change: ((last - open) / open) * 100, last };
    })
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
      .slice(0, 6);
  }, []);

  const filteredWatch = useMemo(() => {
    if (cat === "all") return watchlist;
    return watchlist.filter((s) => symbolMeta(s).category === cat);
  }, [watchlist, cat]);

  const sessions = sessionStatus();
  const top = topSignals[0];
  const W = Dimensions.get("window").width;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{t("appName")}</Text>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>
            {t("markets_hero_title")}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push("/(tabs)/alerts")}
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <SymbolView name="bell" size={18} tintColor={c.foreground} fallback={<Text>·</Text>} />
          {alerts.filter((a) => a.active).length > 0 ? (
            <View
              style={{
                position: "absolute",
                top: -2,
                right: -2,
                backgroundColor: c.primary,
                width: 16,
                height: 16,
                borderRadius: 8,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: c.primaryForeground, fontSize: 9, fontFamily: "Inter_700Bold" }}>
                {alerts.filter((a) => a.active).length}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Hero top signal */}
        {top && (
          <Pressable
            onPress={() => router.push(`/signal/${encodeURIComponent(top.id)}`)}
            style={{ paddingHorizontal: 16, marginBottom: 16 }}
          >
            <Card padding={16} style={{ backgroundColor: c.card, borderColor: c.primary + "55" }}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center" }}>
                <ConfidenceRing value={top.confidence} size={64} stroke={6} />
                <View style={{ flex: 1, marginHorizontal: 14 }}>
                  <View
                    style={{
                      flexDirection: isRTL ? "row-reverse" : "row",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    <SignalBadge state={top.state} />
                    <Text style={{ color: c.mutedForeground, fontSize: 11 }}>
                      {top.timeframe} • {top.mode}
                    </Text>
                  </View>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>
                    {top.symbol}
                  </Text>
                  <Text style={{ color: c.mutedForeground, fontSize: 11 }}>
                    Entry {formatPrice(top.symbol, top.entry)} • R/R {top.rr}
                  </Text>
                </View>
                <Sparkline
                  values={generateCandles(top.symbol, top.timeframe, 32).map((cd) => cd.close)}
                  width={70}
                  height={40}
                  positive={top.direction === "BUY"}
                />
              </View>
            </Card>
          </Pressable>
        )}

        {/* Sessions */}
        <Section title={t("markets_sessions")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={12}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-around" }}>
                {(["session_asia", "session_london", "session_newyork"] as const).map((k, i) => {
                  const open = sessions[i];
                  return (
                    <View key={k} style={{ alignItems: "center" }}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: open ? c.bullish : c.mutedForeground,
                          marginBottom: 4,
                        }}
                      />
                      <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>{t(k)}</Text>
                      <Text style={{ color: open ? c.bullish : c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                        {open ? t("session_open") : t("session_closed")}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          </View>
        </Section>

        {/* Top signals */}
        <Section title={t("markets_top_signals")} action={{ label: t("all"), onPress: () => router.push("/(tabs)/signals") }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 10, flexDirection: isRTL ? "row-reverse" : "row" }}
          >
            {topSignals.slice(0, 5).map((s) => (
              <Pressable
                key={s.id}
                onPress={() => router.push(`/signal/${encodeURIComponent(s.id)}`)}
                style={{ width: W * 0.65 }}
              >
                <Card padding={12}>
                  <View
                    style={{
                      flexDirection: isRTL ? "row-reverse" : "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 6,
                    }}
                  >
                    <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{s.symbol}</Text>
                    <SignalBadge state={s.state} />
                  </View>
                  <View
                    style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}
                  >
                    <View>
                      <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
                        {s.timeframe} • {t("rr")} {s.rr}
                      </Text>
                      <Text style={{ color: c.foreground, fontSize: 12, marginTop: 2, fontFamily: "Inter_500Medium" }}>
                        {t("entry")}: {formatPrice(s.symbol, s.entry)}
                      </Text>
                    </View>
                    <ConfidenceRing value={s.confidence} size={42} stroke={4} />
                  </View>
                </Card>
              </Pressable>
            ))}
          </ScrollView>
        </Section>

        {/* Top movers */}
        <Section title={t("markets_movers")}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 8, flexDirection: isRTL ? "row-reverse" : "row" }}
          >
            {movers.map((m) => (
              <Pressable
                key={m.s}
                onPress={() => router.push({ pathname: "/(tabs)/chart", params: { symbol: m.s } })}
                style={{ width: 140 }}
              >
                <Card padding={10}>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{m.s}</Text>
                  <Text style={{ color: c.foreground, fontSize: 12, marginTop: 4 }}>{formatPrice(m.s, m.last)}</Text>
                  <Text
                    style={{
                      color: m.change >= 0 ? c.bullish : c.bearish,
                      fontSize: 11,
                      fontFamily: "Inter_600SemiBold",
                      marginTop: 2,
                    }}
                  >
                    {formatPercent(m.change)}
                  </Text>
                </Card>
              </Pressable>
            ))}
          </ScrollView>
        </Section>

        {/* Watchlist with category filter */}
        <Section title={t("markets_watchlist")}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 6, marginBottom: 6, flexDirection: isRTL ? "row-reverse" : "row" }}
          >
            {CATS.map((cc) => {
              const active = cat === cc.id;
              return (
                <Pressable
                  key={cc.id}
                  onPress={() => setCat(cc.id as any)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: active ? c.primary : c.card,
                    borderWidth: 1,
                    borderColor: active ? c.primary : c.border,
                  }}
                >
                  <Text
                    style={{
                      color: active ? c.primaryForeground : c.foreground,
                      fontSize: 11,
                      fontFamily: "Inter_600SemiBold",
                    }}
                  >
                    {t(cc.key as any)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={0}>
              {filteredWatch.length === 0 ? (
                <View style={{ padding: 24, alignItems: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{t("none")}</Text>
                </View>
              ) : (
                filteredWatch.map((s, i) => (
                  <View key={s} style={{ borderBottomWidth: i === filteredWatch.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
                    <WatchlistItem
                      symbol={s as MarketSymbol}
                      onPress={() => router.push({ pathname: "/(tabs)/chart", params: { symbol: s } })}
                    />
                  </View>
                ))
              )}
            </Card>
            <Text style={{ color: c.mutedForeground, fontSize: 10, textAlign: "center", marginTop: 8 }}>
              {t("last_update")}: {formatTime(Date.now())}
            </Text>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function sessionStatus(): boolean[] {
  const h = new Date().getUTCHours();
  return [h >= 0 && h < 8, h >= 7 && h < 16, h >= 12 && h < 21];
}

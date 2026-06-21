import { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, Dimensions, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { Sparkline } from "@/components/Sparkline";
import { ConfidenceRing } from "@/components/ConfidenceRing";
import { SignalBadge } from "@/components/SignalBadge";
import { WatchlistItem } from "@/components/WatchlistItem";
import { Heatmap } from "@/components/Heatmap";
import { NewsFeed } from "@/components/NewsFeed";
import { MultiSymbolComparison } from "@/components/MultiSymbolComparison";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { fetchCandles } from "@/lib/dataProviders";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { analyzeDeep, buildSignalFromDeep } from "@/lib/analysisEngine";
import { formatPrice, formatPercent, formatTime } from "@/lib/format";
import { ALL_SYMBOLS, symbolMeta } from "@/lib/symbols";
import { generateSignalsFor } from "@/lib/strategy";
import type { MarketSymbol, Signal, SymbolCategory } from "@/lib/types";

const CATS: { id: SymbolCategory | "all"; key: string }[] = [
  { id: "all", key: "all" },
  { id: "metals", key: "cat_metals" },
  { id: "fx", key: "cat_fx" },
  { id: "crypto", key: "cat_crypto" },
  { id: "indices", key: "cat_indices" },
  { id: "energy", key: "cat_energy" },
];

const SIGNAL_REFRESH_MS = 90_000;

export default function MarketsScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode } = useTradingMode();
  const { watchlist } = useWatchlist();
  const { alerts } = useAlerts();
  const router = useRouter();
  const [cat, setCat] = useState<SymbolCategory | "all">("all");

  // Live quotes from unified global context — updated every 5s across all screens
  const { quotes, isLoaded: quotesLoaded, lastUpdated: quotesUpdatedAt } = useLivePrices();

  // Top signals (generated once, refresh periodically)
  const [topSignals, setTopSignals] = useState<Signal[]>([]);

  const loadTopSignals = useCallback(async () => {
    try {
      const results = await Promise.allSettled(
        ALL_SYMBOLS.slice(0, 8).map(async (sym) => {
          const data = await fetchCandles(sym, "H1");
          const deep = analyzeDeep({ symbol: sym, tf: "H1", mode, candles: data.candles });
          return buildSignalFromDeep({ symbol: sym, tf: "H1", mode, deep });
        })
      );
      const sigs = results
        .filter((r): r is PromiseFulfilledResult<Signal> => r.status === "fulfilled")
        .map((r) => r.value)
        .sort((a, b) => {
          const rank = (s: Signal) => ["BUY", "SELL"].includes(s.state) ? 0 : 1;
          return rank(a) - rank(b) || b.confidence - a.confidence;
        });
      if (sigs.length > 0) setTopSignals(sigs);
    } catch {
      // fallback to fast sync method
      const fallback = generateSignalsFor(ALL_SYMBOLS, "H1", mode).slice(0, 5);
      setTopSignals(fallback);
    }
  }, [mode]);

  useEffect(() => {
    loadTopSignals();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setInterval(loadTopSignals, SIGNAL_REFRESH_MS);
    return () => clearInterval(t);
  }, [loadTopSignals]);

  // Build movers from live quotes — top 6 by abs(changePct)
  const movers = useMemo(() => {
    if (quotes.size === 0) return [];
    return ALL_SYMBOLS
      .map((s) => {
        const q = quotes.get(s);
        return { s, change: q?.changePct ?? 0, last: q?.price ?? 0 };
      })
      .filter((m) => m.last > 0)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
      .slice(0, 6);
  }, [quotes]);

  const filteredWatch = useMemo(() => {
    if (cat === "all") return watchlist;
    return watchlist.filter((s) => symbolMeta(s).category === cat);
  }, [watchlist, cat]);

  const sessions = sessionStatus();
  const top = topSignals[0];
  const W = Dimensions.get("window").width;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{
        paddingHorizontal: 16, paddingVertical: 10,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center", justifyContent: "space-between",
      }}>
        <View>
          <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{t("appName")}</Text>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>
            {t("markets_hero_title")}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {/* Live dot */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: quotesLoaded ? c.bullish : c.mutedForeground }} />
            <Text style={{ color: c.mutedForeground, fontSize: 9 }}>
              {quotesLoaded ? "LIVE" : "Loading..."}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push("/(tabs)/alerts")}
            style={{
              width: 38, height: 38, borderRadius: 12,
              backgroundColor: c.card, borderWidth: 1, borderColor: c.border,
              alignItems: "center", justifyContent: "center",
            }}
          >
            <Feather name="bell" size={18} color={c.foreground} />
            {alerts.filter((a) => a.active).length > 0 ? (
              <View style={{
                position: "absolute", top: -2, right: -2,
                backgroundColor: c.primary,
                width: 16, height: 16, borderRadius: 8,
                alignItems: "center", justifyContent: "center",
              }}>
                <Text style={{ color: c.primaryForeground, fontSize: 9, fontFamily: "Inter_700Bold" }}>
                  {alerts.filter((a) => a.active).length}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Hero top signal */}
        {top && (
          <Pressable
            onPress={() => router.push(`/signal/${encodeURIComponent(top.id)}`)}
            style={{ paddingHorizontal: 16, marginBottom: 16 }}
          >
            <Card padding={16} style={{ borderColor: c.primary + "55" }}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center" }}>
                <ConfidenceRing value={top.confidence} size={64} stroke={6} />
                <View style={{ flex: 1, marginHorizontal: 14 }}>
                  <View style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center", gap: 8, marginBottom: 4,
                  }}>
                    <SignalBadge state={top.state} />
                    <Text style={{ color: c.mutedForeground, fontSize: 11 }}>
                      {top.timeframe} • {top.mode}
                    </Text>
                  </View>
                  <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>
                    {top.symbol}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                    <Text style={{ color: c.mutedForeground, fontSize: 11 }}>
                      {t("entry")} {formatPrice(top.symbol, quotes.get(top.symbol)?.price ?? top.entry)}
                    </Text>
                    <Text style={{ color: c.primary, fontSize: 11, fontWeight: "700" }}>
                      R/R 1:{top.rr.toFixed(1)}
                    </Text>
                  </View>
                </View>
                {(() => {
                  const q = quotes.get(top.symbol);
                  return (
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      {q && (
                        <>
                          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                            {formatPrice(top.symbol, q.price)}
                          </Text>
                          <Text style={{ color: q.changePct >= 0 ? c.bullish : c.bearish, fontSize: 11, fontWeight: "700" }}>
                            {q.changePct >= 0 ? "+" : ""}{q.changePct.toFixed(2)}%
                          </Text>
                        </>
                      )}
                    </View>
                  );
                })()}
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
                      <View style={{
                        width: 8, height: 8, borderRadius: 4,
                        backgroundColor: open ? c.bullish : c.mutedForeground,
                        marginBottom: 4,
                      }} />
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

        {/* Top signals carousel */}
        <Section
          title={t("markets_top_signals")}
          action={{ label: t("all"), onPress: () => router.push("/(tabs)/signals") }}
        >
          {topSignals.length === 0 ? (
            <View style={{ paddingHorizontal: 16, paddingVertical: 16, alignItems: "center" }}>
              <ActivityIndicator color={c.primary} />
            </View>
          ) : (
            <ScrollView
              horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 12, gap: 10, flexDirection: isRTL ? "row-reverse" : "row" }}
            >
              {topSignals.slice(0, 5).map((s) => {
                const q = quotes.get(s.symbol);
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => router.push(`/signal/${encodeURIComponent(s.id)}`)}
                    style={{ width: W * 0.65 }}
                  >
                    <Card padding={12}>
                      <View style={{
                        flexDirection: isRTL ? "row-reverse" : "row",
                        alignItems: "center", justifyContent: "space-between", marginBottom: 6,
                      }}>
                        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{s.symbol}</Text>
                        <SignalBadge state={s.state} />
                      </View>
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
                        <View>
                          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
                            {s.timeframe} · {t("rr")} 1:{s.rr.toFixed(1)}
                          </Text>
                          <Text style={{ color: c.foreground, fontSize: 12, marginTop: 2, fontFamily: "Inter_500Medium" }}>
                            {t("entry")}: {formatPrice(s.symbol, q?.price ?? s.entry)}
                          </Text>
                          {q && (
                            <Text style={{ color: q.changePct >= 0 ? c.bullish : c.bearish, fontSize: 10, marginTop: 1, fontWeight: "700" }}>
                              {q.changePct >= 0 ? "+" : ""}{q.changePct.toFixed(2)}%
                            </Text>
                          )}
                        </View>
                        <ConfidenceRing value={s.confidence} size={42} stroke={4} />
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </Section>

        {/* Top movers — real data */}
        <Section title={t("markets_movers")}>
          {movers.length === 0 ? (
            <View style={{ paddingHorizontal: 16, paddingVertical: 20, alignItems: "center" }}>
              <ActivityIndicator color={c.primary} />
              <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 8 }}>Loading live prices...</Text>
            </View>
          ) : (
            <ScrollView
              horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 12, gap: 8, flexDirection: isRTL ? "row-reverse" : "row" }}
            >
              {movers.map((m) => (
                <Pressable
                  key={m.s}
                  onPress={() => router.push({ pathname: "/(tabs)/chart", params: { symbol: m.s } })}
                  style={{ width: 140 }}
                >
                  <Card padding={10} style={{ borderLeftWidth: 3, borderLeftColor: m.change >= 0 ? c.bullish : c.bearish }}>
                    <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{m.s}</Text>
                    <Text style={{ color: c.foreground, fontSize: 12, marginTop: 4, fontFamily: "Inter_600SemiBold" }}>
                      {formatPrice(m.s, m.last)}
                    </Text>
                    <Text style={{
                      color: m.change >= 0 ? c.bullish : c.bearish,
                      fontSize: 11, fontFamily: "Inter_700Bold", marginTop: 2,
                    }}>
                      {m.change >= 0 ? "+" : ""}{m.change.toFixed(2)}%
                    </Text>
                  </Card>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Section>

        {/* Market Heatmap */}
        <Section title={t("heatmap_title")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Heatmap onSelectSymbol={(s) => router.push({ pathname: "/(tabs)/chart", params: { symbol: s } })} />
          </View>
        </Section>

        {/* Watchlist */}
        <Section title={t("markets_watchlist")}>
          <ScrollView
            horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 6, marginBottom: 6, flexDirection: isRTL ? "row-reverse" : "row" }}
          >
            {CATS.map((cc) => {
              const active = cat === cc.id;
              return (
                <Pressable
                  key={cc.id}
                  onPress={() => setCat(cc.id as any)}
                  style={{
                    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
                    backgroundColor: active ? c.primary : c.card,
                    borderWidth: 1, borderColor: active ? c.primary : c.border,
                  }}
                >
                  <Text style={{ color: active ? c.primaryForeground : c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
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
                filteredWatch.map((s, i) => {
                  const q = quotes.get(s);
                  return (
                    <View key={s} style={{ borderBottomWidth: i === filteredWatch.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
                      <WatchlistItem
                        symbol={s as MarketSymbol}
                        livePrice={q?.price}
                        liveChangePct={q?.changePct}
                        onPress={() => router.push({ pathname: "/(tabs)/chart", params: { symbol: s } })}
                      />
                    </View>
                  );
                })
              )}
            </Card>
            <Text style={{ color: c.mutedForeground, fontSize: 10, textAlign: "center", marginTop: 8 }}>
              {quotesUpdatedAt ? `${t("last_update")}: ${new Date(quotesUpdatedAt).toLocaleTimeString(undefined, { hour12: false })}` : t("chart_analyzing") + "..."}
            </Text>
          </View>
        </Section>

        {/* Multi-Symbol Comparison */}
        <Section title={t("multi_comparison") ?? "Multi-Symbol Comparison"}>
          <View style={{ paddingHorizontal: 16 }}>
            <MultiSymbolComparison />
          </View>
        </Section>

        {/* News Feed */}
        <Section title={t("news_feed") ?? "Market News"}>
          <View style={{ paddingHorizontal: 16 }}>
            <NewsFeed />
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

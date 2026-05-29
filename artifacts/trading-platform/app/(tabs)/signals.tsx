import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, FlatList, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { ConfidenceRing } from "@/components/ConfidenceRing";
import { SignalBadge } from "@/components/SignalBadge";
import { Sparkline } from "@/components/Sparkline";
import { TimeframeBar } from "@/components/TimeframeBar";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { fetchCandles, fetchQuotes, type QuotePayload } from "@/lib/dataProviders";
import { analyzeDeep, buildSignalFromDeep } from "@/lib/analysisEngine";
import { ALL_SYMBOLS } from "@/lib/symbols";
import { formatPrice, formatPercent } from "@/lib/format";
import type { Direction, MarketSymbol, Signal, Timeframe } from "@/lib/types";

const FILTERS: { key: "ALL" | Direction; label: string }[] = [
  { key: "ALL", label: "all" },
  { key: "BUY", label: "BUY" },
  { key: "SELL", label: "SELL" },
];

const CONF_LEVELS = [0, 40, 60, 75];
const REFRESH_MS = 60_000;

// Cache: symbol+tf+mode → signal
const signalCache = new Map<string, { sig: Signal; at: number }>();

export default function SignalsScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const router = useRouter();
  const [tf, setTf] = useState<Timeframe>("H1");
  const [dir, setDir] = useState<"ALL" | Direction>("ALL");
  const [minConf, setMinConf] = useState(0);

  const [signals, setSignals] = useState<Signal[]>([]);
  const [quotes, setQuotes] = useState<Map<string, QuotePayload>>(new Map());
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<number | null>(null);
  const loadingRef = useRef(false);

  const loadSignals = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);

    const now = Date.now();
    const cacheKey = `${tf}:${mode}`;
    const TTL = 45_000;

    try {
      const results = await Promise.allSettled(
        ALL_SYMBOLS.map(async (sym): Promise<Signal> => {
          const key = `${sym}:${tf}:${mode}`;
          const hit = signalCache.get(key);
          if (hit && now - hit.at < TTL) return hit.sig;

          const data = await fetchCandles(sym, tf);
          const deep = analyzeDeep({ symbol: sym, tf, mode, candles: data.candles });
          const sig = buildSignalFromDeep({ symbol: sym, tf, mode, deep });
          signalCache.set(key, { sig, at: now });
          return sig;
        })
      );

      const sigs = results
        .filter((r): r is PromiseFulfilledResult<Signal> => r.status === "fulfilled")
        .map((r) => r.value)
        .sort((a, b) => {
          const stateOrder = (s: Signal) =>
            ["BUY", "SELL"].includes(s.state) ? 0 :
            ["PENDING_BUY", "PENDING_SELL"].includes(s.state) ? 1 :
            s.state === "HIGH_RISK" ? 2 : 3;
          const so = stateOrder(a) - stateOrder(b);
          return so !== 0 ? so : b.confidence - a.confidence;
        });
      setSignals(sigs);
      setLastRefresh(Date.now());
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  }, [tf, mode]);

  const loadQuotes = useCallback(async () => {
    const q = await fetchQuotes(ALL_SYMBOLS);
    if (q.size > 0) setQuotes(q);
  }, []);

  useEffect(() => {
    setSignals([]);
    setLoading(true);
    loadSignals();
    loadQuotes();
  }, [tf, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t1 = setInterval(loadSignals, REFRESH_MS);
    const t2 = setInterval(loadQuotes, 15_000);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [loadSignals, loadQuotes]);

  const filtered = useMemo(() => {
    return signals.filter((s) => {
      if (dir !== "ALL" && s.direction !== dir) return false;
      if (s.confidence < minConf) return false;
      return true;
    });
  }, [signals, dir, minConf]);

  const activeCount = useMemo(() =>
    signals.filter((s) => ["BUY", "SELL"].includes(s.state)).length, [signals]
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {/* Header */}
      <View style={{
        paddingHorizontal: 16, paddingVertical: 10,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center", justifyContent: "space-between",
      }}>
        <View>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>
            {t("tab_signals")}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
            {loading
              ? t("chart_analyzing")
              : `${filtered.length} ${t("all").toLowerCase()} · ${activeCount} ${t("buy")}/${t("sell")}`}
          </Text>
        </View>
        <Pressable
          onPress={() => { loadSignals(); loadQuotes(); }}
          disabled={loading}
          style={{
            width: 36, height: 36, borderRadius: 10,
            backgroundColor: c.card, borderWidth: 1, borderColor: c.border,
            alignItems: "center", justifyContent: "center",
          }}
        >
          {loading
            ? <ActivityIndicator size="small" color={c.primary} />
            : <Feather name="refresh-cw" size={14} color={c.foreground} />}
        </Pressable>
      </View>

      {/* Last refresh */}
      {lastRefresh && (
        <Text style={{ color: c.mutedForeground, fontSize: 9, paddingHorizontal: 16, marginBottom: 4 }}>
          {t("an_last")}: {new Date(lastRefresh).toLocaleTimeString(undefined, { hour12: false })}
        </Text>
      )}

      <View style={{ paddingVertical: 4 }}>
        <TimeframeBar value={tf} onChange={setTf} />
      </View>
      <View style={{ paddingVertical: 4 }}>
        <ModeSwitcher value={mode} onChange={setMode} />
      </View>

      {/* Direction + confidence filters */}
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 16, paddingVertical: 6, gap: 8,
          flexDirection: isRTL ? "row-reverse" : "row",
        }}
      >
        {FILTERS.map((f) => {
          const active = dir === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setDir(f.key)}
              style={{
                paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
                backgroundColor: active ? c.primary : c.card,
                borderWidth: 1, borderColor: active ? c.primary : c.border,
              }}
            >
              <Text style={{ color: active ? c.primaryForeground : c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                {f.label === "all" ? t("all") : f.label}
              </Text>
            </Pressable>
          );
        })}
        <View style={{ width: 8 }} />
        {CONF_LEVELS.map((v) => {
          const active = minConf === v;
          return (
            <Pressable
              key={v}
              onPress={() => setMinConf(v)}
              style={{
                paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
                backgroundColor: active ? c.foreground : c.card,
                borderWidth: 1, borderColor: active ? c.foreground : c.border,
              }}
            >
              <Text style={{ color: active ? c.background : c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                {v === 0 ? t("all") : `≥${v}%`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && signals.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <ActivityIndicator size="large" color={c.primary} />
          <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{t("chart_analyzing")}...</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Loading real market data</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(s) => s.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 10 }}
          ListEmptyComponent={
            <View style={{ alignItems: "center", paddingVertical: 60 }}>
              <Feather name="activity" size={32} color={c.mutedForeground} />
              <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 12 }}>
                {t("signals_no_results")}
              </Text>
            </View>
          }
          renderItem={({ item: s }) => {
            const q = quotes.get(s.symbol);
            const livePrice = q?.price;
            const change = q?.changePct ?? 0;
            const priceColor = change >= 0 ? c.bullish : c.bearish;
            const stateColor =
              s.state === "BUY" ? c.bullish :
              s.state === "SELL" ? c.bearish :
              s.state === "HIGH_RISK" ? "#F59E0B" :
              ["PENDING_BUY", "PENDING_SELL"].includes(s.state) ? c.primary :
              c.mutedForeground;

            return (
              <Pressable onPress={() => router.push(`/signal/${encodeURIComponent(s.id)}`)}>
                <Card padding={12} style={{ borderLeftWidth: 3, borderLeftColor: stateColor }}>
                  {/* Row 1: Symbol + TF + state + ring */}
                  <View style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center", justifyContent: "space-between", marginBottom: 8,
                  }}>
                    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15 }}>
                        {s.symbol}
                      </Text>
                      <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{s.timeframe}</Text>
                      <SignalBadge state={s.state} />
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      {livePrice && (
                        <View style={{ alignItems: "flex-end" }}>
                          <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
                            {formatPrice(s.symbol, livePrice)}
                          </Text>
                          <Text style={{ color: priceColor, fontSize: 10, fontWeight: "700" }}>
                            {change >= 0 ? "+" : ""}{change.toFixed(2)}%
                          </Text>
                        </View>
                      )}
                      <ConfidenceRing value={s.confidence} size={42} stroke={4} />
                    </View>
                  </View>

                  {/* Row 2: Levels + sparkline */}
                  <View style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center", justifyContent: "space-between",
                  }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 14 }}>
                        <View>
                          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("entry")}</Text>
                          <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                            {formatPrice(s.symbol, livePrice ?? s.entry)}
                          </Text>
                        </View>
                        <View>
                          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("sl")}</Text>
                          <Text style={{ color: c.bearish, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                            {formatPrice(s.symbol, s.sl)}
                          </Text>
                        </View>
                        <View>
                          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("tp1")}</Text>
                          <Text style={{ color: c.bullish, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                            {formatPrice(s.symbol, s.tp1)}
                          </Text>
                        </View>
                        <View>
                          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("rr")}</Text>
                          <Text style={{ color: c.primary, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                            1:{s.rr.toFixed(1)}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <Sparkline
                      values={s.factorScores.map((f) => f.score + 3)}
                      width={56}
                      height={28}
                      positive={s.direction === "BUY"}
                    />
                  </View>

                  {/* Source badge */}
                  {q?.source && (
                    <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: q.source === "instaforex" ? c.bullish : c.mutedForeground }} />
                      <Text style={{ color: c.mutedForeground, fontSize: 9 }}>
                        {q.source.toUpperCase()} · {q.spread ? `spread: ${q.spread.toFixed(1)}` : ""}
                      </Text>
                    </View>
                  )}
                </Card>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

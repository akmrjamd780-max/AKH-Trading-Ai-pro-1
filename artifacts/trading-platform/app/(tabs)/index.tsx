import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, ScrollView, Pressable, Dimensions, ActivityIndicator,
  Animated, StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { SignalBadge } from "@/components/SignalBadge";
import { Sparkline } from "@/components/Sparkline";
import { TopBar } from "@/components/TopBar";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { fetchCandles } from "@/lib/dataProviders";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { analyzeDeep, buildSignalFromDeep } from "@/lib/analysisEngine";
import { formatPrice, formatPercent } from "@/lib/format";
import { ALL_SYMBOLS, symbolMeta } from "@/lib/symbols";
import { generateSignalsFor } from "@/lib/strategy";
import { MOCK_NEWS } from "@/app/(tabs)/news";
import type { MarketSymbol, Signal, Timeframe, TradingMode } from "@/lib/types";

const TF_OPTIONS: Timeframe[] = ["M5", "M15", "M30", "H1", "H4", "D1", "W1"];
const MODE_OPTIONS: { id: TradingMode; ar: string; en: string }[] = [
  { id: "Scalp Fast", ar: "سكالبينج سريع", en: "Scalp Fast" },
  { id: "Balanced", ar: "متوازن", en: "Balanced" },
  { id: "Institutional", ar: "مؤسسي", en: "Institutional" },
  { id: "Swing", ar: "سوينج", en: "Swing" },
  { id: "Day", ar: "يومي", en: "Day" },
  { id: "Medium", ar: "متوسط", en: "Medium" },
  { id: "Long", ar: "طويل", en: "Long" },
];

const SIGNAL_REFRESH_MS = 90_000;

function getSessionStatus(useLocal: boolean): { name: string; nameAr: string; start: number; end: number; open: boolean; time: string }[] {
  const now = new Date();
  const utcH = now.getUTCHours() + now.getUTCMinutes() / 60;
  const localH = now.getHours() + now.getMinutes() / 60;
  const h = useLocal ? localH : utcH;

  const sessions = [
    { name: "Sydney", nameAr: "سيدني", start: 22, end: 7 },
    { name: "Tokyo", nameAr: "طوكيو", start: 0, end: 9 },
    { name: "London", nameAr: "لندن", start: 8, end: 17 },
    { name: "New York", nameAr: "نيويورك", start: 13, end: 22 },
  ];

  return sessions.map((s) => {
    const open = s.start > s.end
      ? h >= s.start || h < s.end
      : h >= s.start && h < s.end;
    const fmt = (v: number) => `${Math.floor(v).toString().padStart(2, "0")}:00`;
    return {
      ...s,
      open,
      time: `${fmt(s.start)}–${fmt(s.end)}`,
    };
  });
}

function SignalPulse({ signal, size = 14 }: { signal: Signal | null; size?: number }) {
  const c = useColors();
  const anim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!signal || !["BUY", "SELL"].includes(signal.state)) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [signal?.state]);

  if (!signal) {
    return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.mutedForeground + "40" }} />;
  }

  const fillPct = signal.confidence / 100;
  const color = signal.state === "BUY" ? c.bullish
    : signal.state === "SELL" ? c.bearish
    : c.mutedForeground;

  return (
    <Animated.View style={{ opacity: ["BUY", "SELL"].includes(signal.state) ? anim : 1 }}>
      <View style={{
        width: size, height: size, borderRadius: size / 2,
        backgroundColor: color + "30",
        alignItems: "center", justifyContent: "center",
        borderWidth: 1.5, borderColor: color,
      }}>
        <View style={{
          width: size * fillPct, height: size * fillPct,
          borderRadius: size / 2,
          backgroundColor: color,
        }} />
      </View>
    </Animated.View>
  );
}

export default function HomeScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const { watchlist } = useWatchlist();
  const router = useRouter();
  const { quotes, isLoaded: quotesLoaded } = useLivePrices();

  const W = Dimensions.get("window").width;
  const cardW = (W - 16 * 2 - 8) / 2;

  const [tf, setTf] = useState<Timeframe>("H1");
  const [showTfDropdown, setShowTfDropdown] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const [useLocalTime, setUseLocalTime] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Animated ticker
  const tickerAnim = useRef(new Animated.Value(W)).current;
  const tickerLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const startTicker = () => {
      tickerAnim.setValue(W - 68);
      const anim = Animated.timing(tickerAnim, {
        toValue: -1200,
        duration: 28000,
        useNativeDriver: true,
      });
      tickerLoopRef.current = anim;
      anim.start(({ finished }) => { if (finished) startTicker(); });
    };
    startTicker();
    return () => { tickerLoopRef.current?.stop(); };
  }, []);

  const [symbolSignals, setSymbolSignals] = useState<Map<MarketSymbol, Signal>>(new Map());
  const [sparklines, setSparklines] = useState<Map<MarketSymbol, number[]>>(new Map());
  const [loading, setLoading] = useState(true);

  const loadSignals = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled(
        ALL_SYMBOLS.map(async (sym) => {
          const data = await fetchCandles(sym, tf);
          const deep = analyzeDeep({ symbol: sym, tf, mode, candles: data.candles });
          const sig = buildSignalFromDeep({ symbol: sym, tf, mode, deep });
          const sparkline = data.candles.slice(-20).map((c) => c.close);
          return { sym, sig, sparkline };
        })
      );
      const map = new Map<MarketSymbol, Signal>();
      const spark = new Map<MarketSymbol, number[]>();
      results.forEach((r) => {
        if (r.status === "fulfilled") {
          map.set(r.value.sym, r.value.sig);
          if (r.value.sparkline.length > 1) spark.set(r.value.sym, r.value.sparkline);
        }
      });
      if (map.size === 0) {
        const fallback = generateSignalsFor(ALL_SYMBOLS, tf, mode);
        fallback.forEach((s) => map.set(s.symbol as MarketSymbol, s));
      }
      setSymbolSignals(map);
      setSparklines(spark);
    } catch {
      const fallback = generateSignalsFor(ALL_SYMBOLS, tf, mode);
      const map = new Map<MarketSymbol, Signal>();
      fallback.forEach((s) => map.set(s.symbol as MarketSymbol, s));
      setSymbolSignals(map);
    } finally {
      setLoading(false);
    }
  }, [tf, mode]);

  useEffect(() => { loadSignals(); }, [tf, mode]);

  useEffect(() => {
    const timer = setInterval(loadSignals, SIGNAL_REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadSignals]);

  const sessions = useMemo(() => getSessionStatus(useLocalTime), [useLocalTime]);

  const displaySymbols = useMemo(() => {
    const src = watchlist.length > 0 ? watchlist : ALL_SYMBOLS;
    if (!searchQuery.trim()) return src;
    return src.filter((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [watchlist, searchQuery]);

  const currentModeName = useMemo(() => {
    const found = MODE_OPTIONS.find((m) => m.id === mode);
    return found ? (language === "ar" ? found.ar : found.en) : mode;
  }, [mode, language]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar
        showSearch
        onSearch={(q) => setSearchQuery(q)}
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Dropdowns Row */}
        <View style={[styles.dropdownRow, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: c.border }]}>
          <View style={{ flex: 1 }}>
            <Pressable
              onPress={() => { setShowTfDropdown((v) => !v); setShowModeDropdown(false); }}
              style={[styles.dropdown, { backgroundColor: c.card, borderColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
            >
              <Feather name="clock" size={13} color={c.primary} />
              <Text style={[styles.dropdownValue, { color: c.foreground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                {tf}
              </Text>
              <Feather name={showTfDropdown ? "chevron-up" : "chevron-down"} size={13} color={c.mutedForeground} style={{ marginLeft: "auto" }} />
            </Pressable>
            {showTfDropdown && (
              <View style={[styles.dropdownMenu, { backgroundColor: c.card, borderColor: c.border }]}>
                {TF_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt}
                    onPress={() => { setTf(opt); setShowTfDropdown(false); }}
                    style={[styles.dropdownItem, { backgroundColor: tf === opt ? c.primary + "18" : "transparent" }]}
                  >
                    <Text style={[styles.dropdownItemText, { color: tf === opt ? c.primary : c.foreground, fontFamily: "Inter_600SemiBold" }]}>{opt}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={{ flex: 1 }}>
            <Pressable
              onPress={() => { setShowModeDropdown((v) => !v); setShowTfDropdown(false); }}
              style={[styles.dropdown, { backgroundColor: c.card, borderColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
            >
              <Feather name="zap" size={13} color={c.primary} />
              <Text style={[styles.dropdownValue, { color: c.foreground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]} numberOfLines={1}>
                {currentModeName}
              </Text>
              <Feather name={showModeDropdown ? "chevron-up" : "chevron-down"} size={13} color={c.mutedForeground} style={{ marginLeft: "auto" }} />
            </Pressable>
            {showModeDropdown && (
              <View style={[styles.dropdownMenu, { backgroundColor: c.card, borderColor: c.border, right: 0, left: undefined }]}>
                {MODE_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => { setMode(opt.id); setShowModeDropdown(false); }}
                    style={[styles.dropdownItem, { backgroundColor: mode === opt.id ? c.primary + "18" : "transparent" }]}
                  >
                    <Text style={[styles.dropdownItemText, { color: mode === opt.id ? c.primary : c.foreground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
                      {language === "ar" ? opt.ar : opt.en}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Trading Sessions Strip */}
        <View style={[styles.sessionsContainer, { backgroundColor: c.card, borderBottomColor: c.border }]}>
          <View style={[styles.sessionsHeader, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <Text style={[styles.sessionsTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
              {language === "ar" ? "جلسات التداول" : "Trading Sessions"}
            </Text>
            <Pressable
              onPress={() => setUseLocalTime((v) => !v)}
              style={[styles.timeToggle, { backgroundColor: c.primary + "18", borderColor: c.primary + "40" }]}
            >
              <Feather name="globe" size={11} color={c.primary} />
              <Text style={[styles.timeToggleText, { color: c.primary, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                {useLocalTime ? (language === "ar" ? "محلي" : "Local") : "UTC"}
              </Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 12, flexDirection: isRTL ? "row-reverse" : "row" }}>
            {sessions.map((s) => (
              <View key={s.name} style={[styles.sessionCard, { backgroundColor: s.open ? c.bullish + "14" : c.muted, borderColor: s.open ? c.bullish + "40" : c.border }]}>
                <View style={[styles.sessionDot, { backgroundColor: s.open ? c.bullish : c.mutedForeground }]} />
                <Text style={[styles.sessionName, { color: c.foreground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                  {isRTL ? s.nameAr : s.name}
                </Text>
                <Text style={[styles.sessionTime, { color: c.mutedForeground }]}>
                  {s.time}
                </Text>
                <Text style={[styles.sessionStatus, { color: s.open ? c.bullish : c.mutedForeground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                  {s.open ? (language === "ar" ? "مفتوحة" : "Open") : (language === "ar" ? "مغلقة" : "Closed")}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* News Ticker — animated marquee */}
        <Pressable
          onPress={() => router.push("/(tabs)/news" as never)}
          style={[styles.tickerContainer, { backgroundColor: c.card, borderBottomColor: c.border }]}
        >
          <View style={[styles.tickerLabel, { backgroundColor: c.bearish, flexDirection: "row" }]}>
            <Feather name="radio" size={10} color="#fff" />
            <Text style={[styles.tickerLabelText, { color: "#fff" }]}>
              {language === "ar" ? "أخبار" : "NEWS"}
            </Text>
          </View>
          <View style={{ flex: 1, overflow: "hidden" }}>
            <Animated.View style={{ flexDirection: "row", transform: [{ translateX: tickerAnim }] }}>
              {[...MOCK_NEWS, ...MOCK_NEWS].map((item, i) => (
                <View key={`${item.id}-${i}`} style={[styles.tickerItem, { flexDirection: "row" }]}>
                  <Text
                    style={[styles.tickerText, { color: c.foreground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}
                    numberOfLines={1}
                  >
                    {language === "ar" ? item.titleAr : item.titleEn}
                  </Text>
                  {item.symbol && (
                    <Text style={[styles.tickerSymbol, { color: c.primary }]}>{item.symbol}</Text>
                  )}
                  <View style={[styles.tickerDivider, { backgroundColor: c.border }]} />
                </View>
              ))}
            </Animated.View>
          </View>
          <View style={{ paddingRight: 8 }}>
            <Feather name="chevron-right" size={12} color={c.mutedForeground} />
          </View>
        </Pressable>

        {/* Symbol Grid */}
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <View style={[styles.gridHeader, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <Text style={[styles.gridTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
              {language === "ar" ? "الرموز والإشارات" : "Symbols & Signals"}
            </Text>
            {loading && <ActivityIndicator color={c.primary} size="small" />}
            {!loading && (
              <Pressable onPress={loadSignals} style={({ pressed }) => [styles.refreshBtn, { opacity: pressed ? 0.6 : 1 }]}>
                <Feather name="refresh-cw" size={14} color={c.mutedForeground} />
              </Pressable>
            )}
          </View>

          {displaySymbols.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={[styles.emptyText, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
                {language === "ar" ? "لا توجد رموز مطابقة" : "No matching symbols"}
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {displaySymbols.map((sym) => {
                const q = quotes.get(sym as MarketSymbol);
                const sig = symbolSignals.get(sym as MarketSymbol);
                const meta = symbolMeta(sym as MarketSymbol);
                const livePrice = q?.price ?? meta.basePrice;
                const changePct = q?.changePct ?? 0;
                const isLive = !!q;
                const sparklineVals = sparklines.get(sym as MarketSymbol) ?? [];

                return (
                  <Pressable
                    key={sym}
                    onPress={() => router.push({ pathname: "/(tabs)/chart", params: { symbol: sym } })}
                    style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1, width: cardW }]}
                  >
                    <Card
                      padding={11}
                      style={{
                        borderWidth: 1,
                        borderColor: sig && sig.state === "BUY"
                          ? c.bullish + "50"
                          : sig && sig.state === "SELL"
                          ? c.bearish + "50"
                          : c.border,
                      }}
                    >
                      {/* Row 1: symbol + pulse/category */}
                      <View style={[styles.cardHeader, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.symbolName, { color: c.foreground, fontFamily: "Inter_700Bold" }]} numberOfLines={1}>
                            {sym}
                          </Text>
                          <Text style={[styles.categoryText, { color: c.mutedForeground, marginTop: 1 }]}>
                            {meta.category.toUpperCase()}
                          </Text>
                        </View>
                        <SignalPulse signal={sig ?? null} size={15} />
                      </View>

                      {/* Live price row — always visible */}
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 5, marginTop: 6 }}>
                        <View style={{
                          width: 6, height: 6, borderRadius: 3,
                          backgroundColor: isLive ? c.bullish : c.mutedForeground,
                        }} />
                        <Text style={[styles.priceInline, { color: c.foreground, fontFamily: "Inter_700Bold" }]} numberOfLines={1}>
                          {formatPrice(sym as MarketSymbol, livePrice)}
                        </Text>
                        {changePct !== 0 && (
                          <Text style={[styles.changeInline, { color: changePct >= 0 ? c.bullish : c.bearish }]}>
                            {changePct >= 0 ? "▲" : "▼"}{Math.abs(changePct).toFixed(2)}%
                          </Text>
                        )}
                      </View>

                      {/* Sparkline mini chart */}
                      {sparklineVals.length > 1 && (
                        <View style={{ marginTop: 5, marginHorizontal: -4, overflow: "hidden", borderRadius: 4 }}>
                          <Sparkline
                            values={sparklineVals}
                            width={cardW - 14}
                            height={28}
                            fill
                            strokeWidth={1.5}
                          />
                        </View>
                      )}

                      {/* Signal badge */}
                      {sig && (
                        <View style={[{ marginTop: 5, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6 }]}>
                          <SignalBadge state={sig.state} />
                          {sig.confidence > 0 && (
                            <Text style={[styles.confText, { color: c.mutedForeground }]}>
                              {sig.confidence}%
                            </Text>
                          )}
                        </View>
                      )}

                      {/* Signal levels */}
                      {sig && ["BUY", "SELL"].includes(sig.state) && (
                        <View style={[styles.levelsContainer, { borderTopColor: c.border }]}>
                          <LevelRow label={language === "ar" ? "دخول" : "Entry"} value={formatPrice(sym as MarketSymbol, sig.entry)} color={c.foreground} isRTL={isRTL} />
                          <LevelRow label={isRTL ? "وقف" : "SL"} value={formatPrice(sym as MarketSymbol, sig.sl)} color={c.bearish} isRTL={isRTL} />
                          <LevelRow label="TP1" value={formatPrice(sym as MarketSymbol, sig.tp1)} color={c.bullish} isRTL={isRTL} />
                          {sig.tp2 > 0 && <LevelRow label="TP2" value={formatPrice(sym as MarketSymbol, sig.tp2)} color={c.bullish} isRTL={isRTL} />}
                          {sig.tp3 > 0 && <LevelRow label="TP3" value={formatPrice(sym as MarketSymbol, sig.tp3)} color={c.bullish} isRTL={isRTL} />}
                        </View>
                      )}
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Overlay for dropdowns */}
      {(showTfDropdown || showModeDropdown) && (
        <Pressable
          style={[StyleSheet.absoluteFill, { zIndex: 90 }]}
          onPress={() => { setShowTfDropdown(false); setShowModeDropdown(false); }}
        />
      )}
    </SafeAreaView>
  );
}

function LevelRow({ label, value, color, isRTL }: { label: string; value: string; color: string; isRTL: boolean }) {
  return (
    <View style={[styles.levelRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <Text style={[styles.levelLabel, { color: "#94A3B8" }]}>{label}</Text>
      <Text style={[styles.levelValue, { color, fontFamily: "Inter_600SemiBold" }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dropdownRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 100,
  },
  dropdown: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    gap: 5,
  },
  dropdownValue: {
    fontSize: 12,
    flex: 1,
  },
  dropdownMenu: {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    marginTop: 4,
    borderRadius: 10,
    borderWidth: 1,
    zIndex: 200,
    elevation: 10,
    overflow: "hidden",
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownItemText: {
    fontSize: 13,
  },
  sessionsContainer: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  sessionsHeader: {
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sessionsTitle: {
    fontSize: 14,
  },
  timeToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  timeToggleText: {
    fontSize: 11,
  },
  sessionCard: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    gap: 3,
    minWidth: 90,
  },
  sessionDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  sessionName: {
    fontSize: 12,
    textAlign: "center",
  },
  sessionTime: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  sessionStatus: {
    fontSize: 10,
  },
  tickerContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    height: 40,
    overflow: "hidden",
  },
  tickerLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    height: "100%",
  },
  tickerLabelText: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
  },
  tickerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  tickerDivider: {
    width: 1,
    height: 14,
    marginRight: 8,
  },
  tickerText: {
    fontSize: 12,
    maxWidth: 200,
  },
  tickerSymbol: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
  },
  gridHeader: {
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  gridTitle: {
    fontSize: 16,
  },
  refreshBtn: {
    padding: 4,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
  },
  cardHeader: {
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 5,
  },
  symbolName: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  categoryText: {
    fontSize: 8,
    fontFamily: "Inter_500Medium",
    letterSpacing: 0.5,
  },
  priceInline: {
    fontSize: 12,
  },
  changeInline: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
  },
  priceRow: {
    justifyContent: "space-between",
    alignItems: "center",
  },
  priceText: {
    fontSize: 13,
  },
  changeText: {
    fontSize: 11,
  },
  confText: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
  },
  levelsContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  levelRow: {
    justifyContent: "space-between",
    alignItems: "center",
  },
  levelLabel: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
  },
  levelValue: {
    fontSize: 10,
  },
});

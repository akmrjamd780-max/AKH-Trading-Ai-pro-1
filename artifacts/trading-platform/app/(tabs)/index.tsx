import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, ScrollView, Pressable, Dimensions, ActivityIndicator,
  Animated, StyleSheet, TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { Sparkline } from "@/components/Sparkline";
import { TopBar } from "@/components/TopBar";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { fetchCandles } from "@/lib/dataProviders";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { useSelectedSymbol } from "@/contexts/SelectedSymbolContext";
import { analyzeDeep, buildSignalFromDeep } from "@/lib/analysisEngine";
import { formatPrice } from "@/lib/format";
import { ALL_SYMBOLS, symbolMeta } from "@/lib/symbols";
import { generateSignalsFor } from "@/lib/strategy";
import { MOCK_NEWS } from "@/app/(tabs)/news";
import type { MarketSymbol, Signal, Timeframe, TradingMode } from "@/lib/types";

const TF_OPTIONS: Timeframe[] = ["M1", "M3", "M5", "M10", "M15", "M20", "M30", "M45", "H1", "H2", "H4", "D1", "W1", "MN"];
const MODE_OPTIONS: { id: TradingMode; ar: string; en: string }[] = [
  { id: "Scalp Fast", ar: "سكالب", en: "Scalp" },
  { id: "Balanced", ar: "متوازن", en: "Balanced" },
  { id: "Institutional", ar: "مؤسسي", en: "Institutional" },
  { id: "Swing", ar: "سوينج", en: "Swing" },
  { id: "Day", ar: "يومي", en: "Day" },
  { id: "Medium", ar: "متوسط", en: "Medium" },
  { id: "Long", ar: "طويل", en: "Long" },
];

const CATEGORY_TABS = [
  { id: "all", ar: "جميع الأسواق", en: "All Markets" },
  { id: "metals", ar: "المعادن", en: "Metals" },
  { id: "fx", ar: "الفوركس", en: "Forex" },
  { id: "crypto", ar: "العملات الرقمية", en: "Crypto" },
  { id: "indices", ar: "المؤشرات", en: "Indices" },
  { id: "energy", ar: "الطاقة", en: "Energy" },
];

const SIGNAL_REFRESH_MS = 90_000;

function getSessionStatus(useLocal: boolean) {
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
    const open = s.start > s.end ? h >= s.start || h < s.end : h >= s.start && h < s.end;
    const fmt = (v: number) => `${Math.floor(v).toString().padStart(2, "0")}:00`;
    return { ...s, open, time: `${fmt(s.start)}–${fmt(s.end)}` };
  });
}

export default function HomeScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const { watchlist } = useWatchlist();
  const router = useRouter();
  const { quotes, isLoaded: quotesLoaded } = useLivePrices();
  const { setSelectedSymbol } = useSelectedSymbol();

  const W = Dimensions.get("window").width;

  const [tf, setTf] = useState<Timeframe>("H1");
  const [showTfDropdown, setShowTfDropdown] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const [useLocalTime, setUseLocalTime] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");

  // Animated ticker
  const tickerAnim = useRef(new Animated.Value(W - 68)).current;
  const tickerLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const tickerStarted = useRef(false);

  useEffect(() => {
    if (tickerStarted.current) return;
    tickerStarted.current = true;
    const startTicker = () => {
      tickerAnim.setValue(W - 68);
      const anim = Animated.timing(tickerAnim, {
        toValue: -1200,
        duration: 28000,
        useNativeDriver: false,
      });
      tickerLoopRef.current = anim;
      anim.start(({ finished }) => { if (finished) startTicker(); });
    };
    startTicker();
    return () => { tickerLoopRef.current?.stop(); };
  }, [W]);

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

  const currentModeName = useMemo(() => {
    const found = MODE_OPTIONS.find((m) => m.id === mode);
    return found ? (language === "ar" ? found.ar : found.en) : mode;
  }, [mode, language]);

  const displaySymbols = useMemo(() => {
    const src = watchlist.length > 0 ? watchlist : ALL_SYMBOLS;
    let filtered = activeCategory === "all"
      ? src
      : src.filter((s) => symbolMeta(s as MarketSymbol).category === activeCategory);
    if (searchQuery.trim()) {
      filtered = filtered.filter((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    return filtered;
  }, [watchlist, activeCategory, searchQuery]);

  const handleCardPress = useCallback((sym: string) => {
    setSelectedSymbol(sym as MarketSymbol);
    router.push("/(tabs)/chart" as never);
  }, [setSelectedSymbol, router]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Dropdowns Row */}
        <View style={[styles.dropdownRow, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: c.border }]}>
          <View style={{ flex: 1, zIndex: 110 }}>
            <Pressable
              onPress={() => { setShowTfDropdown((v) => !v); setShowModeDropdown(false); }}
              style={[styles.dropdown, { backgroundColor: c.card, borderColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
            >
              <Feather name="clock" size={13} color={c.primary} />
              <Text style={[styles.dropdownValue, { color: c.foreground }]}>{tf}</Text>
              <Feather name={showTfDropdown ? "chevron-up" : "chevron-down"} size={13} color={c.mutedForeground} style={{ marginLeft: "auto" }} />
            </Pressable>
            {showTfDropdown && (
              <View style={[styles.dropdownMenu, { backgroundColor: c.card, borderColor: c.border }]}>
                {TF_OPTIONS.map((opt) => (
                  <Pressable key={opt} onPress={() => { setTf(opt); setShowTfDropdown(false); }} style={[styles.dropdownItem, { backgroundColor: tf === opt ? c.primary + "18" : "transparent" }]}>
                    <Text style={[styles.dropdownItemText, { color: tf === opt ? c.primary : c.foreground }]}>{opt}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          <View style={{ flex: 1, zIndex: 110 }}>
            <Pressable
              onPress={() => { setShowModeDropdown((v) => !v); setShowTfDropdown(false); }}
              style={[styles.dropdown, { backgroundColor: c.card, borderColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
            >
              <Feather name="zap" size={13} color={c.primary} />
              <Text style={[styles.dropdownValue, { color: c.foreground }]} numberOfLines={1}>{currentModeName}</Text>
              <Feather name={showModeDropdown ? "chevron-up" : "chevron-down"} size={13} color={c.mutedForeground} style={{ marginLeft: "auto" }} />
            </Pressable>
            {showModeDropdown && (
              <View style={[styles.dropdownMenu, { backgroundColor: c.card, borderColor: c.border, right: 0, left: undefined }]}>
                {MODE_OPTIONS.map((opt) => (
                  <Pressable key={opt.id} onPress={() => { setMode(opt.id); setShowModeDropdown(false); }} style={[styles.dropdownItem, { backgroundColor: mode === opt.id ? c.primary + "18" : "transparent" }]}>
                    <Text style={[styles.dropdownItemText, { color: mode === opt.id ? c.primary : c.foreground }]}>{language === "ar" ? opt.ar : opt.en}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Trading Sessions Strip */}
        <View style={{ backgroundColor: c.card, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, paddingTop: 10 }}>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", paddingHorizontal: 16, alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <Text style={{ color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold", fontSize: 13 }}>
              {language === "ar" ? "جلسات التداول" : "Trading Sessions"}
            </Text>
            <Pressable onPress={() => setUseLocalTime((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.primary + "18", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: c.primary + "40" }}>
              <Feather name="globe" size={10} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 10 }}>{useLocalTime ? (language === "ar" ? "محلي" : "Local") : "UTC"}</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 10 }}>
            {sessions.map((s) => (
              <View key={s.name} style={{ backgroundColor: s.open ? c.bullish + "14" : c.muted, borderWidth: 1, borderColor: s.open ? c.bullish + "40" : c.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, alignItems: "center", minWidth: 88, gap: 2 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: s.open ? c.bullish : c.mutedForeground }} />
                <Text style={{ color: c.foreground, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold", fontSize: 11 }}>{isRTL ? s.nameAr : s.name}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{s.time}</Text>
                <Text style={{ color: s.open ? c.bullish : c.mutedForeground, fontSize: 9, fontWeight: "700" }}>
                  {s.open ? (language === "ar" ? "مفتوحة" : "Open") : (language === "ar" ? "مغلقة" : "Closed")}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* News Ticker */}
        <Pressable
          onPress={() => router.push("/(tabs)/news" as never)}
          style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.card, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, height: 34, overflow: "hidden" }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.bearish, paddingHorizontal: 8, paddingVertical: 4, gap: 3, height: "100%" }}>
            <Feather name="radio" size={9} color="#fff" />
            <Text style={{ color: "#fff", fontSize: 9, fontWeight: "800" }}>{language === "ar" ? "أخبار" : "NEWS"}</Text>
          </View>
          <View style={{ flex: 1, overflow: "hidden" }}>
            <Animated.View style={{ flexDirection: "row", transform: [{ translateX: tickerAnim }] }}>
              {[...MOCK_NEWS, ...MOCK_NEWS].map((item, i) => (
                <View key={`${item.id}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12 }}>
                  <Text style={{ color: c.foreground, fontSize: 11 }} numberOfLines={1}>
                    {language === "ar" ? item.titleAr : item.titleEn}
                  </Text>
                  {item.symbol && <Text style={{ color: c.primary, fontSize: 10 }}>{item.symbol}</Text>}
                  <View style={{ width: 1, height: 12, backgroundColor: c.border }} />
                </View>
              ))}
            </Animated.View>
          </View>
          <Feather name="chevron-right" size={12} color={c.mutedForeground} style={{ paddingRight: 8 }} />
        </Pressable>

        {/* Symbols & Signals section */}
        <View style={{ paddingTop: 14, paddingHorizontal: 14 }}>
          {/* Section header */}
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <Text style={{ color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold", fontSize: 15 }}>
              {language === "ar" ? "الرموز والإشارات" : "Symbols & Signals"}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {loading && <ActivityIndicator color={c.primary} size="small" />}
              {!loading && (
                <Pressable onPress={loadSignals}>
                  <Feather name="refresh-cw" size={14} color={c.mutedForeground} />
                </Pressable>
              )}
            </View>
          </View>

          {/* Category tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
            {CATEGORY_TABS.map((cat) => (
              <Pressable
                key={cat.id}
                onPress={() => setActiveCategory(cat.id)}
                style={{
                  paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20,
                  backgroundColor: activeCategory === cat.id ? c.primary : c.card,
                  borderWidth: 1, borderColor: activeCategory === cat.id ? c.primary : c.border,
                }}
              >
                <Text style={{
                  color: activeCategory === cat.id ? c.primaryForeground : c.mutedForeground,
                  fontSize: 11, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium",
                }}>
                  {language === "ar" ? cat.ar : cat.en}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Search bar */}
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 10, height: 38, marginBottom: 10, gap: 6 }}>
            <Feather name="search" size={14} color={c.mutedForeground} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={language === "ar" ? "بحث عن رمز..." : "Search symbol..."}
              placeholderTextColor={c.mutedForeground}
              style={{ flex: 1, color: c.foreground, fontSize: 13, textAlign: isRTL ? "right" : "left" }}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery("")}>
                <Feather name="x" size={13} color={c.mutedForeground} />
              </Pressable>
            )}
          </View>

          {/* Symbol Cards — horizontal 2-row layout */}
          {displaySymbols.length === 0 ? (
            <View style={{ paddingVertical: 32, alignItems: "center" }}>
              <Text style={{ color: c.mutedForeground, fontSize: 13 }}>
                {language === "ar" ? "لا توجد رموز مطابقة" : "No matching symbols"}
              </Text>
            </View>
          ) : (
            displaySymbols.map((sym) => {
              const q = quotes.get(sym as MarketSymbol);
              const sig = symbolSignals.get(sym as MarketSymbol);
              const meta = symbolMeta(sym as MarketSymbol);
              const livePrice = q?.price ?? meta.basePrice;
              const changePct = q?.changePct ?? 0;
              const isLive = !!q;
              const sparklineVals = sparklines.get(sym as MarketSymbol) ?? [];

              const sigColor = !sig ? c.mutedForeground
                : (sig.state === "BUY" || sig.state === "PENDING_BUY") ? c.bullish
                : (sig.state === "SELL" || sig.state === "PENDING_SELL") ? c.bearish
                : c.mutedForeground;

              const cardBorderColor = !sig ? c.border
                : (sig.state === "BUY" || sig.state === "PENDING_BUY") ? c.bullish + "50"
                : (sig.state === "SELL" || sig.state === "PENDING_SELL") ? c.bearish + "50"
                : c.border;

              return (
                <Pressable
                  key={sym}
                  onPress={() => handleCardPress(sym)}
                  style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1, marginBottom: 6 }]}
                >
                  <Card padding={10} style={{ borderWidth: 1, borderColor: cardBorderColor }}>
                    {/* ROW 1: Symbol | Price | Change | Signal */}
                    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center" }}>
                      {/* Live indicator + Symbol + Category */}
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isLive ? c.bullish : c.mutedForeground, flexShrink: 0 }} />
                        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13, flexShrink: 0 }}>{sym}</Text>
                        <Text style={{ color: c.mutedForeground, fontSize: 9, flexShrink: 0 }}>{meta.category.toUpperCase()}</Text>
                        <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 12, flexShrink: 0 }}>
                          {formatPrice(sym as MarketSymbol, livePrice)}
                        </Text>
                        {changePct !== 0 && (
                          <Text style={{ color: changePct >= 0 ? c.bullish : c.bearish, fontSize: 10, fontWeight: "700", flexShrink: 0 }}>
                            {changePct >= 0 ? "▲" : "▼"}{Math.abs(changePct).toFixed(2)}%
                          </Text>
                        )}
                      </View>

                      {/* Sparkline + Signal badge */}
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
                        {sparklineVals.length > 1 && (
                          <Sparkline values={sparklineVals} width={52} height={22} fill strokeWidth={1.2} />
                        )}
                        {sig && (
                          <View style={{ alignItems: "flex-end" }}>
                            <View style={{ backgroundColor: sigColor + "22", borderWidth: 1, borderColor: sigColor, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 }}>
                              <Text style={{ color: sigColor, fontSize: 10, fontWeight: "800" }}>
                                {sig.state === "PENDING_BUY" ? "P.BUY" : sig.state === "PENDING_SELL" ? "P.SELL" : sig.state}
                              </Text>
                            </View>
                            <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 1, textAlign: "right" }}>{sig.confidence}%</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* ROW 2: دخول | وقف | TP1 | TP2 | TP3 — horizontal */}
                    {sig && (sig.state === "BUY" || sig.state === "SELL") && (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                          <LevelChip label={language === "ar" ? "دخول" : "En"} value={formatPrice(sym as MarketSymbol, sig.entry)} color={c.foreground} bg={c.muted} c={c} />
                          <LevelChip label={language === "ar" ? "وقف" : "SL"} value={formatPrice(sym as MarketSymbol, sig.sl)} color={c.bearish} bg={c.bearish + "12"} c={c} />
                          <LevelChip label="TP1" value={formatPrice(sym as MarketSymbol, sig.tp1)} color={c.bullish} bg={c.bullish + "12"} c={c} />
                          {sig.tp2 > 0 && <LevelChip label="TP2" value={formatPrice(sym as MarketSymbol, sig.tp2)} color={c.bullish} bg={c.bullish + "12"} c={c} />}
                          {sig.tp3 > 0 && <LevelChip label="TP3" value={formatPrice(sym as MarketSymbol, sig.tp3)} color={c.primary} bg={c.primary + "12"} c={c} />}
                          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>RR: {sig.rr}x</Text>
                        </View>
                      </ScrollView>
                    )}
                  </Card>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Overlay for dropdowns */}
      {(showTfDropdown || showModeDropdown) && (
        <Pressable style={[StyleSheet.absoluteFill, { zIndex: 90 }]} onPress={() => { setShowTfDropdown(false); setShowModeDropdown(false); }} />
      )}
    </SafeAreaView>
  );
}

function LevelChip({ label, value, color, bg, c }: { label: string; value: string; color: string; bg: string; c: any }) {
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{label}</Text>
      <Text style={{ color, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dropdownRow: {
    flexDirection: "row", paddingHorizontal: 14, paddingVertical: 8,
    gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, zIndex: 100,
  },
  dropdown: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1, gap: 5,
  },
  dropdownValue: { fontSize: 12, flex: 1, fontFamily: "Inter_500Medium" },
  dropdownMenu: {
    position: "absolute", top: "100%", left: 0, right: 0,
    marginTop: 4, borderRadius: 10, borderWidth: 1,
    zIndex: 200, elevation: 10, overflow: "hidden",
  },
  dropdownItem: { paddingHorizontal: 12, paddingVertical: 10 },
  dropdownItemText: { fontSize: 13, fontFamily: "Inter_500Medium" },
});

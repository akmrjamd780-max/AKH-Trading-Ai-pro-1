import React, { useMemo, useState, useCallback } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { TopBar } from "@/components/TopBar";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { useSelectedSymbol } from "@/contexts/SelectedSymbolContext";
import { useAnalytics, getActiveSignals, getTopSignal, getRegimeLabel, getQualityLabel } from "@/lib/useAnalytics";
import { AnalysisPayload, EngineSignal } from "@/lib/analyticsApi";
import { formatPrice } from "@/lib/format";
import { symbolMeta, ALL_SYMBOLS } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";
import { Dropdown } from "@/components/Dropdown";

const TFS = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
const MODES = [{ value: "scalp" as const, label: "Scalp" }, { value: "swing" as const, label: "Swing" }];

function EngineCard({ signal, symbol, c, language, isRTL }: {
  signal: EngineSignal; symbol: MarketSymbol; c: any; language: string; isRTL: boolean;
}) {
  const dir = signal.direction;
  const dirColor = dir === "BUY" ? c.bullish : dir === "SELL" ? c.bearish : c.mutedForeground;
  const dirText = language === "ar" ? (dir === "BUY" ? "شراء" : dir === "SELL" ? "بيع" : "محايد") : dir;
  return (
    <View style={[styles.engineCard, { backgroundColor: c.card, borderColor: dirColor + "33", borderWidth: 1.5 }]}
    >
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: dirColor + "18", alignItems: "center", justifyContent: "center" }}>
          <Feather name={dir === "BUY" ? "arrow-up-right" : dir === "SELL" ? "arrow-down-right" : "minus"} size={16} color={dirColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
            {signal.engine.replace(/([A-Z])/g, " $1").trim()}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9, marginTop: 1 }}>
            {language === "ar" ? "المحرك" : "Engine"}
          </Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <Text style={{ color: dirColor, fontFamily: "Inter_700Bold", fontSize: 14 }}>{dirText}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{signal.confidence}%</Text>
        </View>
      </View>

      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6, marginBottom: 8 }}>
        <View style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 6 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>{language === "ar" ? "الدخول" : "Entry"}</Text>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11 }}>{formatPrice(symbol, signal.entry)}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 6 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>SL</Text>
          <Text style={{ color: c.bearish, fontFamily: "Inter_700Bold", fontSize: 11 }}>{formatPrice(symbol, signal.sl)}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 6 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>{language === "ar" ? "الربح" : "TP"}</Text>
          <Text style={{ color: c.bullish, fontFamily: "Inter_700Bold", fontSize: 11 }}>{formatPrice(symbol, signal.tp1)}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 6 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>R:R</Text>
          <Text style={{ color: c.primary, fontFamily: "Inter_700Bold", fontSize: 11 }}>{signal.rr.toFixed(1)}</Text>
        </View>
      </View>

      {signal.reasons.length > 0 && (
        <View style={{ gap: 2 }}>
          {signal.reasons.map((r, i) => (
            <Text key={i} style={{ color: c.mutedForeground, fontSize: 9, lineHeight: 14 }}>
              {"\u2022 "}{r}
            </Text>
          ))}
        </View>
      )}

      {signal.warning && (
        <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Feather name="alert-triangle" size={10} color="#F59E0B" />
          <Text style={{ color: "#F59E0B", fontSize: 9 }}>{signal.warning}</Text>
        </View>
      )}
    </View>
  );
}

function ConfluenceBar({ label, value, color, c }: { label: string; value: number; color: string; c: any }) {
  const rounded = Math.round(value);
  return (
    <View style={{ marginBottom: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 3 }}>
        <Text style={{ color: c.foreground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{label}</Text>
        <Text style={{ color, fontSize: 10, fontWeight: "700" }}>{rounded}%</Text>
      </View>
      <View style={{ height: 5, backgroundColor: c.muted, borderRadius: 3, overflow: "hidden" }}>
        <View style={{ width: `${value}%`, height: "100%", backgroundColor: color, borderRadius: 3 }} />
      </View>
    </View>
  );
}

function RegimeBadge({ analysis, c, language }: { analysis: AnalysisPayload | null; c: any; language: string }) {
  if (!analysis) return null;
  const r = analysis.market_regime;
  const label = getRegimeLabel(r.name, language as "en" | "ar");
  const color = r.score > 60 ? c.bullish : r.score < 40 ? c.bearish : c.mutedForeground;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 8, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
      <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: color + "18", alignItems: "center", justifyContent: "center" }}>
        <Feather name="pie-chart" size={14} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11 }}>{label}</Text>
        <Text style={{ color: c.mutedForeground, fontSize: 8, marginTop: 1 }}>
          {language === "ar" ? "النظام السوقي" : "Market Regime"}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ color, fontFamily: "Inter_700Bold", fontSize: 12 }}>{r.score}%</Text>
        <Text style={{ color: c.mutedForeground, fontSize: 8 }}>conf {(r.confidence * 100).toFixed(0)}%</Text>
      </View>
    </View>
  );
}

function TimeframeArb({ analysis, c, language }: { analysis: AnalysisPayload | null; c: any; language: string }) {
  if (!analysis) return null;
  const t = analysis.timeframe_arbitration;
  const bars = [
    { key: "htf", label: t.htf.timeframe, bias: t.htf.bias, score: t.htf.score },
    { key: "mtf", label: t.mtf.timeframe, bias: t.mtf.bias, score: t.mtf.score },
    { key: "ltf", label: t.ltf.timeframe, bias: t.ltf.bias, score: t.ltf.score },
  ];
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11, marginBottom: 8 }}>
        {language === "ar" ? "التحكم الزمني" : "Timeframe Arbitration"}
      </Text>
      <View style={{ gap: 6 }}>
        {bars.map((b) => {
          const color = b.bias === "bullish" ? c.bullish : b.bias === "bearish" ? c.bearish : c.mutedForeground;
          return (
            <View key={b.key} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ width: 28, color: c.mutedForeground, fontSize: 9, fontWeight: "700" }}>{b.label}</Text>
              <View style={{ flex: 1, height: 5, backgroundColor: c.muted, borderRadius: 3, overflow: "hidden" }}>
                <View style={{ width: `${b.score}%`, height: "100%", backgroundColor: color, borderRadius: 3 }} />
              </View>
              <Text style={{ width: 28, color, fontSize: 9, fontWeight: "700", textAlign: "right" }}>{b.score}%</Text>
            </View>
          );
        })}
      </View>
      <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>
          {language === "ar" ? "النتيجة:" : "Final:"} {t.final_score}%
        </Text>
        <Text style={{ color: t.veto ? c.bearish : c.bullish, fontSize: 9, fontWeight: "700" }}>
          {t.veto ? (language === "ar" ? "مرفوض" : "VETO") : (language === "ar" ? "مقبول" : "OK")}
        </Text>
      </View>
    </View>
  );
}

export default function DriversScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { quotes } = useLivePrices();
  const { selectedSymbol } = useSelectedSymbol();

  const [tf, setTf] = useState("H1");
  const [mode, setMode] = useState<"scalp" | "swing">("scalp");
  const { data, busy, error, refresh } = useAnalytics(selectedSymbol, tf as any, mode, true);

  const activeSignals = useMemo(() => getActiveSignals(data), [data]);
  const topSignal = useMemo(() => getTopSignal(data), [data]);

  const topMovers = useMemo(() => {
    return ALL_SYMBOLS
      .map((sym) => {
        const q = quotes.get(sym as MarketSymbol);
        const meta = symbolMeta(sym as MarketSymbol);
        const price = q?.price ?? meta.basePrice;
        const changePct = q?.changePct ?? 0;
        return { sym, price, changePct, meta };
      })
      .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  }, [quotes]);

  const onChangeSymbol = useCallback((sym: MarketSymbol) => {
    // Update selected symbol context
  }, []);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "المحركات" : "Trading Engines"} />

      <ScrollView contentContainerStyle={{ paddingBottom: 140, paddingHorizontal: 14, paddingTop: 8 }} showsVerticalScrollIndicator={false}>

        {/* Toolbar: Symbol + TF + Mode */}
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border, marginBottom: 10 }}>
          <Dropdown value={selectedSymbol} onChange={onChangeSymbol} width={100}
            options={ALL_SYMBOLS.map((s) => ({ value: s, label: s }))}
          />
          <Dropdown value={tf} onChange={setTf} width={58}
            options={TFS.map((t) => ({ value: t, label: t }))}
          />
          <Dropdown value={mode} onChange={setMode} width={80}
            options={MODES}
          />
          <View style={{ flex: 1 }} />
          <Pressable onPress={refresh} disabled={busy} style={{ padding: 6, borderRadius: 8, backgroundColor: c.primary + "18" }}>
            {busy ? <ActivityIndicator size="small" color={c.primary} /> : <Feather name="refresh-cw" size={14} color={c.primary} />}
          </Pressable>
        </View>

        {/* Live Price Strip */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, marginBottom: 10 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.bullish }} />
          <Text style={{ color: c.primary, fontFamily: "Inter_700Bold", fontSize: 14 }}>{selectedSymbol}</Text>
          <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>
            {formatPrice(selectedSymbol, quotes.get(selectedSymbol)?.price ?? symbolMeta(selectedSymbol).basePrice)}
          </Text>
          <Text style={{ color: (quotes.get(selectedSymbol)?.changePct ?? 0) >= 0 ? c.bullish : c.bearish, fontSize: 11 }}>
            {(quotes.get(selectedSymbol)?.changePct ?? 0) >= 0 ? "\u25B2" : "\u25BC"}{Math.abs(quotes.get(selectedSymbol)?.changePct ?? 0).toFixed(2)}%
          </Text>
        </View>

        {/* Error state */}
        {error && (
          <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.bearish + "12", borderWidth: 1, borderColor: c.bearish + "33", marginBottom: 12 }}>
            <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>
          </View>
        )}

        {/* === Analytical Engine Section === */}
        {data && (
          <>
            {/* Regime + Decision Row */}
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, marginBottom: 10 }}>
              <View style={{ flex: 1 }}>
                <RegimeBadge analysis={data} c={c} language={language} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ padding: 8, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>
                    {language === "ar" ? "القرار" : "Decision"}
                  </Text>
                  <Text style={{
                    color: data.decision.action === "BUY" ? c.bullish : data.decision.action === "SELL" ? c.bearish : c.mutedForeground,
                    fontFamily: "Inter_700Bold", fontSize: 14,
                  }}>
                    {data.decision.action}
                  </Text>
                  <Text style={{ color: c.primary, fontSize: 9, marginTop: 1 }}>
                    {data.decision.confidence}% · {getQualityLabel(data.decision.quality, language as "en" | "ar")}
                  </Text>
                </View>
              </View>
            </View>

            {/* Timeframe Arbitration */}
            <TimeframeArb analysis={data} c={c} language={language} />

            {/* Confluence Scores */}
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12, marginBottom: 8, marginTop: 4 }}>
              {language === "ar" ? "درجات التوافق" : "Confluence Scores"}
            </Text>
            <View style={{ marginBottom: 10 }}>
              <ConfluenceBar label={language === "ar" ? "الهيكل" : "Structure"} value={data.confluence.structure} color="#8B5CF6" c={c} />
              <ConfluenceBar label={language === "ar" ? "الترند" : "Trend"} value={data.confluence.trend} color="#3B82F6" c={c} />
              <ConfluenceBar label={language === "ar" ? "المنطقة" : "Zone"} value={data.confluence.zone} color="#10B981" c={c} />
              <ConfluenceBar label={language === "ar" ? "السيولة" : "Liquidity"} value={data.confluence.liquidity} color="#F59E0B" c={c} />
              <ConfluenceBar label={language === "ar" ? "الحجم" : "Volume"} value={data.confluence.volume} color="#EF4444" c={c} />
              <ConfluenceBar label={language === "ar" ? "المتوسط" : "MTF"} value={data.confluence.mtf} color="#06B6D4" c={c} />
              <ConfluenceBar label={language === "ar" ? "التداول" : "Price Action"} value={data.confluence.price_action} color="#EC4899" c={c} />
            </View>

            {/* Overall Confluence */}
            <View style={{ padding: 10, borderRadius: 10, backgroundColor: c.primary + "10", borderWidth: 1, borderColor: c.primary + "30", marginBottom: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: data.confluence.overall > 60 ? c.bullish : data.confluence.overall < 40 ? c.bearish : c.mutedForeground, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: data.confluence.overall > 60 ? c.bullish : data.confluence.overall < 40 ? c.bearish : c.mutedForeground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                  {data.confluence.overall}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                  {language === "ar" ? "التوافق الشامل" : "Overall Confluence"}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>
                  {data.confluence.overall > 60
                    ? (language === "ar" ? "متوافقة قوية" : "Strong alignment")
                    : data.confluence.overall < 40
                    ? (language === "ar" ? "متوافقة ضعيفة" : "Weak alignment")
                    : (language === "ar" ? "متوافقة متوسطة" : "Moderate alignment")
                  }
                </Text>
              </View>
            </View>

            {/* Active Engine Signals */}
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12, marginBottom: 8, marginTop: 4 }}>
              {language === "ar" ? "الإشارات النشطة" : "Active Engine Signals"}
            </Text>
            {activeSignals.length === 0 ? (
              <View style={{ padding: 16, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center", marginBottom: 10 }}>
                <Feather name="pause-circle" size={24} color={c.mutedForeground} />
                <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 6 }}>
                  {language === "ar" ? "لا توجد إشارات نشطة" : "No active signals"}
                </Text>
              </View>
            ) : (
              activeSignals.map((s) => (
                <EngineCard key={s.engine} signal={s} symbol={selectedSymbol} c={c} language={language} isRTL={isRTL} />
              ))
            )}

            {/* All Engine Signals (inactive too) */}
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12, marginBottom: 8, marginTop: 14 }}>
              {language === "ar" ? "جميع المحركات" : "All Engine Signals"}
            </Text>
            {(data.engines.scalp.enabled ? data.engines.scalp.signals : data.engines.swing.signals)
              .map((s) => (
                <EngineCard key={s.engine} signal={s} symbol={selectedSymbol} c={c} language={language} isRTL={isRTL} />
              ))}

            {/* Validation */}
            {data.validation.warnings.length > 0 && (
              <View style={{ marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: "#F59E0B" + "12", borderWidth: 1, borderColor: "#F59E0B" + "33" }}>
                <Text style={{ color: "#F59E0B", fontFamily: "Inter_700Bold", fontSize: 10, marginBottom: 4 }}>
                  {language === "ar" ? "تحذيرات" : "Warnings"}
                </Text>
                {data.validation.warnings.map((w, i) => (
                  <Text key={i} style={{ color: "#F59E0B", fontSize: 9 }}>{"\u2022 "}{w}</Text>
                ))}
              </View>
            )}
          </>
        )}

        {/* Section: Top Movers */}
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15, marginBottom: 10, marginTop: 20 }}>
          {language === "ar" ? "أكثر الرموز تحركاً" : "Top Movers"}
        </Text>

        {topMovers.slice(0, 8).map(({ sym, price, changePct, meta }) => {
          const isUp = changePct >= 0;
          const catColor = meta.category === "metals" ? "#F59E0B"
            : meta.category === "crypto" ? "#8B5CF6"
            : meta.category === "indices" ? "#3B82F6"
            : "#10B981";
          return (
            <View key={sym} style={[styles.moverRow, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: catColor + "20", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: catColor, fontSize: 10, fontWeight: "800" }}>{meta.category.slice(0, 3).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{sym}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{meta.display}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
                  {formatPrice(sym as MarketSymbol, price)}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                  <Feather name={isUp ? "arrow-up-right" : "arrow-down-right"} size={11} color={isUp ? c.bullish : c.bearish} />
                  <Text style={{ color: isUp ? c.bullish : c.bearish, fontSize: 11, fontWeight: "700" }}>
                    {Math.abs(changePct).toFixed(2)}%
                  </Text>
                </View>
              </View>
            </View>
          );
        })}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  driverCard: { borderRadius: 12, padding: 12, marginBottom: 8 },
  moverRow: {
    flexDirection: "row", alignItems: "center", padding: 10,
    borderRadius: 10, borderWidth: 1, marginBottom: 6,
  },
  comingSoon: {
    flexDirection: "row", alignItems: "center", padding: 14,
    borderRadius: 10, borderWidth: 1, marginTop: 8,
  },
  engineCard: {
    borderRadius: 12, padding: 12, marginBottom: 8,
  },
});

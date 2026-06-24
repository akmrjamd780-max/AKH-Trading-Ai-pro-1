import { useMemo } from "react";
import { View, Text, ScrollView, Pressable, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { ConfidenceRing } from "@/components/ConfidenceRing";
import { SignalBadge } from "@/components/SignalBadge";
import { FactorGrid } from "@/components/FactorGrid";
import { CandleChart } from "@/components/CandleChart";
import { DEFAULT_LAYERS } from "@/components/IndicatorPanel";
import { PLProjection } from "@/components/PLProjection";
import { TradeChecklist } from "@/components/TradeChecklist";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { useSettings } from "@/contexts/SettingsContext";
import { generateSignal } from "@/lib/strategy";
import { analyzeDeep } from "@/lib/analysisEngine";
import { explainSignal } from "@/lib/explain";
import { calculateSize } from "@/lib/risk";
import { formatPrice, formatMoney } from "@/lib/format";
import type { Direction, MarketSymbol, Timeframe, TradingMode } from "@/lib/types";

export default function SignalDetail() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { openPaperTrade } = useJournal();
  const { accountSize, riskPercent } = useSettings();

  // id format: SYMBOL-TIMEFRAME-MODE-stamp
  const parsed = useMemo(() => {
    if (!id) return null;
    const decoded = decodeURIComponent(id as string);
    const parts = decoded.split("-");
    if (parts.length < 3) return null;
    return {
      symbol: parts[0] as MarketSymbol,
      timeframe: parts[1] as Timeframe,
      mode: parts[2] as TradingMode,
    };
  }, [id]);

  if (!parsed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: c.mutedForeground }}>{t("none")}</Text>
      </SafeAreaView>
    );
  }

  const analysis = useMemo(() => analyzeDeep({ symbol: parsed.symbol, tf: parsed.timeframe, mode: parsed.mode }), [parsed]);
  const signal = useMemo(
    () => generateSignal(parsed.symbol, parsed.timeframe, parsed.mode, analysis),
    [parsed, analysis],
  );
  const reasons = useMemo(() => explainSignal(signal, language), [signal, language]);
  const sizing = useMemo(() => {
    if (signal.direction === "NEUTRAL" || signal.entry === signal.sl) return null;
    return calculateSize(signal.symbol, signal.entry, signal.sl, signal.tp1, { accountSize, riskPercent });
  }, [signal, accountSize, riskPercent]);

  const W = Dimensions.get("window").width;
  const chartH = 280;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: c.border,
        }}
      >
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <SymbolView
            name={isRTL ? "chevron.right" : "chevron.left"}
            size={18}
            tintColor={c.foreground}
            fallback={<Text style={{ color: c.foreground, fontSize: 16 }}>‹</Text>}
          />
        </Pressable>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
          {signal.symbol} • {signal.timeframe}
        </Text>
        <View style={{ width: 18 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        {/* Header card */}
        <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
          <Card padding={16}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 14 }}>
              <ConfidenceRing value={signal.confidence} size={72} stroke={6} />
              <View style={{ flex: 1 }}>
                <SignalBadge state={signal.state} size="md" />
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 20, marginTop: 6 }}>
                  {signal.symbol}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
                  {signal.mode} • {signal.timeframe} • R/R {signal.rr}
                </Text>
              </View>
            </View>
          </Card>
        </View>

        {/* Chart */}
        <View style={{ marginTop: 14 }}>
          <CandleChart
            analysis={analysis}
            symbol={signal.symbol}
            width={W}
            height={chartH}
            layers={{ ...DEFAULT_LAYERS, fvg: true, structure: true, sr: true }}
            setup={
              signal.direction !== "NEUTRAL"
                ? {
                    entry: signal.entry,
                    sl: signal.sl,
                    tp1: signal.tp1,
                    tp2: signal.tp2,
                    tp3: signal.tp3,
                    direction: signal.direction,
                  }
                : null
            }
            showHeader={false}
          />
        </View>

        {/* Levels */}
        {signal.direction !== "NEUTRAL" ? (
          <Section title={t("signals_setup")}>
            <View style={{ paddingHorizontal: 16 }}>
              <Card padding={12}>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap" }}>
                  {[
                    { l: t("entry"), v: formatPrice(signal.symbol, signal.entry), col: c.foreground },
                    { l: t("sl"), v: formatPrice(signal.symbol, signal.sl), col: c.bearish },
                    { l: t("tp1"), v: formatPrice(signal.symbol, signal.tp1), col: c.bullish },
                    { l: t("tp2"), v: formatPrice(signal.symbol, signal.tp2), col: c.bullish },
                    { l: t("tp3"), v: formatPrice(signal.symbol, signal.tp3), col: c.bullish },
                    { l: t("rr"), v: String(signal.rr), col: c.primary },
                  ].map((cell) => (
                    <View key={cell.l} style={{ width: "33.333%", padding: 4 }}>
                      <View style={{ backgroundColor: c.muted, borderRadius: 8, padding: 10 }}>
                        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{cell.l}</Text>
                        <Text style={{ color: cell.col, fontFamily: "Inter_700Bold", fontSize: 13, marginTop: 2 }}>
                          {cell.v}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </Card>
            </View>
          </Section>
        ) : null}

        {/* Sizing */}
        {sizing ? (
          <Section title={t("portfolio_risk_calc")}>
            <View style={{ paddingHorizontal: 16 }}>
              <Card padding={14}>
                <SizingRow l={t("portfolio_lot_size")} v={sizing.lotSize.toFixed(4)} c={c} />
                <SizingRow l={t("portfolio_units")} v={sizing.units.toFixed(2)} c={c} />
                <SizingRow l={t("risk_amount")} v={formatMoney(sizing.riskAmount)} c={c} valueColor={c.bearish} />
                <SizingRow l={t("potential_reward")} v={formatMoney(sizing.potentialReward)} c={c} valueColor={c.bullish} />
              </Card>
            </View>
          </Section>
        ) : null}

        {/* Factors */}
        <Section title={t("signals_factors")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={12}>
              <FactorGrid factors={signal.factorScores} />
            </Card>
          </View>
        </Section>

        {/* Reasons / explanation */}
        <Section title={t("signals_explain")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              {reasons.map((r, i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "flex-start",
                    paddingVertical: 6,
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: c.primary,
                      marginTop: 6,
                    }}
                  />
                  <Text style={{ color: c.foreground, fontSize: 12, lineHeight: 18, flex: 1 }}>{r}</Text>
                </View>
              ))}
            </Card>
          </View>
        </Section>

        {/* P&L Projection */}
        {signal.direction !== "NEUTRAL" && sizing ? (
          <Section title={t("pl_projection") ?? "P&L Projection"}>
            <View style={{ paddingHorizontal: 16 }}>
              <Card padding={12}>
                <PLProjection
                  entryPrice={signal.entry}
                  stopLoss={signal.sl}
                  takeProfit={signal.tp1}
                  lotSize={sizing.lotSize}
                  direction={signal.direction as "BUY" | "SELL"}
                  contractSize={sizing.contractSize}
                  pipSize={sizing.pipSize}
                />
              </Card>
            </View>
          </Section>
        ) : null}

        {/* Pre-Trade Checklist */}
        <Section title={t("checklist_title") ?? "Pre-Trade Checklist"}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={12}>
              <TradeChecklist />
            </Card>
          </View>
        </Section>

        {/* CTA */}
        {signal.direction !== "NEUTRAL" && sizing ? (
          <View style={{ paddingHorizontal: 16, marginTop: 18, marginBottom: 24 }}>
            <Pressable
              onPress={() => {
                openPaperTrade({
                  signalId: signal.id,
                  symbol: signal.symbol,
                  direction: signal.direction as Direction,
                  entry: signal.entry,
                  sl: signal.sl,
                  tp1: signal.tp1,
                  tp2: signal.tp2,
                  tp3: signal.tp3,
                  size: sizing.lotSize,
                  mode: signal.mode,
                });
                router.back();
              }}
              style={{
                backgroundColor: c.primary,
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: c.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 15 }}>
                {t("signals_paper_trade")}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function SizingRow({ l, v, c, valueColor }: { l: string; v: string; c: any; valueColor?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{l}</Text>
      <Text style={{ color: valueColor ?? c.foreground, fontSize: 13, fontFamily: "Inter_700Bold" }}>{v}</Text>
    </View>
  );
}


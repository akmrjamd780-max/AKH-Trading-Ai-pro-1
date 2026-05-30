import { useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, Dimensions, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Line as SvgLine, Defs, LinearGradient, Stop } from "react-native-svg";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { TimeframeBar } from "@/components/TimeframeBar";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { SymbolPicker } from "@/components/SymbolPicker";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { runBacktest, runBacktestOnCandles } from "@/lib/backtest";
import { fetchCandles } from "@/lib/dataProviders";
import { formatMoney, formatNumber, formatPercent, formatTime } from "@/lib/format";
import type { BacktestResult, MarketSymbol, Timeframe } from "@/lib/types";

export default function BacktestScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [tf, setTf] = useState<Timeframe>("H1");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [running, setRunning] = useState(false);
  const [dataSource, setDataSource] = useState<string>("mock");

  const W = Dimensions.get("window").width;
  const equityW = W - 32;
  const equityH = 160;

  const run = async () => {
    setRunning(true);
    try {
      const data = await fetchCandles(symbol, tf);
      setDataSource(data.source);
      setResult(runBacktestOnCandles(symbol, tf, mode, data.candles));
    } catch {
      setDataSource("mock");
      setResult(runBacktest(symbol, tf, mode, 600));
    } finally {
      setRunning(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>{t("lab_title")}</Text>
        </View>

        <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
          <Card padding={14}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>{t("symbol")}</Text>
              <Pressable
                onPress={() => setPickerOpen(true)}
                style={{
                  flexDirection: isRTL ? "row-reverse" : "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  backgroundColor: c.muted,
                  borderRadius: 8,
                }}
              >
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>{symbol}</Text>
                <SymbolView name="chevron.down" size={10} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>▾</Text>} />
              </Pressable>
            </View>
            <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13, marginBottom: 6 }}>{t("timeframe")}</Text>
            <TimeframeBar value={tf} onChange={setTf} options={["M15", "M30", "H1", "H4", "D1"]} />
            <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 12, marginBottom: 6 }}>{t("mode")}</Text>
            <ModeSwitcher value={mode} onChange={setMode} />
            <Pressable
              onPress={run}
              disabled={running}
              style={{
                marginTop: 16,
                backgroundColor: c.primary,
                paddingVertical: 12,
                borderRadius: 10,
                alignItems: "center",
                opacity: running ? 0.7 : 1,
              }}
            >
              {running ? (
                <ActivityIndicator color={c.primaryForeground} />
              ) : (
                <Text style={{ color: c.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                  {t("lab_run")}
                </Text>
              )}
            </Pressable>
          </Card>
        </View>

        {result ? (
          <>
            <Section title={t("lab_metrics")}>
              <View style={{ paddingHorizontal: 16 }}>
                <Card padding={12}>
                  <MetricGrid result={result} c={c} t={t} />
                  <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 8 }}>
                    Data: {dataSource.toUpperCase()} · {result.metrics.totalTrades} {t("lab_trades")}
                  </Text>
                </Card>
              </View>
            </Section>

            <Section title={t("lab_equity")}>
              <View style={{ paddingHorizontal: 16 }}>
                <Card padding={10}>
                  <EquityCurve curve={result.equityCurve} width={equityW - 20} height={equityH} c={c} />
                </Card>
              </View>
            </Section>

            <Section title={t("lab_trades")}>
              <View style={{ paddingHorizontal: 16 }}>
                <Card padding={0}>
                  {result.trades.slice(-20).reverse().map((tr, i) => (
                    <View
                      key={tr.id}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderBottomWidth: i === Math.min(19, result.trades.length - 1) ? 0 : 1,
                        borderBottomColor: c.border,
                        flexDirection: isRTL ? "row-reverse" : "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <View>
                        <Text
                          style={{
                            color: tr.direction === "BUY" ? c.bullish : c.bearish,
                            fontFamily: "Inter_700Bold",
                            fontSize: 12,
                          }}
                        >
                          {tr.direction}
                        </Text>
                        <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                          {formatTime(tr.entryTime, true)}
                        </Text>
                      </View>
                      <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                        <Text
                          style={{
                            color: tr.pnl >= 0 ? c.bullish : c.bearish,
                            fontFamily: "Inter_700Bold",
                            fontSize: 13,
                          }}
                        >
                          {formatMoney(tr.pnl)}
                        </Text>
                        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
                          {tr.pnlR.toFixed(2)}R • {tr.reason.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            </Section>
          </>
        ) : (
          <View style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 24 }}>
            <SymbolView name="flask" size={42} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>·</Text>} />
            <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 12, textAlign: "center" }}>
              {t("lab_run")}
            </Text>
          </View>
        )}
      </ScrollView>
      <SymbolPicker visible={pickerOpen} current={symbol} onSelect={setSymbol} onClose={() => setPickerOpen(false)} />
    </SafeAreaView>
  );
}

function MetricGrid({ result, c, t }: { result: BacktestResult; c: any; t: any }) {
  const cells: { l: string; v: string; col?: string }[] = [
    { l: t("metric_total_pnl"), v: formatMoney(result.metrics.totalPnL), col: result.metrics.totalPnL >= 0 ? c.bullish : c.bearish },
    { l: t("metric_win_rate"), v: formatPercent(result.metrics.winRate, 1) },
    { l: t("metric_profit_factor"), v: formatNumber(result.metrics.profitFactor, 2) },
    { l: t("metric_total_trades"), v: String(result.metrics.totalTrades) },
    { l: t("metric_wins"), v: String(result.metrics.wins), col: c.bullish },
    { l: t("metric_losses"), v: String(result.metrics.losses), col: c.bearish },
    { l: t("metric_avg_r"), v: formatNumber(result.metrics.avgR, 2), col: result.metrics.avgR >= 0 ? c.bullish : c.bearish },
    { l: t("metric_sharpe"), v: formatNumber(result.metrics.sharpe, 2) },
    { l: t("metric_max_dd"), v: formatPercent(-result.metrics.maxDrawdown, 1), col: c.bearish },
    { l: t("metric_expectancy"), v: formatMoney(result.metrics.expectancy) },
  ];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>
      {cells.map((cell) => (
        <View key={cell.l} style={{ width: "50%", padding: 4 }}>
          <View style={{ backgroundColor: c.muted, borderRadius: 8, padding: 10 }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{cell.l}</Text>
            <Text style={{ color: cell.col ?? c.foreground, fontFamily: "Inter_700Bold", fontSize: 14, marginTop: 4 }}>
              {cell.v}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function EquityCurve({
  curve,
  width,
  height,
  c,
}: {
  curve: { time: number; equity: number }[];
  width: number;
  height: number;
  c: any;
}) {
  if (curve.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...curve.map((p) => p.equity));
  const max = Math.max(...curve.map((p) => p.equity));
  const range = Math.max(max - min, 1e-9);
  const dx = width / (curve.length - 1);
  let d = "";
  curve.forEach((p, i) => {
    const x = i * dx;
    const y = height - ((p.equity - min) / range) * height;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)} `;
  });
  const fill = `${d} L${width},${height} L0,${height} Z`;
  const lastUp = curve[curve.length - 1].equity >= curve[0].equity;
  const col = lastUp ? c.bullish : c.bearish;
  // mid line
  const midY = height - ((curve[0].equity - min) / range) * height;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={col} stopOpacity={0.3} />
          <Stop offset="1" stopColor={col} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <SvgLine x1={0} x2={width} y1={midY} y2={midY} stroke={c.border} strokeWidth={0.6} strokeDasharray="3,3" />
      <Path d={fill} fill="url(#eqFill)" />
      <Path d={d} stroke={col} strokeWidth={1.6} fill="none" />
    </Svg>
  );
}

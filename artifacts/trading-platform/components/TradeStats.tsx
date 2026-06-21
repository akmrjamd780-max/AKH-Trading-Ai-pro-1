import { View, Text, ScrollView } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { useSettings } from "@/contexts/SettingsContext";
import { calculateTradeStatistics, TradeStatistics } from "@/lib/statistics";
import { useMemo } from "react";

export function TradeStats() {
  const c = useColors();
  const { t } = useLanguage();
  const { paperTrades } = useJournal();
  const { accountSize } = useSettings();

  const stats = useMemo(() => calculateTradeStatistics(paperTrades, accountSize), [paperTrades, accountSize]);

  const StatCard = ({ label, value, subValue, color }: { label: string; value: string; subValue?: string; color?: string }) => (
    <View style={{ backgroundColor: c.card, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: c.border, flex: 1, minWidth: 140 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 10, fontFamily: "Inter_500Medium", marginBottom: 4 }}>{label}</Text>
      <Text style={{ color: color ?? c.foreground, fontSize: 18, fontFamily: "Inter_700Bold" }}>{value}</Text>
      {subValue && <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>{subValue}</Text>}
    </View>
  );

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {/* Overview */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <StatCard label={t("stat_total_trades") ?? "Trades"} value={stats.totalTrades.toString()} subValue={`${stats.openTrades} open`} />
        <StatCard label={t("stat_win_rate") ?? "Win Rate"} value={`${stats.winRate.toFixed(1)}%`} color={stats.winRate > 50 ? c.bullish : c.bearish} />
        <StatCard label={t("stat_net_profit") ?? "Net P&L"} value={`$${stats.netProfit.toFixed(2)}`} color={stats.netProfit >= 0 ? c.bullish : c.bearish} />
        <StatCard label={t("stat_profit_factor") ?? "Profit Factor"} value={stats.profitFactor.toFixed(2)} color={stats.profitFactor > 1.5 ? c.bullish : stats.profitFactor < 1 ? c.bearish : c.foreground} />
      </View>

      {/* Returns */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <StatCard label={t("stat_total_return") ?? "Total Return"} value={`${stats.totalReturnPercent.toFixed(2)}%`} color={stats.totalReturnPercent >= 0 ? c.bullish : c.bearish} />
        <StatCard label={t("stat_avg_trade") ?? "Avg Trade"} value={`$${stats.avgTrade.toFixed(2)}`} />
        <StatCard label={t("stat_expectancy") ?? "Expectancy"} value={`$${stats.expectancy.toFixed(2)}`} color={stats.expectancy > 0 ? c.bullish : c.bearish} />
        <StatCard label={t("stat_return_per_trade") ?? "Return/Trade"} value={`$${stats.returnPerTrade.toFixed(2)}`} />
      </View>

      {/* Risk */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <StatCard label={t("stat_max_drawdown") ?? "Max Drawdown"} value={`$${stats.maxDrawdown.toFixed(2)}`} subValue={`${stats.maxDrawdownPercent.toFixed(1)}%`} color={c.bearish} />
        <StatCard label={t("stat_sharpe") ?? "Sharpe"} value={stats.sharpeRatio.toFixed(2)} />
        <StatCard label={t("stat_sortino") ?? "Sortino"} value={stats.sortinoRatio.toFixed(2)} />
        <StatCard label={t("stat_recovery") ?? "Recovery"} value={stats.recoveryFactor.toFixed(2)} />
      </View>

      {/* Win/Loss */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <StatCard label={t("stat_avg_win") ?? "Avg Win"} value={`$${stats.avgWin.toFixed(2)}`} color={c.bullish} />
        <StatCard label={t("stat_avg_loss") ?? "Avg Loss"} value={`$${stats.avgLoss.toFixed(2)}`} color={c.bearish} />
        <StatCard label={t("stat_max_win") ?? "Max Win"} value={`$${stats.maxWin.toFixed(2)}`} color={c.bullish} />
        <StatCard label={t("stat_max_loss") ?? "Max Loss"} value={`$${stats.maxLoss.toFixed(2)}`} color={c.bearish} />
      </View>

      {/* Consecutive */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <StatCard label={t("stat_consec_wins") ?? "Consec Wins"} value={stats.maxConsecutiveWins.toString()} color={c.bullish} />
        <StatCard label={t("stat_consec_losses") ?? "Consec Losses"} value={stats.maxConsecutiveLosses.toString()} color={c.bearish} />
        <StatCard label={t("stat_gross_profit") ?? "Gross Profit"} value={`$${stats.grossProfit.toFixed(2)}`} color={c.bullish} />
        <StatCard label={t("stat_gross_loss") ?? "Gross Loss"} value={`$${stats.grossLoss.toFixed(2)}`} color={c.bearish} />
      </View>

      {/* Symbol Performance */}
      {stats.symbolPerformance.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("stat_by_symbol") ?? "By Symbol"}
          </Text>
          {stats.symbolPerformance.map((s) => (
            <View key={s.symbol} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>{s.symbol}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{s.trades} trades</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                <Text style={{ color: s.winRate > 50 ? c.bullish : c.bearish, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
                  {s.winRate.toFixed(0)}%
                </Text>
                <Text style={{ color: s.pnl >= 0 ? c.bullish : c.bearish, fontSize: 12, fontFamily: "Inter_700Bold" }}>
                  ${s.pnl.toFixed(2)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Direction Performance */}
      {stats.directionPerformance.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("stat_by_direction") ?? "By Direction"}
          </Text>
          {stats.directionPerformance.map((d) => (
            <View key={d.direction} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <Text style={{ color: d.direction === "BUY" ? c.bullish : c.bearish, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                  {d.direction}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{d.trades} trades</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                <Text style={{ color: d.winRate > 50 ? c.bullish : c.bearish, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
                  {d.winRate.toFixed(0)}%
                </Text>
                <Text style={{ color: d.pnl >= 0 ? c.bullish : c.bearish, fontSize: 12, fontFamily: "Inter_700Bold" }}>
                  ${d.pnl.toFixed(2)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Monthly P&L */}
      {stats.monthlyPnL.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("stat_monthly") ?? "Monthly P&L"}
          </Text>
          {stats.monthlyPnL.map((m) => (
            <View key={m.month} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_500Medium" }}>{m.month}</Text>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Text style={{ color: c.bullish, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>+${m.profit.toFixed(2)}</Text>
                <Text style={{ color: c.bearish, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>-${m.loss.toFixed(2)}</Text>
                <Text style={{ color: (m.profit - m.loss) >= 0 ? c.bullish : c.bearish, fontSize: 12, fontFamily: "Inter_700Bold" }}>
                  ${(m.profit - m.loss).toFixed(2)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

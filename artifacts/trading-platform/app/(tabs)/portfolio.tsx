import { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { Card } from "@/components/Card";
import { Sparkline } from "@/components/Sparkline";
import { TopBar } from "@/components/TopBar";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { useSettings } from "@/contexts/SettingsContext";
import { calculateSize } from "@/lib/risk";
import { hapticLight } from "@/lib/haptic";
import { TradeStats } from "@/components/TradeStats";
import { formatMoney, formatPrice, formatPercent, formatRelative } from "@/lib/format";
import { useLivePrices } from "@/contexts/LivePriceContext";
import { symbolMeta } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";

type ActiveTab = "open" | "closed";

export default function PortfolioScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { paperTrades, closePaperTrade } = useJournal();
  const { accountSize, riskPercent, setAccountSize, setRiskPercent } = useSettings();
  const [activeTab, setActiveTab] = useState<ActiveTab>("open");

  const open = paperTrades.filter((p) => p.status === "OPEN");
  const closed = paperTrades.filter((p) => p.status === "CLOSED");

  const { quotes } = useLivePrices();
  const livePrices: Record<string, number> = Object.fromEntries([...quotes.entries()].map(([sym, q]) => [sym, q.price]));

  const closedPnL = closed.reduce((s, p) => s + (p.pnl ?? 0), 0);

  const livePnL = useMemo(() => {
    let total = 0;
    for (const p of open) {
      const currentPrice = livePrices[p.symbol] ?? p.entry;
      const dir = p.direction === "BUY" ? 1 : -1;
      total += (currentPrice - p.entry) * dir * symbolMeta(p.symbol).contractSize * p.size;
    }
    return total;
  }, [open, livePrices]);

  const totalEquity = accountSize + closedPnL + livePnL;
  const totalReturn = closedPnL + livePnL;
  const returnPct = accountSize > 0 ? (totalReturn / accountSize) * 100 : 0;

  const equitySpark = useMemo(() => {
    let eq = accountSize;
    const out: number[] = [eq];
    for (const trade of closed) { eq += trade.pnl ?? 0; out.push(eq); }
    out.push(eq + livePnL);
    return out.length > 1 ? out : [accountSize, accountSize];
  }, [closed, accountSize, livePnL]);

  const handleClose = useCallback(
    (tradeId: string, symbol: string, entry: number, direction: "BUY" | "SELL", size: number) => {
      const currentPrice = livePrices[symbol] ?? entry;
      const dir = direction === "BUY" ? 1 : -1;
      const pnl = (currentPrice - entry) * dir * symbolMeta(symbol as MarketSymbol).contractSize * size;
      closePaperTrade(tradeId, pnl);
    },
    [livePrices, closePaperTrade],
  );

  const winRate = closed.length > 0 ? (closed.filter((p) => (p.pnl ?? 0) > 0).length / closed.length) * 100 : 0;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "المحفظة" : "Portfolio"} />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>

        {/* Equity Card */}
        <View style={{ paddingHorizontal: 16, paddingTop: 16, marginBottom: 16 }}>
          <Card padding={16}>
            <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "flex-start" }]}>
              <View>
                <Text style={[styles.equityLabel, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
                  {language === "ar" ? "إجمالي رأس المال" : "Total Equity"}
                </Text>
                <Text style={[styles.equityValue, { color: c.foreground, fontFamily: "Inter_700Bold" }]}>
                  {formatMoney(totalEquity)}
                </Text>
                <View style={[styles.returnRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                  <Feather name={totalReturn >= 0 ? "trending-up" : "trending-down"} size={12} color={totalReturn >= 0 ? c.bullish : c.bearish} />
                  <Text style={[styles.returnText, { color: totalReturn >= 0 ? c.bullish : c.bearish, fontFamily: "Inter_600SemiBold" }]}>
                    {totalReturn >= 0 ? "+" : ""}{formatMoney(totalReturn)} ({returnPct >= 0 ? "+" : ""}{returnPct.toFixed(2)}%)
                  </Text>
                </View>
              </View>
              <Sparkline values={equitySpark} width={100} height={50} />
            </View>

            {/* Stats grid */}
            <View style={[styles.statsGrid, { borderTopColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <StatCell label={language === "ar" ? "مفتوحة" : "Open"} value={String(open.length)} c={c} />
              <StatCell label={language === "ar" ? "مغلقة" : "Closed"} value={String(closed.length)} c={c} />
              <StatCell label={language === "ar" ? "ربح/خسارة مباشر" : "Live P&L"} value={formatMoney(livePnL)} c={c} color={livePnL >= 0 ? c.bullish : c.bearish} />
              <StatCell label={language === "ar" ? "نسبة النجاح" : "Win Rate"} value={`${winRate.toFixed(0)}%`} c={c} color={winRate >= 50 ? c.bullish : c.bearish} />
            </View>
          </Card>
        </View>

        {/* Tab Switcher */}
        <View style={[styles.tabRow, { borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row", paddingHorizontal: 16 }]}>
          {([["open", language === "ar" ? "مفتوحة" : "Active", open.length], ["closed", language === "ar" ? "مغلقة" : "Closed", closed.length]] as [ActiveTab, string, number][]).map(([id, label, count]) => {
            const active = activeTab === id;
            return (
              <Pressable key={id} onPress={() => setActiveTab(id)} style={[styles.tabBtn, { borderBottomColor: active ? c.primary : "transparent" }]}>
                <Text style={[styles.tabText, { color: active ? c.primary : c.mutedForeground, fontFamily: isRTL ? (active ? "Cairo_700Bold" : "Cairo_400Regular") : (active ? "Inter_700Bold" : "Inter_400Regular") }]}>
                  {label}
                </Text>
                <View style={[styles.countBadge, { backgroundColor: active ? c.primary : c.muted }]}>
                  <Text style={[styles.countText, { color: active ? c.primaryForeground : c.mutedForeground }]}>{count}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Trades List */}
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          {activeTab === "open" ? (
            open.length === 0 ? (
              <EmptyState message={language === "ar" ? "لا توجد صفقات مفتوحة" : "No open trades"} c={c} isRTL={isRTL} />
            ) : (
              <Card padding={0}>
                {open.map((p, i) => {
                  const currentPrice = livePrices[p.symbol] ?? p.entry;
                  const dir = p.direction === "BUY" ? 1 : -1;
                  const pnl = (currentPrice - p.entry) * dir * symbolMeta(p.symbol as MarketSymbol).contractSize * p.size;
                  const pnlPct = p.entry !== 0 ? ((currentPrice - p.entry) / p.entry) * dir * 100 : 0;
                  return (
                    <View key={p.id} style={[styles.tradeRow, { borderBottomWidth: i === open.length - 1 ? 0 : 1, borderBottomColor: c.border }]}>
                      <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }]}>
                        <View style={[{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }]}>
                          <Text style={[styles.tradeName, { color: c.foreground, fontFamily: "Inter_700Bold" }]}>{p.symbol}</Text>
                          <View style={[styles.dirBadge, { backgroundColor: p.direction === "BUY" ? c.bullish + "22" : c.bearish + "22" }]}>
                            <Text style={[styles.dirText, { color: p.direction === "BUY" ? c.bullish : c.bearish }]}>{p.direction}</Text>
                          </View>
                        </View>
                        <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                          <Text style={[styles.pnlText, { color: pnl >= 0 ? c.bullish : c.bearish, fontFamily: "Inter_700Bold" }]}>{formatMoney(pnl)}</Text>
                          <Text style={[styles.pnlPct, { color: c.mutedForeground }]}>{formatPrice(p.symbol, currentPrice)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)</Text>
                        </View>
                      </View>
                      <View style={[styles.levelRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                        <LevelBadge label={t("entry")} value={formatPrice(p.symbol as MarketSymbol, p.entry)} c={c} />
                        <LevelBadge label={t("sl")} value={formatPrice(p.symbol as MarketSymbol, p.sl)} c={c} color={c.bearish} />
                        <LevelBadge label={t("tp1")} value={formatPrice(p.symbol as MarketSymbol, p.tp1)} c={c} color={c.bullish} />
                        <Pressable
                          onPress={() => { hapticLight(); handleClose(p.id, p.symbol, p.entry, p.direction as "BUY" | "SELL", p.size); }}
                          style={[styles.closeBtn, { backgroundColor: c.primary + "18", borderColor: c.primary }]}
                        >
                          <Text style={[styles.closeBtnText, { color: c.primary, fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold" }]}>
                            {language === "ar" ? "إغلاق" : "Close"}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </Card>
            )
          ) : (
            closed.length === 0 ? (
              <EmptyState message={language === "ar" ? "لا توجد صفقات مغلقة" : "No closed trades yet"} c={c} isRTL={isRTL} />
            ) : (
              <Card padding={0}>
                {closed.slice(0, 15).map((p, i) => (
                  <View key={p.id} style={[styles.tradeRow, { borderBottomWidth: i === Math.min(14, closed.length - 1) ? 0 : 1, borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }]}>
                    <View>
                      <Text style={[styles.tradeName, { color: c.foreground, fontFamily: "Inter_700Bold" }]}>{p.symbol} · {p.direction}</Text>
                      <Text style={[styles.tradeTime, { color: c.mutedForeground }]}>{formatRelative(p.closeTime ?? p.openTime, language)}</Text>
                    </View>
                    <Text style={[styles.pnlText, { color: (p.pnl ?? 0) >= 0 ? c.bullish : c.bearish, fontFamily: "Inter_700Bold" }]}>{formatMoney(p.pnl ?? 0)}</Text>
                  </View>
                ))}
              </Card>
            )
          )}
        </View>

        {/* Trade Statistics */}
        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
          <Text style={[styles.sectionTitle, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold", marginBottom: 10 }]}>
            {language === "ar" ? "الإحصائيات" : "Statistics"}
          </Text>
          <TradeStats />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCell({ label, value, c, color }: { label: string; value: string; c: any; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={{ color: c.mutedForeground, fontSize: 9, fontFamily: "Inter_400Regular", textAlign: "center" }}>{label}</Text>
      <Text style={{ color: color ?? c.foreground, fontFamily: "Inter_700Bold", fontSize: 13, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function LevelBadge({ label, value, c, color }: { label: string; value: string; c: any; color?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 3 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{label}:</Text>
      <Text style={{ color: color ?? c.foreground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{value}</Text>
    </View>
  );
}

function EmptyState({ message, c, isRTL }: { message: string; c: any; isRTL: boolean }) {
  return (
    <View style={{ paddingVertical: 48, alignItems: "center", gap: 12 }}>
      <Feather name="inbox" size={32} color={c.mutedForeground} />
      <Text style={{ color: c.mutedForeground, fontSize: 13, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  equityLabel: { fontSize: 11, marginBottom: 4 },
  equityValue: { fontSize: 28 },
  returnRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  returnText: { fontSize: 12 },
  statsGrid: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 14, justifyContent: "space-around" },
  tabRow: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  tabBtn: { paddingVertical: 12, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 6, borderBottomWidth: 2 },
  tabText: { fontSize: 14 },
  countBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  countText: { fontSize: 10, fontFamily: "Inter_700Bold" },
  tradeRow: { paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  tradeName: { fontSize: 14 },
  dirBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  dirText: { fontSize: 9, fontFamily: "Inter_700Bold" },
  pnlText: { fontSize: 14 },
  pnlPct: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 1 },
  levelRow: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  tradeTime: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2 },
  closeBtn: { marginLeft: "auto", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  closeBtnText: { fontSize: 11 },
  sectionTitle: { fontSize: 16 },
});

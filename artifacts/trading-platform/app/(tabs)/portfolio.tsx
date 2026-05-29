import { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { Section } from "@/components/Section";
import { Sparkline } from "@/components/Sparkline";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { useSettings } from "@/contexts/SettingsContext";
import { calculateSize } from "@/lib/risk";
import { formatMoney, formatPrice, formatPercent, formatRelative } from "@/lib/format";
import { fetchQuote, subscribeLivePrice, type QuotePayload } from "@/lib/dataProviders";
import { symbolMeta } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";

export default function PortfolioScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { paperTrades, closePaperTrade } = useJournal();
  const { accountSize, riskPercent, setAccountSize, setRiskPercent } = useSettings();

  const open = paperTrades.filter((p) => p.status === "OPEN");
  const closed = paperTrades.filter((p) => p.status === "CLOSED");

  // Live prices keyed by symbol — real data from InstaForex/Binance via API
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [liveSources, setLiveSources] = useState<Record<string, string>>({});

  // Get unique symbols in open positions
  const openSymbols = useMemo(
    () => Array.from(new Set(open.map((p) => p.symbol))) as MarketSymbol[],
    [open],
  );

  // Fetch quotes immediately when open positions change
  useEffect(() => {
    for (const sym of openSymbols) {
      fetchQuote(sym).then((q) => {
        if (q?.price) {
          setLivePrices((prev) => ({ ...prev, [sym]: q.price }));
          setLiveSources((prev) => ({ ...prev, [sym]: q.source }));
        }
      });
    }
  }, [openSymbols]);

  // Subscribe to live price updates for open positions
  useEffect(() => {
    if (!openSymbols.length) return;
    const unsubs = openSymbols.map((sym) =>
      subscribeLivePrice(sym, (q: QuotePayload) => {
        setLivePrices((prev) => ({ ...prev, [sym]: q.price }));
        setLiveSources((prev) => ({ ...prev, [sym]: q.source }));
      }),
    );
    return () => unsubs.forEach((fn) => fn());
  }, [openSymbols]);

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

  const equitySpark = useMemo(() => {
    let eq = accountSize;
    const out: number[] = [eq];
    for (const trade of closed) {
      eq += trade.pnl ?? 0;
      out.push(eq);
    }
    out.push(eq + livePnL);
    return out.length > 1 ? out : [accountSize, accountSize];
  }, [closed, accountSize, livePnL]);

  // Manual close handler using current live price
  const handleClose = useCallback(
    (tradeId: string, symbol: string, entry: number, direction: "BUY" | "SELL", size: number) => {
      const currentPrice = livePrices[symbol] ?? entry;
      const dir = direction === "BUY" ? 1 : -1;
      const pnl = (currentPrice - entry) * dir * symbolMeta(symbol as MarketSymbol).contractSize * size;
      closePaperTrade(tradeId, pnl);
    },
    [livePrices, closePaperTrade],
  );

  // Position sizing inputs
  const [calcSymbol, setCalcSymbol] = useState<MarketSymbol>("XAUUSD");
  const [calcEntry, setCalcEntry] = useState("");
  const [calcSL, setCalcSL] = useState("");
  const [calcTP, setCalcTP] = useState("");

  const calcSize = useMemo(() => {
    const e = Number(calcEntry);
    const s = Number(calcSL);
    const tp = Number(calcTP);
    if (!e || !s || !tp || e === s) return null;
    return calculateSize(calcSymbol, e, s, tp, { accountSize, riskPercent });
  }, [calcEntry, calcSL, calcTP, accountSize, riskPercent, calcSymbol]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>
            {t("tab_portfolio")}
          </Text>
        </View>

        {/* Equity card */}
        <View style={{ paddingHorizontal: 16, marginBottom: 14 }}>
          <Card padding={16}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{t("portfolio_equity")}</Text>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 26, marginTop: 4 }}>
                  {formatMoney(totalEquity)}
                </Text>
                <Text style={{
                  color: livePnL + closedPnL >= 0 ? c.bullish : c.bearish,
                  fontSize: 12, marginTop: 4, fontFamily: "Inter_600SemiBold",
                }}>
                  {formatMoney(livePnL + closedPnL)} ({formatPercent(((livePnL + closedPnL) / accountSize) * 100)})
                </Text>
              </View>
              <Sparkline values={equitySpark} width={100} height={50} />
            </View>

            {/* Stats row */}
            <View style={{ flexDirection: "row", marginTop: 12, gap: 16 }}>
              <StatItem label="Open" value={String(open.length)} c={c} />
              <StatItem label="Closed" value={String(closed.length)} c={c} />
              <StatItem label="Live P&L" value={formatMoney(livePnL)} c={c}
                valueColor={livePnL >= 0 ? c.bullish : c.bearish} />
              <StatItem label="Realized" value={formatMoney(closedPnL)} c={c}
                valueColor={closedPnL >= 0 ? c.bullish : c.bearish} />
            </View>
          </Card>
        </View>

        {/* Open trades */}
        <Section title={t("portfolio_open")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={0}>
              {open.length === 0 ? (
                <View style={{ padding: 24, alignItems: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{t("portfolio_no_open")}</Text>
                </View>
              ) : (
                open.map((p, i) => {
                  const currentPrice = livePrices[p.symbol] ?? p.entry;
                  const dir = p.direction === "BUY" ? 1 : -1;
                  const pnl = (currentPrice - p.entry) * dir * symbolMeta(p.symbol as MarketSymbol).contractSize * p.size;
                  const pnlPct = p.entry !== 0 ? ((currentPrice - p.entry) / p.entry) * dir * 100 : 0;
                  const src = liveSources[p.symbol];

                  return (
                    <View key={p.id} style={{
                      paddingHorizontal: 14, paddingVertical: 12,
                      borderBottomWidth: i === open.length - 1 ? 0 : 1,
                      borderBottomColor: c.border,
                    }}>
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
                        <View>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                              {p.symbol}
                            </Text>
                            <View style={{
                              paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
                              backgroundColor: p.direction === "BUY" ? c.bullish + "22" : c.bearish + "22",
                            }}>
                              <Text style={{ color: p.direction === "BUY" ? c.bullish : c.bearish, fontSize: 9, fontWeight: "800" }}>
                                {p.direction}
                              </Text>
                            </View>
                            {src && (
                              <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{src}</Text>
                            )}
                          </View>
                          <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                            {formatRelative(p.openTime, language)} · {p.mode}
                          </Text>
                        </View>
                        <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                          <Text style={{
                            color: pnl >= 0 ? c.bullish : c.bearish,
                            fontFamily: "Inter_700Bold", fontSize: 14,
                          }}>
                            {formatMoney(pnl)}
                          </Text>
                          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
                            {formatPrice(p.symbol as MarketSymbol, currentPrice)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", marginTop: 8, gap: 10, flexWrap: "wrap" }}>
                        <LevelBadge label={t("entry")} value={formatPrice(p.symbol as MarketSymbol, p.entry)} c={c} />
                        <LevelBadge label={t("sl")} value={formatPrice(p.symbol as MarketSymbol, p.sl)} c={c} color={c.bearish} />
                        <LevelBadge label={t("tp1")} value={formatPrice(p.symbol as MarketSymbol, p.tp1)} c={c} color={c.bullish} />
                        <Pressable
                          onPress={() => handleClose(p.id, p.symbol, p.entry, p.direction as "BUY" | "SELL", p.size)}
                          style={{
                            marginLeft: "auto", paddingHorizontal: 10, paddingVertical: 3,
                            borderRadius: 6, backgroundColor: c.primary + "22",
                            borderWidth: 1, borderColor: c.primary,
                          }}
                        >
                          <Text style={{ color: c.primary, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
                            {t("close")}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </View>
        </Section>

        {/* Closed trades */}
        <Section title={t("portfolio_closed")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={0}>
              {closed.length === 0 ? (
                <View style={{ padding: 24, alignItems: "center" }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{t("portfolio_no_closed")}</Text>
                </View>
              ) : (
                closed.slice(0, 10).map((p, i) => (
                  <View key={p.id} style={{
                    paddingHorizontal: 14, paddingVertical: 12,
                    borderBottomWidth: i === Math.min(9, closed.length - 1) ? 0 : 1,
                    borderBottomColor: c.border,
                    flexDirection: isRTL ? "row-reverse" : "row",
                    justifyContent: "space-between", alignItems: "center",
                  }}>
                    <View>
                      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>
                        {p.symbol} · {p.direction}
                      </Text>
                      <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                        {formatRelative(p.closeTime ?? p.openTime, language)}
                      </Text>
                    </View>
                    <Text style={{ color: (p.pnl ?? 0) >= 0 ? c.bullish : c.bearish, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                      {formatMoney(p.pnl ?? 0)}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          </View>
        </Section>

        {/* Position sizing calculator */}
        <Section title={t("portfolio_risk_calc")}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card padding={14}>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
                <NumField label={t("portfolio_account_size")} value={String(accountSize)} onChange={(v) => setAccountSize(Number(v) || 0)} c={c} />
                <NumField label={t("portfolio_risk_percent")} value={String(riskPercent)} onChange={(v) => setRiskPercent(Number(v) || 0)} c={c} />
              </View>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, marginTop: 8 }}>
                <NumField label={t("entry")} value={calcEntry} onChange={setCalcEntry} c={c} />
                <NumField label={t("sl")} value={calcSL} onChange={setCalcSL} c={c} />
                <NumField label={t("tp")} value={calcTP} onChange={setCalcTP} c={c} />
              </View>
              {calcSize ? (
                <View style={{ marginTop: 12, padding: 10, backgroundColor: c.muted, borderRadius: 8 }}>
                  <Row k={t("portfolio_lot_size")} v={calcSize.lotSize.toFixed(4)} c={c} />
                  <Row k={t("portfolio_units")} v={calcSize.units.toFixed(2)} c={c} />
                  <Row k={t("risk_amount")} v={formatMoney(calcSize.riskAmount)} c={c} />
                  <Row k={t("potential_reward")} v={formatMoney(calcSize.potentialReward)} c={c} valueColor={c.bullish} />
                  <Row k="R:R" v={calcSize.stopDistance > 0 ? `1:${(calcSize.potentialReward / calcSize.riskAmount).toFixed(2)}` : "—"} c={c} valueColor={c.primary} />
                </View>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, gap: 6 }}>
                <SymbolView name="info.circle" size={11} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>·</Text>} />
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{calcSymbol} · Live prices from InstaForex</Text>
              </View>
            </Card>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatItem({ label, value, c, valueColor }: { label: string; value: string; c: any; valueColor?: string }) {
  return (
    <View>
      <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{label}</Text>
      <Text style={{ color: valueColor ?? c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>{value}</Text>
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

function NumField({ label, value, onChange, c }: { label: string; value: string; onChange: (v: string) => void; c: any }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 10, marginBottom: 4 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholderTextColor={c.mutedForeground}
        style={{
          backgroundColor: c.muted, color: c.foreground, borderRadius: 8,
          paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, fontFamily: "Inter_600SemiBold",
        }}
      />
    </View>
  );
}

function Row({ k, v, c, valueColor }: { k: string; v: string; c: any; valueColor?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{k}</Text>
      <Text style={{ color: valueColor ?? c.foreground, fontSize: 12, fontFamily: "Inter_700Bold" }}>{v}</Text>
    </View>
  );
}

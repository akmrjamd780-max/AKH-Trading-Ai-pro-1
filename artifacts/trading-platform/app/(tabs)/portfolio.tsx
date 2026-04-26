import { useMemo, useState } from "react";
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
import { generateCandles } from "@/lib/mockData";
import { symbolMeta } from "@/lib/symbols";

export default function PortfolioScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { paperTrades, closePaperTrade } = useJournal();
  const { accountSize, riskPercent, setAccountSize, setRiskPercent } = useSettings();

  const open = paperTrades.filter((p) => p.status === "OPEN");
  const closed = paperTrades.filter((p) => p.status === "CLOSED");

  const closedPnL = closed.reduce((s, p) => s + (p.pnl ?? 0), 0);
  const livePnL = useMemo(() => {
    let total = 0;
    for (const p of open) {
      const cs = generateCandles(p.symbol, "M5", 30);
      const last = cs[cs.length - 1].close;
      const dir = p.direction === "BUY" ? 1 : -1;
      total += (last - p.entry) * dir * symbolMeta(p.symbol).contractSize * p.size;
    }
    return total;
  }, [open]);

  const totalEquity = accountSize + closedPnL + livePnL;
  const equitySpark = useMemo(() => {
    let eq = accountSize;
    const out: number[] = [eq];
    for (const t of closed) {
      eq += t.pnl ?? 0;
      out.push(eq);
    }
    out.push(eq + livePnL);
    return out.length > 1 ? out : [accountSize, accountSize];
  }, [closed, accountSize, livePnL]);

  // Position sizing inputs
  const [calcEntry, setCalcEntry] = useState("");
  const [calcSL, setCalcSL] = useState("");
  const [calcTP, setCalcTP] = useState("");
  const calcSize = useMemo(() => {
    const e = Number(calcEntry);
    const s = Number(calcSL);
    const tp = Number(calcTP);
    if (!e || !s || !tp || e === s) return null;
    return calculateSize("XAUUSD", e, s, tp, { accountSize, riskPercent });
  }, [calcEntry, calcSL, calcTP, accountSize, riskPercent]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>{t("tab_portfolio")}</Text>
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
                <Text
                  style={{
                    color: livePnL + closedPnL >= 0 ? c.bullish : c.bearish,
                    fontSize: 12,
                    marginTop: 4,
                    fontFamily: "Inter_600SemiBold",
                  }}
                >
                  {formatMoney(livePnL + closedPnL)} ({formatPercent(((livePnL + closedPnL) / accountSize) * 100)})
                </Text>
              </View>
              <Sparkline values={equitySpark} width={100} height={50} />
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
                  const cs = generateCandles(p.symbol, "M5", 30);
                  const last = cs[cs.length - 1].close;
                  const dir = p.direction === "BUY" ? 1 : -1;
                  const pnl =
                    (last - p.entry) * dir * symbolMeta(p.symbol).contractSize * p.size;
                  return (
                    <View
                      key={p.id}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        borderBottomWidth: i === open.length - 1 ? 0 : 1,
                        borderBottomColor: c.border,
                      }}
                    >
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
                        <View>
                          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                            {p.symbol} • {p.direction}
                          </Text>
                          <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                            {formatRelative(p.openTime, language)} • {p.mode}
                          </Text>
                        </View>
                        <View style={{ alignItems: isRTL ? "flex-start" : "flex-end" }}>
                          <Text
                            style={{
                              color: pnl >= 0 ? c.bullish : c.bearish,
                              fontFamily: "Inter_700Bold",
                              fontSize: 14,
                            }}
                          >
                            {formatMoney(pnl)}
                          </Text>
                          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{formatPrice(p.symbol, last)}</Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", marginTop: 8, gap: 12 }}>
                        <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
                          {t("entry")}: {formatPrice(p.symbol, p.entry)}
                        </Text>
                        <Text style={{ color: c.bearish, fontSize: 10 }}>
                          {t("sl")}: {formatPrice(p.symbol, p.sl)}
                        </Text>
                        <Text style={{ color: c.bullish, fontSize: 10 }}>
                          {t("tp1")}: {formatPrice(p.symbol, p.tp1)}
                        </Text>
                        <Pressable onPress={() => closePaperTrade(p.id, pnl)} style={{ marginLeft: "auto" }}>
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
                  <View
                    key={p.id}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      borderBottomWidth: i === Math.min(9, closed.length - 1) ? 0 : 1,
                      borderBottomColor: c.border,
                      flexDirection: isRTL ? "row-reverse" : "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <View>
                      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 13 }}>
                        {p.symbol} • {p.direction}
                      </Text>
                      <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
                        {formatRelative(p.closeTime ?? p.openTime, language)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: (p.pnl ?? 0) >= 0 ? c.bullish : c.bearish,
                        fontFamily: "Inter_700Bold",
                        fontSize: 14,
                      }}
                    >
                      {formatMoney(p.pnl ?? 0)}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          </View>
        </Section>

        {/* Position sizing */}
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
                </View>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, gap: 6 }}>
                <SymbolView name="info.circle" size={11} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>·</Text>} />
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>XAUUSD</Text>
              </View>
            </Card>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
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
          backgroundColor: c.muted,
          color: c.foreground,
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 8,
          fontSize: 13,
          fontFamily: "Inter_600SemiBold",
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

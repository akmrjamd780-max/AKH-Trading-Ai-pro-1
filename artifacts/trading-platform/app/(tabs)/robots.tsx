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
import { useEngines } from "@/contexts/EnginesContext";
import { EngineDetailCard } from "@/components/EngineDetailCard";
import { formatPrice } from "@/lib/format";
import { symbolMeta, ALL_SYMBOLS } from "@/lib/symbols";
import type { MarketSymbol, Timeframe } from "@/lib/types";
import { Dropdown } from "@/components/Dropdown";
import type { EngineConfig } from "@/lib/engineModels";

const TFS = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
const MODES = [{ value: "scalp" as const, label: "Scalp" }, { value: "swing" as const, label: "Swing" }];

// ─────────────────────── Sub-tab types ───────────────────────
type MainTab = "analysis" | "engines" | "bots";

// ─────────────────────── Legacy EngineCard (analysis tab) ───────────────────────
function EngineCard({ signal, symbol, c, language, isRTL }: {
  signal: EngineSignal; symbol: MarketSymbol; c: any; language: string; isRTL: boolean;
}) {
  const dir = signal.direction;
  const dirColor = dir === "BUY" ? c.bullish : dir === "SELL" ? c.bearish : c.mutedForeground;
  const dirText = language === "ar" ? (dir === "BUY" ? "شراء" : dir === "SELL" ? "بيع" : "محايد") : dir;
  return (
    <View style={[styles.engineCard, { backgroundColor: c.card, borderColor: dirColor + "33", borderWidth: 1.5 }]}>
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
        {[
          { label: language === "ar" ? "الدخول" : "Entry", value: formatPrice(symbol, signal.entry), color: c.foreground },
          { label: "SL", value: formatPrice(symbol, signal.sl), color: c.bearish },
          { label: language === "ar" ? "الربح" : "TP", value: formatPrice(symbol, signal.tp1), color: c.bullish },
          { label: "R:R", value: signal.rr.toFixed(1), color: c.primary },
        ].map((item) => (
          <View key={item.label} style={{ flex: 1, backgroundColor: c.muted + "40", borderRadius: 8, padding: 6 }}>
            <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>{item.label}</Text>
            <Text style={{ color: item.color, fontFamily: "Inter_700Bold", fontSize: 11 }}>{item.value}</Text>
          </View>
        ))}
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
  return (
    <View style={{ marginBottom: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 3 }}>
        <Text style={{ color: c.foreground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{label}</Text>
        <Text style={{ color, fontSize: 10, fontWeight: "700" }}>{Math.round(value)}%</Text>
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
        <Text style={{ color: c.mutedForeground, fontSize: 8, marginTop: 1 }}>{language === "ar" ? "النظام السوقي" : "Market Regime"}</Text>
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
        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{language === "ar" ? "النتيجة:" : "Final:"} {t.final_score}%</Text>
        <Text style={{ color: t.veto ? c.bearish : c.bullish, fontSize: 9, fontWeight: "700" }}>
          {t.veto ? (language === "ar" ? "مرفوض" : "VETO") : (language === "ar" ? "مقبول" : "OK")}
        </Text>
      </View>
    </View>
  );
}

// ─────────────────────── Signal Log ───────────────────────
function SignalLog({ configs, c, language, isRTL }: { configs: EngineConfig[]; c: any; language: string; isRTL: boolean }) {
  const ar = language === "ar";
  const [filterTf, setFilterTf] = useState<string>("all");
  const allHistory = configs.flatMap((cfg) =>
    (cfg.signalHistory ?? []).map((sig) => ({ ...sig, engineName: ar ? cfg.nameAr : cfg.name, engineId: cfg.id }))
  ).sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);

  const filtered = filterTf === "all" ? allHistory : allHistory.filter((h) => h.timeframe === filterTf);

  const tfs = ["all", ...Array.from(new Set(allHistory.map((h) => h.timeframe)))];

  return (
    <View>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", marginBottom: 10, gap: 6 }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12, flex: 1 }}>
          {ar ? "سجل الإشارات" : "Signal Log"}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: "row", gap: 4 }}>
            {tfs.map((tf) => (
              <Pressable key={tf} onPress={() => setFilterTf(tf)} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: filterTf === tf ? c.primary : c.muted + "40", borderWidth: 1, borderColor: filterTf === tf ? c.primary + "60" : c.border }}>
                <Text style={{ color: filterTf === tf ? c.primaryForeground : c.mutedForeground, fontSize: 9 }}>{tf === "all" ? (ar ? "الكل" : "All") : tf}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
      {filtered.length === 0 ? (
        <View style={{ padding: 20, alignItems: "center", borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
          <Feather name="clock" size={24} color={c.mutedForeground} />
          <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 8 }}>
            {ar ? "لا توجد إشارات مسجلة بعد" : "No signals logged yet"}
          </Text>
        </View>
      ) : (
        filtered.map((sig, i) => {
          const dirColor = sig.direction === "BUY" ? c.bullish : sig.direction === "SELL" ? c.bearish : c.mutedForeground;
          const dirText = ar ? (sig.direction === "BUY" ? "شراء" : sig.direction === "SELL" ? "بيع" : "محايد") : sig.direction;
          const timeAgo = Math.round((Date.now() - sig.timestamp) / 60000);
          const tp1Hit = sig.tp1Hit;
          const tp2Hit = sig.tp2Hit;
          return (
            <View key={i} style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: dirColor + "25", marginBottom: 5, gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dirColor }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 10 }}>{sig.engineName}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{sig.timeframe} · {timeAgo < 60 ? `${timeAgo}m ago` : `${Math.round(timeAgo / 60)}h ago`}</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: dirColor, fontFamily: "Inter_700Bold", fontSize: 11 }}>{dirText}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: 8 }}>{sig.confidence}%</Text>
              </View>
              {(tp1Hit || tp2Hit) && (
                <View style={{ gap: 2 }}>
                  {tp1Hit && <View style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, backgroundColor: c.bullish + "20" }}><Text style={{ color: c.bullish, fontSize: 8 }}>TP1</Text></View>}
                  {tp2Hit && <View style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, backgroundColor: c.bullish + "20" }}><Text style={{ color: c.bullish, fontSize: 8 }}>TP2</Text></View>}
                </View>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

// ─────────────────────── Engines Tab Content ───────────────────────
function EnginesTabContent({ c, language, isRTL }: { c: any; language: string; isRTL: boolean }) {
  const ar = language === "ar";
  const { engines, startEngine, stopEngine, refreshEngine, updateEngine, activeCount, globalBusy } = useEngines();
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "stopped">("all");

  const filtered = engines.filter((e) => filterStatus === "all" || e.status === filterStatus);

  return (
    <View>
      {/* Stats banner */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, marginBottom: 12 }}>
        <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
          <Text style={{ color: c.primary, fontFamily: "Inter_700Bold", fontSize: 18 }}>{activeCount}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "نشط" : "Active"}</Text>
        </View>
        <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>{engines.length}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "الكل" : "Total"}</Text>
        </View>
        <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
          <Text style={{ color: c.bullish, fontFamily: "Inter_700Bold", fontSize: 18 }}>
            {engines.filter((e) => e.lastSignal?.direction === "BUY").length}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "شراء" : "BUY"}</Text>
        </View>
        <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
          <Text style={{ color: c.bearish, fontFamily: "Inter_700Bold", fontSize: 18 }}>
            {engines.filter((e) => e.lastSignal?.direction === "SELL").length}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "بيع" : "SELL"}</Text>
        </View>
      </View>

      {/* Filter row */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6, marginBottom: 12 }}>
        {(["all", "active", "stopped"] as const).map((f) => (
          <Pressable key={f} onPress={() => setFilterStatus(f)} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: filterStatus === f ? c.primary : c.muted + "40", borderWidth: 1, borderColor: filterStatus === f ? c.primary + "60" : c.border }}>
            <Text style={{ color: filterStatus === f ? c.primaryForeground : c.mutedForeground, fontSize: 10 }}>
              {f === "all" ? (ar ? "الكل" : "All") : f === "active" ? (ar ? "نشط" : "Active") : (ar ? "متوقف" : "Stopped")}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Engine cards */}
      {filtered.map((eng) => (
        <EngineDetailCard
          key={eng.id}
          config={eng}
          onStart={() => startEngine(eng.id)}
          onStop={() => stopEngine(eng.id)}
          onRefresh={() => refreshEngine(eng.id)}
          onUpdate={(patch) => updateEngine(eng.id, patch)}
          busy={globalBusy}
        />
      ))}

      {/* Signal log */}
      <View style={{ marginTop: 16 }}>
        <SignalLog configs={engines} c={c} language={language} isRTL={isRTL} />
      </View>
    </View>
  );
}

// ─────────────────────── Bots Tab Content ───────────────────────
function BotsTabContent({ c, language, isRTL }: { c: any; language: string; isRTL: boolean }) {
  const ar = language === "ar";
  const { bots, startEngine, stopEngine, refreshEngine, updateEngine, globalBusy } = useEngines();
  const activeBots = bots.filter((b) => b.status === "active").length;

  return (
    <View>
      {/* Stats banner */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, marginBottom: 12 }}>
        <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
          <Text style={{ color: c.primary, fontFamily: "Inter_700Bold", fontSize: 18 }}>{activeBots}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "بوت نشط" : "Active"}</Text>
        </View>
        <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>{bots.length}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "إجمالي البوتات" : "Total"}</Text>
        </View>
      </View>

      {/* Info box */}
      <View style={{ padding: 10, borderRadius: 10, backgroundColor: c.primary + "10", borderWidth: 1, borderColor: c.primary + "30", marginBottom: 12 }}>
        <Text style={{ color: c.primary, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>
          {ar ? "البوتات محاكاة خوارزمية — لا تنفذ صفقات حقيقية" : "Bots are algorithmic simulations — no real trades executed"}
        </Text>
      </View>

      {/* Bot cards */}
      {bots.map((bot) => (
        <EngineDetailCard
          key={bot.id}
          config={bot}
          onStart={() => startEngine(bot.id)}
          onStop={() => stopEngine(bot.id)}
          onRefresh={() => refreshEngine(bot.id)}
          onUpdate={(patch) => updateEngine(bot.id, patch)}
          busy={globalBusy}
        />
      ))}

      {/* Signal log */}
      <View style={{ marginTop: 16 }}>
        <SignalLog configs={bots} c={c} language={language} isRTL={isRTL} />
      </View>
    </View>
  );
}

// ─────────────────────── Analysis Tab Content (existing) ───────────────────────
function AnalysisTabContent({ c, language, isRTL }: { c: any; language: string; isRTL: boolean }) {
  const { selectedSymbol } = useSelectedSymbol();
  const { quotes } = useLivePrices();
  const [tf, setTf] = useState("H1");
  const [mode, setMode] = useState<"scalp" | "swing">("scalp");
  const { data, busy, error, refresh } = useAnalytics(selectedSymbol, tf as any, mode, true);

  const activeSignals = useMemo(() => getActiveSignals(data), [data]);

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

  return (
    <View>
      {/* Toolbar */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border, marginBottom: 10 }}>
        <Dropdown value={tf} onChange={setTf} width={58} options={TFS.map((t) => ({ value: t, label: t }))} />
        <Dropdown value={mode} onChange={setMode} width={80} options={MODES} />
        <View style={{ flex: 1 }} />
        <Pressable onPress={refresh} disabled={busy} style={{ padding: 6, borderRadius: 8, backgroundColor: c.primary + "18" }}>
          {busy ? <ActivityIndicator size="small" color={c.primary} /> : <Feather name="refresh-cw" size={14} color={c.primary} />}
        </Pressable>
      </View>

      {/* Live price */}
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

      {error && (
        <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.bearish + "12", borderWidth: 1, borderColor: c.bearish + "33", marginBottom: 12 }}>
          <Text style={{ color: c.bearish, fontSize: 11 }}>{error}</Text>
        </View>
      )}

      {data && (
        <>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, marginBottom: 10 }}>
            <View style={{ flex: 1 }}>
              <RegimeBadge analysis={data} c={c} language={language} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ padding: 8, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center" }}>
                <Text style={{ color: c.mutedForeground, fontSize: 8, marginBottom: 2 }}>{language === "ar" ? "القرار" : "Decision"}</Text>
                <Text style={{ color: data.decision.action === "BUY" ? c.bullish : data.decision.action === "SELL" ? c.bearish : c.mutedForeground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                  {data.decision.action}
                </Text>
                <Text style={{ color: c.primary, fontSize: 9, marginTop: 1 }}>
                  {data.decision.confidence}% · {getQualityLabel(data.decision.quality, language as "en" | "ar")}
                </Text>
              </View>
            </View>
          </View>

          <TimeframeArb analysis={data} c={c} language={language} />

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

          <View style={{ padding: 10, borderRadius: 10, backgroundColor: c.primary + "10", borderWidth: 1, borderColor: c.primary + "30", marginBottom: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: data.confluence.overall > 60 ? c.bullish : data.confluence.overall < 40 ? c.bearish : c.mutedForeground, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: data.confluence.overall > 60 ? c.bullish : data.confluence.overall < 40 ? c.bearish : c.mutedForeground, fontFamily: "Inter_700Bold", fontSize: 12 }}>{data.confluence.overall}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>{language === "ar" ? "التوافق الشامل" : "Overall Confluence"}</Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9 }}>
                {data.confluence.overall > 60 ? (language === "ar" ? "متوافقة قوية" : "Strong alignment")
                  : data.confluence.overall < 40 ? (language === "ar" ? "متوافقة ضعيفة" : "Weak alignment")
                  : (language === "ar" ? "متوافقة متوسطة" : "Moderate alignment")}
              </Text>
            </View>
          </View>

          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12, marginBottom: 8, marginTop: 4 }}>
            {language === "ar" ? "الإشارات النشطة" : "Active Engine Signals"}
          </Text>
          {activeSignals.length === 0 ? (
            <View style={{ padding: 16, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center", marginBottom: 10 }}>
              <Feather name="pause-circle" size={24} color={c.mutedForeground} />
              <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 6 }}>{language === "ar" ? "لا توجد إشارات نشطة" : "No active signals"}</Text>
            </View>
          ) : (
            activeSignals.map((s) => (
              <EngineCard key={s.engine} signal={s} symbol={selectedSymbol} c={c} language={language} isRTL={isRTL} />
            ))
          )}

          {data.validation.warnings.length > 0 && (
            <View style={{ marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: "#F59E0B12", borderWidth: 1, borderColor: "#F59E0B33" }}>
              <Text style={{ color: "#F59E0B", fontFamily: "Inter_700Bold", fontSize: 10, marginBottom: 4 }}>{language === "ar" ? "تحذيرات" : "Warnings"}</Text>
              {data.validation.warnings.map((w, i) => (
                <Text key={i} style={{ color: "#F59E0B", fontSize: 9 }}>{"\u2022 "}{w}</Text>
              ))}
            </View>
          )}
        </>
      )}

      {/* Top movers */}
      <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15, marginBottom: 10, marginTop: 20 }}>
        {language === "ar" ? "أكثر الرموز تحركاً" : "Top Movers"}
      </Text>
      {topMovers.slice(0, 8).map(({ sym, price, changePct, meta }) => {
        const isUp = changePct >= 0;
        const catColor = meta.category === "metals" ? "#F59E0B" : meta.category === "crypto" ? "#8B5CF6" : meta.category === "indices" ? "#3B82F6" : "#10B981";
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
              <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>{formatPrice(sym as MarketSymbol, price)}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Feather name={isUp ? "arrow-up-right" : "arrow-down-right"} size={11} color={isUp ? c.bullish : c.bearish} />
                <Text style={{ color: isUp ? c.bullish : c.bearish, fontSize: 11, fontWeight: "700" }}>{Math.abs(changePct).toFixed(2)}%</Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ─────────────────────── Main Screen ───────────────────────
export default function DriversScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { activeCount, notificationCount, clearNotifications } = useEngines();
  const [mainTab, setMainTab] = useState<MainTab>("analysis");

  const ar = language === "ar";

  const tabs: { id: MainTab; label: string; labelAr: string; icon: string }[] = [
    { id: "analysis", label: "Analysis", labelAr: "التحليل", icon: "bar-chart-2" },
    { id: "engines", label: "Engines", labelAr: "المحركات", icon: "cpu" },
    { id: "bots", label: "Bots", labelAr: "البوتات", icon: "box" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar
        title={ar ? "المحركات والبوتات" : "Engines & Bots"}
        rightElement={
          notificationCount > 0 ? (
            <Pressable onPress={clearNotifications} style={{ padding: 6 }}>
              <View style={{ position: "relative" }}>
                <Feather name="bell" size={18} color={c.primary} />
                <View style={{ position: "absolute", top: -4, right: -4, width: 14, height: 14, borderRadius: 7, backgroundColor: c.bearish, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 8, fontFamily: "Inter_700Bold" }}>{notificationCount}</Text>
                </View>
              </View>
            </Pressable>
          ) : undefined
        }
      />

      {/* Main Tab Bar */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", paddingHorizontal: 14, paddingVertical: 8, gap: 6, borderBottomWidth: 1, borderBottomColor: c.border }}>
        {tabs.map((tab) => {
          const active = mainTab === tab.id;
          const showBadge = tab.id === "engines" && activeCount > 0;
          return (
            <Pressable key={tab.id} onPress={() => setMainTab(tab.id)} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 7, borderRadius: 10, backgroundColor: active ? c.primary : c.muted + "40", borderWidth: 1, borderColor: active ? c.primary + "60" : c.border, position: "relative" }}>
              <Feather name={tab.icon as any} size={12} color={active ? c.primaryForeground : c.mutedForeground} />
              <Text style={{ color: active ? c.primaryForeground : c.mutedForeground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>
                {ar ? tab.labelAr : tab.label}
              </Text>
              {showBadge && (
                <View style={{ position: "absolute", top: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: c.bullish, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 7, fontFamily: "Inter_700Bold" }}>{activeCount}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Tab Content */}
      <ScrollView contentContainerStyle={{ paddingBottom: 140, paddingHorizontal: 14, paddingTop: 12 }} showsVerticalScrollIndicator={false}>
        {mainTab === "analysis" && <AnalysisTabContent c={c} language={language} isRTL={isRTL} />}
        {mainTab === "engines" && <EnginesTabContent c={c} language={language} isRTL={isRTL} />}
        {mainTab === "bots" && <BotsTabContent c={c} language={language} isRTL={isRTL} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  moverRow: { flexDirection: "row", alignItems: "center", padding: 10, borderRadius: 10, borderWidth: 1, marginBottom: 6 },
  engineCard: { borderRadius: 12, padding: 12, marginBottom: 8 },
});

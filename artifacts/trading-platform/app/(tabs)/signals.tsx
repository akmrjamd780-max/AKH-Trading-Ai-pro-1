import { useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";

import { Card } from "@/components/Card";
import { ConfidenceRing } from "@/components/ConfidenceRing";
import { SignalBadge } from "@/components/SignalBadge";
import { Sparkline } from "@/components/Sparkline";
import { TimeframeBar } from "@/components/TimeframeBar";
import { ModeSwitcher } from "@/components/ModeSwitcher";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { generateCandles } from "@/lib/mockData";
import { ALL_SYMBOLS } from "@/lib/symbols";
import { formatPrice } from "@/lib/format";
import { generateSignalsFor } from "@/lib/strategy";
import type { Direction, Timeframe } from "@/lib/types";

const FILTERS: { key: "ALL" | Direction; labelKey: any }[] = [
  { key: "ALL", labelKey: "all" },
  { key: "BUY", labelKey: "buy" },
  { key: "SELL", labelKey: "sell" },
];

const CONF_LEVELS = [0, 50, 70, 85];

export default function SignalsScreen() {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const { mode, setMode } = useTradingMode();
  const router = useRouter();
  const [tf, setTf] = useState<Timeframe>("H1");
  const [dir, setDir] = useState<"ALL" | Direction>("ALL");
  const [minConf, setMinConf] = useState(0);

  const allSignals = useMemo(() => generateSignalsFor(ALL_SYMBOLS, tf, mode), [tf, mode]);
  const filtered = useMemo(() => {
    return allSignals.filter((s) => {
      if (dir !== "ALL" && s.direction !== dir) return false;
      if (s.confidence < minConf) return false;
      return true;
    });
  }, [allSignals, dir, minConf]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 22 }}>{t("tab_signals")}</Text>
        <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
          {filtered.length} {t("all").toLowerCase()}
        </Text>
      </View>

      <View style={{ paddingVertical: 6 }}>
        <TimeframeBar value={tf} onChange={setTf} />
      </View>
      <View style={{ paddingVertical: 6 }}>
        <ModeSwitcher value={mode} onChange={setMode} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingVertical: 6,
          gap: 8,
          flexDirection: isRTL ? "row-reverse" : "row",
        }}
      >
        {FILTERS.map((f) => {
          const active = dir === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setDir(f.key)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: active ? c.primary : c.card,
                borderWidth: 1,
                borderColor: active ? c.primary : c.border,
              }}
            >
              <Text
                style={{
                  color: active ? c.primaryForeground : c.foreground,
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 12,
                }}
              >
                {t(f.labelKey)}
              </Text>
            </Pressable>
          );
        })}
        <View style={{ width: 8 }} />
        {CONF_LEVELS.map((v) => {
          const active = minConf === v;
          return (
            <Pressable
              key={v}
              onPress={() => setMinConf(v)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: active ? c.foreground : c.card,
                borderWidth: 1,
                borderColor: active ? c.foreground : c.border,
              }}
            >
              <Text
                style={{
                  color: active ? c.background : c.foreground,
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 12,
                }}
              >
                ≥{v}%
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 10 }}
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingVertical: 60 }}>
            <SymbolView name="line.diagonal" size={32} tintColor={c.mutedForeground} fallback={<Text>·</Text>} />
            <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 12 }}>{t("signals_no_results")}</Text>
          </View>
        }
        renderItem={({ item: s }) => {
          const closes = generateCandles(s.symbol, s.timeframe, 32).map((cd) => cd.close);
          return (
            <Pressable onPress={() => router.push(`/signal/${encodeURIComponent(s.id)}`)}>
              <Card padding={12}>
                <View
                  style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 8,
                  }}
                >
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 15 }}>{s.symbol}</Text>
                    <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{s.timeframe}</Text>
                    <SignalBadge state={s.state} />
                  </View>
                  <ConfidenceRing value={s.confidence} size={42} stroke={4} />
                </View>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 12 }}>
                      <View>
                        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("entry")}</Text>
                        <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                          {formatPrice(s.symbol, s.entry)}
                        </Text>
                      </View>
                      <View>
                        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("sl")}</Text>
                        <Text style={{ color: c.bearish, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                          {formatPrice(s.symbol, s.sl)}
                        </Text>
                      </View>
                      <View>
                        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("tp1")}</Text>
                        <Text style={{ color: c.bullish, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                          {formatPrice(s.symbol, s.tp1)}
                        </Text>
                      </View>
                      <View>
                        <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{t("rr")}</Text>
                        <Text style={{ color: c.primary, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                          {s.rr}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <Sparkline
                    values={closes}
                    width={56}
                    height={28}
                    positive={s.direction === "BUY"}
                  />
                </View>
              </Card>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

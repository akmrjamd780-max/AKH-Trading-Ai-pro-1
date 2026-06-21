import { View, Text, ScrollView, Pressable } from "react-native";
import { useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { scanMarkets, ScanResult } from "@/lib/scanner";
import { MarketSymbol, Timeframe, TradingMode } from "@/lib/types";
import { SignalBadge } from "./SignalBadge";
import { formatPrice, formatPercent } from "@/lib/format";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import { Platform } from "react-native";

export function Scanner() {
  const c = useColors();
  const { t } = useLanguage();
  const [results, setResults] = useState<ScanResult[]>([]);
  const [scanning, setScanning] = useState(false);
  const [direction, setDirection] = useState<"BUY" | "SELL" | undefined>(undefined);
  const [minConfidence, setMinConfidence] = useState(60);
  const [showFilters, setShowFilters] = useState(false);
  const isIOS = Platform.OS === "ios";

  const runScan = () => {
    setScanning(true);
    setTimeout(() => {
      const res = scanMarkets({
        direction,
        minConfidence,
        onlyActiveSignals: true,
      });
      setResults(res);
      setScanning(false);
    }, 500);
  };

  const DirectionFilter = () => (
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
      {([undefined, "BUY", "SELL"] as const).map((d) => (
        <Pressable
          key={d ?? "all"}
          onPress={() => setDirection(d)}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderRadius: 16,
            backgroundColor: direction === d ? c.primary : c.muted,
          }}
        >
          <Text style={{ color: direction === d ? c.primaryForeground : c.foreground, fontSize: 12, fontFamily: "Inter_500Medium" }}>
            {d ? t(d.toLowerCase() as any) : t("all")}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <Text style={{ color: c.foreground, fontSize: 18, fontFamily: "Inter_700Bold" }}>
          {t("scanner_title") ?? "Market Scanner"}
        </Text>
        <Pressable
          onPress={runScan}
          disabled={scanning}
          style={{
            backgroundColor: scanning ? c.muted : c.primary,
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: scanning ? c.mutedForeground : c.primaryForeground, fontSize: 13, fontFamily: "Inter_600SemiBold" }}>
            {scanning ? t("scanner_scanning") ?? "Scanning..." : t("scanner_run") ?? "Scan"}
          </Text>
        </Pressable>
      </View>

      <DirectionFilter />

      <ScrollView showsVerticalScrollIndicator={false}>
        {results.length === 0 && !scanning && (
          <View style={{ padding: 32, alignItems: "center" }}>
            {isIOS ? (
              <SymbolView name="magnifyingglass" tintColor={c.mutedForeground} size={32} />
            ) : (
              <Feather name="search" size={32} color={c.mutedForeground} />
            )}
            <Text style={{ color: c.mutedForeground, fontSize: 14, marginTop: 12, textAlign: "center" }}>
              {t("scanner_empty") ?? "Tap Scan to find trading opportunities"}
            </Text>
          </View>
        )}

        {results.map((r) => (
          <View
            key={r.symbol}
            style={{
              backgroundColor: c.card,
              padding: 14,
              borderRadius: 10,
              marginBottom: 8,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ backgroundColor: c.primary + "15", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 }}>
                  <Text style={{ color: c.primary, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>{r.meta.category}</Text>
                </View>
                <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>{r.symbol}</Text>
              </View>
              {r.bestSignal && (
                <SignalBadge state={r.bestSignal.state} size="sm" />
              )}
            </View>

            <View style={{ flexDirection: "row", marginTop: 10, gap: 16 }}>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("confidence") ?? "Confidence"}</Text>
                <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>
                  {r.bestSignal ? `${Math.round(r.bestSignal.confidence)}%` : "--"}
                </Text>
              </View>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("trend") ?? "Trend"}</Text>
                <Text style={{ color: r.trend === "bullish" ? c.bullish : r.trend === "bearish" ? c.bearish : c.mutedForeground, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>
                  {r.trend}
                </Text>
              </View>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("volatility") ?? "Vol"}</Text>
                <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>
                  {(r.volatility * 100).toFixed(1)}%
                </Text>
              </View>
              <View>
                <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("volume") ?? "Volume"}</Text>
                <Text style={{ color: r.volumeChange > 0 ? c.bullish : c.bearish, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>
                  {r.volumeChange > 0 ? "+" : ""}{r.volumeChange.toFixed(0)}%
                </Text>
              </View>
            </View>

            {r.bestSignal && (
              <View style={{ flexDirection: "row", marginTop: 10, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Entry</Text>
                  <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                    {formatPrice(r.symbol, r.bestSignal.entry)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 10 }}>SL</Text>
                  <Text style={{ color: c.bearish, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                    {formatPrice(r.symbol, r.bestSignal.sl)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 10 }}>TP</Text>
                  <Text style={{ color: c.bullish, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                    {formatPrice(r.symbol, r.bestSignal.tp1)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={{ color: c.mutedForeground, fontSize: 10 }}>R/R</Text>
                  <Text style={{ color: c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                    {r.bestSignal.rr.toFixed(1)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

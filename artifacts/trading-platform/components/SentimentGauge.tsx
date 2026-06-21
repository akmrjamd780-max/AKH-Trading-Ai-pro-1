import { View, Text } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { MarketSymbol } from "@/lib/types";
import { generateCandles } from "@/lib/mockData";
import { analyze } from "@/lib/strategy";

interface Props {
  symbol: MarketSymbol;
}

export function SentimentGauge({ symbol }: Props) {
  const c = useColors();
  const { t } = useLanguage();

  const analysis = analyze(symbol, "H4", "Balanced");
  const rsi = analysis.indicators.rsi;
  const lastRsi = rsi[rsi.length - 1] ?? 50;
  const macd = analysis.indicators.macd;
  const macdHist = macd.hist[macd.hist.length - 1] ?? 0;
  const adx = analysis.indicators.adx;
  const lastAdx = adx[adx.length - 1] ?? 0;

  const bullishScore =
    (lastRsi > 50 ? (lastRsi - 50) / 50 : 0) * 30 +
    (macdHist > 0 ? Math.min(macdHist * 10, 20) : 0) +
    (lastAdx > 25 ? 10 : 0);

  const bearishScore =
    (lastRsi < 50 ? (50 - lastRsi) / 50 : 0) * 30 +
    (macdHist < 0 ? Math.min(Math.abs(macdHist) * 10, 20) : 0) +
    (lastAdx > 25 ? 10 : 0);

  const total = bullishScore + bearishScore;
  const bullishPct = total > 0 ? (bullishScore / total) * 100 : 50;
  const bearishPct = total > 0 ? (bearishScore / total) * 100 : 50;
  const sentiment = bullishPct > 60 ? "bullish" : bearishPct > 60 ? "bearish" : "neutral";
  const sentimentText = sentiment === "bullish" ? t("sentiment_bullish") ?? "Bullish" : sentiment === "bearish" ? t("sentiment_bearish") ?? "Bearish" : t("sentiment_neutral") ?? "Neutral";
  const sentimentColor = sentiment === "bullish" ? c.bullish : sentiment === "bearish" ? c.bearish : c.mutedForeground;

  return (
    <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
      <Text style={{ color: c.foreground, fontSize: 13, fontFamily: "Inter_700Bold", marginBottom: 12 }}>
        {t("sentiment_title") ?? "Market Sentiment"}
      </Text>

      <View style={{ flexDirection: "row", height: 24, borderRadius: 12, overflow: "hidden", marginBottom: 12 }}>
        <View style={{ flex: bullishPct, backgroundColor: c.bullish }} />
        <View style={{ flex: bearishPct, backgroundColor: c.bearish }} />
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View style={{ alignItems: "center" }}>
          <Text style={{ color: c.bullish, fontSize: 18, fontFamily: "Inter_700Bold" }}>{bullishPct.toFixed(0)}%</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("sentiment_bullish") ?? "Bullish"}</Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <Text style={{ color: sentimentColor, fontSize: 14, fontFamily: "Inter_700Bold" }}>{sentimentText}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("sentiment_overall") ?? "Overall"}</Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <Text style={{ color: c.bearish, fontSize: 18, fontFamily: "Inter_700Bold" }}>{bearishPct.toFixed(0)}%</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>{t("sentiment_bearish") ?? "Bearish"}</Text>
        </View>
      </View>

      <View style={{ flexDirection: "row", marginTop: 12, gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>RSI</Text>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>{lastRsi.toFixed(1)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>ADX</Text>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>{lastAdx.toFixed(1)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 10 }}>MACD</Text>
          <Text style={{ color: macdHist > 0 ? c.bullish : c.bearish, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>
            {macdHist > 0 ? "+" : ""}{macdHist.toFixed(3)}
          </Text>
        </View>
      </View>
    </View>
  );
}

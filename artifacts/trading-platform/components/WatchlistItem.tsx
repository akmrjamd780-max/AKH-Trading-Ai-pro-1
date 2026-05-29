import { View, Text, Pressable } from "react-native";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { generateCandles } from "@/lib/mockData";
import { formatPrice, formatPercent } from "@/lib/format";
import { symbolMeta } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";
import { Sparkline } from "./Sparkline";

interface WatchlistItemProps {
  symbol: MarketSymbol;
  onPress?: () => void;
  onLongPress?: () => void;
  livePrice?: number;
  liveChangePct?: number;
}

export function WatchlistItem({ symbol, onPress, onLongPress, livePrice, liveChangePct }: WatchlistItemProps) {
  const c = useColors();
  const { isRTL } = useLanguage();
  const meta = symbolMeta(symbol);
  const candles = generateCandles(symbol, "M15", 48);
  const closes = candles.map((cd) => cd.close);

  const displayPrice = livePrice ?? closes[closes.length - 1];
  const open24 = closes[0];
  const fallbackChange = ((closes[closes.length - 1] - open24) / Math.max(open24, 1)) * 100;
  const changePct = liveChangePct ?? fallbackChange;
  const up = changePct >= 0;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: c.muted }}
      style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: c.card,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{symbol}</Text>
        <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>{meta.display}</Text>
      </View>
      <Sparkline values={closes.slice(-32)} width={64} height={28} positive={up} fill />
      <View style={{
        alignItems: isRTL ? "flex-start" : "flex-end",
        marginLeft: isRTL ? 0 : 12, marginRight: isRTL ? 12 : 0, minWidth: 84,
      }}>
        <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>
          {formatPrice(symbol, displayPrice)}
        </Text>
        <Text style={{ color: up ? c.bullish : c.bearish, fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 2 }}>
          {changePct >= 0 ? "+" : ""}{formatPercent(changePct)}
        </Text>
      </View>
    </Pressable>
  );
}

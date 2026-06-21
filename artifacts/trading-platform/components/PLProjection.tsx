import { View, Text } from "react-native";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface PLProjectionProps {
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  lotSize: number;
  direction: "BUY" | "SELL";
  contractSize: number;
  pipSize: number;
}

export function PLProjection({
  entryPrice,
  stopLoss,
  takeProfit,
  lotSize,
  direction,
  contractSize,
  pipSize,
}: PLProjectionProps) {
  const c = useColors();
  const { t } = useLanguage();

  const points = [
    { label: "SL", price: stopLoss, color: c.bearish },
    { label: "Entry", price: entryPrice, color: c.foreground },
    { label: "TP", price: takeProfit, color: c.bullish },
  ];

  // Add intermediate points
  const step = (takeProfit - stopLoss) / 6;
  for (let i = 1; i < 6; i++) {
    const price = stopLoss + step * i;
    if (Math.abs(price - entryPrice) > step * 0.3) {
      points.push({ label: "", price, color: c.mutedForeground });
    }
  }

  points.sort((a, b) => a.price - b.price);

  const getPL = (price: number) => {
    const diff = direction === "BUY" ? price - entryPrice : entryPrice - price;
    return diff * (lotSize * contractSize) * (1 / pipSize);
  };

  return (
    <View style={{ width: "100%" }}>
      <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
        {t("pl_projection") ?? "P&L Projection"}
      </Text>
      <View style={{ gap: 4 }}>
        {points.map((p, i) => {
          const pl = getPL(p.price);
          const isSL = p.label === "SL";
          const isTP = p.label === "TP";
          const isEntry = p.label === "Entry";
          return (
            <View
              key={i}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 6,
                paddingHorizontal: 10,
                borderRadius: 6,
                backgroundColor: isSL ? c.bearish + "08" : isTP ? c.bullish + "08" : isEntry ? c.primary + "08" : "transparent",
              }}
            >
              <Text style={{ color: p.color, fontSize: 10, fontFamily: "Inter_600SemiBold", width: 40 }}>
                {p.label || p.price.toFixed(2)}
              </Text>
              <View style={{ flex: 1, height: 1, backgroundColor: c.border, marginHorizontal: 8 }} />
              <Text
                style={{
                  color: pl > 0 ? c.bullish : pl < 0 ? c.bearish : c.mutedForeground,
                  fontSize: 11,
                  fontFamily: "Inter_700Bold",
                }}
              >
                {pl > 0 ? "+" : ""}${pl.toFixed(2)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

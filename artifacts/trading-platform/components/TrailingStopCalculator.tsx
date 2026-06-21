import { View, Text, TextInput } from "react-native";
import { useState, useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { calculateTrailingStop } from "@/lib/trailingStop";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol } from "@/lib/types";

interface TrailingStopCalculatorProps {
  symbol: MarketSymbol;
}

export function TrailingStopCalculator({ symbol }: TrailingStopCalculatorProps) {
  const c = useColors();
  const { t } = useLanguage();

  const [entry, setEntry] = useState("");
  const [sl, setSl] = useState("");
  const [multiplier, setMultiplier] = useState("1.5");

  const result = useMemo(() => {
    const entryVal = parseFloat(entry);
    const slVal = parseFloat(sl);
    const mult = parseFloat(multiplier);
    if (!entryVal || !slVal || !mult) return null;
    return calculateTrailingStop(symbol, "BUY", entryVal, slVal, mult);
  }, [entry, sl, multiplier, symbol]);

  const Input = ({ label, value, onChange, placeholder }: any) => (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 4, fontFamily: "Inter_500Medium" }}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        keyboardType="numeric"
        placeholderTextColor={c.mutedForeground}
        style={{
          backgroundColor: c.muted,
          borderRadius: 8,
          padding: 10,
          color: c.foreground,
          fontSize: 14,
          fontFamily: "Inter_600SemiBold",
          borderWidth: 1,
          borderColor: c.border,
        }}
      />
    </View>
  );

  return (
    <View style={{ width: "100%" }}>
      <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold", marginBottom: 12 }}>
        {t("trailing_stop") ?? "ATR Trailing Stop"}
      </Text>

      <Input label="Entry Price" value={entry} onChange={setEntry} placeholder={formatPrice(symbol, 0)} />
      <Input label="Stop Loss" value={sl} onChange={setSl} placeholder={formatPrice(symbol, 0)} />
      <Input label="ATR Multiplier" value={multiplier} onChange={setMultiplier} placeholder="1.5" />

      {result && (
        <View style={{ marginTop: 8, gap: 8 }}>
          <View style={{ padding: 10, backgroundColor: c.card, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>ATR</Text>
            <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
              {formatPrice(symbol, result.atr)}
            </Text>
          </View>

          <View style={{ padding: 10, backgroundColor: c.card, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>Trail Distance</Text>
            <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
              {formatPrice(symbol, result.trailDistance)}
            </Text>
          </View>

          <View style={{ padding: 10, backgroundColor: c.primary + "08", borderRadius: 8, borderWidth: 1, borderColor: c.primary + "30" }}>
            <Text style={{ color: c.primary, fontSize: 10 }}>Breakeven Price</Text>
            <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
              {formatPrice(symbol, result.breakevenPrice)}
            </Text>
            <Text style={{ color: c.mutedForeground, fontSize: 10 }}>
              {result.breakevenPercent.toFixed(2)}% from entry
            </Text>
          </View>

          <View style={{ padding: 10, backgroundColor: c.bearish + "08", borderRadius: 8, borderWidth: 1, borderColor: c.bearish + "30" }}>
            <Text style={{ color: c.bearish, fontSize: 10 }}>Trailing Stop</Text>
            <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
              {formatPrice(symbol, result.trailStopPrice)}
            </Text>
          </View>

          <View style={{ marginTop: 4, gap: 4 }}>
            <Text style={{ color: c.mutedForeground, fontSize: 10, marginBottom: 4 }}>Move SL to:</Text>
            {result.levels.map((l, i) => (
              <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", padding: 6, backgroundColor: c.muted, borderRadius: 4 }}>
                <Text style={{ color: c.mutedForeground, fontSize: 11 }}>{l.label}</Text>
                <Text style={{ color: c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
                  {formatPrice(symbol, l.price)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

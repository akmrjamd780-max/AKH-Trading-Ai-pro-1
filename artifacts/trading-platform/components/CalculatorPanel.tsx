import { View, Text, ScrollView, TextInput, Pressable } from "react-native";
import { useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSettings } from "@/contexts/SettingsContext";
import { MarketSymbol } from "@/lib/types";
import { SYMBOL_META } from "@/lib/symbols";
import { formatPrice } from "@/lib/format";
import {
  calculatePipValue,
  calculateMargin,
  calculateSwap,
  calculatePositionSize,
  calculateFibonacci,
  calculatePivotPoints,
  PipValueResult,
  MarginResult,
  SwapResult,
  PositionSizeResult,
  FibonacciResult,
  PivotPointResult,
} from "@/lib/calculators";
import { SymbolPicker } from "./SymbolPicker";

export function CalculatorPanel() {
  const c = useColors();
  const { t } = useLanguage();
  const { accountSize, riskPercent } = useSettings();
  const [activeTab, setActiveTab] = useState<"position" | "pip" | "margin" | "swap" | "fib" | "pivot">("position");
  const [symbol, setSymbol] = useState<MarketSymbol>("EURUSD");
  const [showPicker, setShowPicker] = useState(false);

  const meta = SYMBOL_META[symbol];

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
        {[
          { key: "position" as const, label: t("calc_position") ?? "Position" },
          { key: "pip" as const, label: t("calc_pip") ?? "Pip Value" },
          { key: "margin" as const, label: t("calc_margin") ?? "Margin" },
          { key: "swap" as const, label: t("calc_swap") ?? "Swap" },
          { key: "fib" as const, label: t("calc_fib") ?? "Fibonacci" },
          { key: "pivot" as const, label: t("calc_pivot") ?? "Pivots" },
        ].map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => setActiveTab(tab.key)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 16,
              backgroundColor: activeTab === tab.key ? c.primary : c.muted,
            }}
          >
            <Text style={{ color: activeTab === tab.key ? c.primaryForeground : c.foreground, fontSize: 11, fontFamily: "Inter_500Medium" }}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => setShowPicker(true)} style={{ marginBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.card, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
          <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>{symbol}</Text>
          <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{meta.display}</Text>
        </View>
      </Pressable>

      <SymbolPicker visible={showPicker} current={symbol} onSelect={(s) => { setSymbol(s); setShowPicker(false); }} onClose={() => setShowPicker(false)} />

      <ScrollView showsVerticalScrollIndicator={false}>
        {activeTab === "position" && <PositionCalculator symbol={symbol} accountSize={accountSize} riskPercent={riskPercent} />}
        {activeTab === "pip" && <PipValueCalculator symbol={symbol} />}
        {activeTab === "margin" && <MarginCalculator symbol={symbol} />}
        {activeTab === "swap" && <SwapCalculator symbol={symbol} />}
        {activeTab === "fib" && <FibonacciCalculator symbol={symbol} />}
        {activeTab === "pivot" && <PivotCalculator symbol={symbol} />}
      </ScrollView>
    </View>
  );
}

function PositionCalculator({ symbol, accountSize, riskPercent }: { symbol: MarketSymbol; accountSize: number; riskPercent: number }) {
  const c = useColors();
  const [entry, setEntry] = useState("");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [result, setResult] = useState<PositionSizeResult | null>(null);

  const calculate = () => {
    const e = parseFloat(entry);
    const s = parseFloat(sl);
    const t = tp ? parseFloat(tp) : undefined;
    if (!isNaN(e) && !isNaN(s)) {
      setResult(calculatePositionSize(symbol, accountSize, riskPercent, e, s, t));
    }
  };

  return (
    <View>
      <View style={{ gap: 10, marginBottom: 16 }}>
        <Input label="Entry Price" value={entry} onChangeText={setEntry} onBlur={calculate} />
        <Input label="Stop Loss" value={sl} onChangeText={setSl} onBlur={calculate} />
        <Input label="Take Profit (optional)" value={tp} onChangeText={setTp} onBlur={calculate} />
      </View>
      {result && (
        <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          <ResultRow label="Lot Size" value={result.lotSize.toFixed(2)} />
          <ResultRow label="Units" value={Math.round(result.units).toLocaleString()} />
          <ResultRow label="Risk Amount" value={`$${result.riskAmount.toFixed(2)}`} />
          <ResultRow label="Stop Distance" value={`${result.stopDistancePips.toFixed(1)} pips`} />
          <ResultRow label="R/R Ratio" value={result.rr > 0 ? result.rr.toFixed(2) : "--"} />
          <ResultRow label="Margin Required" value={`$${result.marginRequired.toFixed(2)}`} />
          <ResultRow label="Leverage Required" value={`${result.leverageRequired.toFixed(1)}:1`} />
          {result.rr > 0 && (
            <>
              <ResultRow label="Potential Profit" value={`$${result.potentialProfit.toFixed(2)}`} color={c.bullish} />
              <ResultRow label="Potential Loss" value={`$${result.potentialLoss.toFixed(2)}`} color={c.bearish} />
            </>
          )}
          {result.warnings.length > 0 && (
            <View style={{ marginTop: 8, backgroundColor: c.bearish + "10", padding: 8, borderRadius: 6 }}>
              {result.warnings.map((w, i) => (
                <Text key={i} style={{ color: c.bearish, fontSize: 11 }}>• {w}</Text>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function PipValueCalculator({ symbol }: { symbol: MarketSymbol }) {
  const c = useColors();
  const [lotSize, setLotSize] = useState("1.0");
  const [result, setResult] = useState<PipValueResult | null>(null);

  const calculate = () => {
    const l = parseFloat(lotSize);
    if (!isNaN(l)) setResult(calculatePipValue(symbol, l));
  };

  return (
    <View>
      <Input label="Lot Size" value={lotSize} onChangeText={setLotSize} onBlur={calculate} />
      {result && (
        <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          <ResultRow label="Pip Value" value={`$${result.pipValue.toFixed(4)}`} />
          <ResultRow label="Per 1.0 Lot" value={`$${result.pipValuePerLot.toFixed(4)}`} />
          <ResultRow label="Contract Size" value={result.contractSize.toLocaleString()} />
          <ResultRow label="Pip Size" value={result.pipSize.toFixed(metaDecimals(result.decimals))} />
        </View>
      )}
    </View>
  );
}

function MarginCalculator({ symbol }: { symbol: MarketSymbol }) {
  const c = useColors();
  const [lotSize, setLotSize] = useState("1.0");
  const [leverage, setLeverage] = useState("100");
  const [result, setResult] = useState<MarginResult | null>(null);

  const calculate = () => {
    const l = parseFloat(lotSize);
    const lev = parseFloat(leverage);
    if (!isNaN(l) && !isNaN(lev)) setResult(calculateMargin(symbol, l, lev));
  };

  return (
    <View>
      <Input label="Lot Size" value={lotSize} onChangeText={setLotSize} onBlur={calculate} />
      <Input label="Leverage" value={leverage} onChangeText={setLeverage} onBlur={calculate} />
      {result && (
        <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          <ResultRow label="Margin Required" value={`$${result.marginRequired.toFixed(2)}`} />
          <ResultRow label="Leverage" value={`${result.leverage}:1`} />
          <ResultRow label="Currency" value={result.marginCurrency} />
        </View>
      )}
    </View>
  );
}

function SwapCalculator({ symbol }: { symbol: MarketSymbol }) {
  const c = useColors();
  const [lotSize, setLotSize] = useState("1.0");
  const [result, setResult] = useState<SwapResult | null>(null);

  const calculate = () => {
    const l = parseFloat(lotSize);
    if (!isNaN(l)) setResult(calculateSwap(symbol, l));
  };

  return (
    <View>
      <Input label="Lot Size" value={lotSize} onChangeText={setLotSize} onBlur={calculate} />
      {result && (
        <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          <ResultRow label="Long Daily" value={`$${result.dailyLong.toFixed(2)}`} color={result.dailyLong > 0 ? c.bullish : c.bearish} />
          <ResultRow label="Short Daily" value={`$${result.dailyShort.toFixed(2)}`} color={result.dailyShort > 0 ? c.bullish : c.bearish} />
          <ResultRow label="Long Weekly" value={`$${result.weeklyLong.toFixed(2)}`} />
          <ResultRow label="Short Weekly" value={`$${result.weeklyShort.toFixed(2)}`} />
          <ResultRow label="Long Monthly" value={`$${result.monthlyLong.toFixed(2)}`} />
          <ResultRow label="Short Monthly" value={`$${result.monthlyShort.toFixed(2)}`} />
        </View>
      )}
    </View>
  );
}

function FibonacciCalculator({ symbol }: { symbol: MarketSymbol }) {
  const c = useColors();
  const [high, setHigh] = useState("");
  const [low, setLow] = useState("");
  const [direction, setDirection] = useState<"up" | "down">("down");
  const [result, setResult] = useState<FibonacciResult | null>(null);

  const calculate = () => {
    const h = parseFloat(high);
    const l = parseFloat(low);
    if (!isNaN(h) && !isNaN(l)) setResult(calculateFibonacci(h, l, direction));
  };

  return (
    <View>
      <Input label="High" value={high} onChangeText={setHigh} onBlur={calculate} />
      <Input label="Low" value={low} onChangeText={setLow} onBlur={calculate} />
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
        <Pressable onPress={() => { setDirection("down"); calculate(); }} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: direction === "down" ? c.primary : c.muted }}>
          <Text style={{ color: direction === "down" ? c.primaryForeground : c.foreground, fontSize: 12 }}>Retracement</Text>
        </Pressable>
        <Pressable onPress={() => { setDirection("up"); calculate(); }} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: direction === "up" ? c.primary : c.muted }}>
          <Text style={{ color: direction === "up" ? c.primaryForeground : c.foreground, fontSize: 12 }}>Extension</Text>
        </Pressable>
      </View>
      {result && (
        <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          {result.levels.map((l) => (
            <ResultRow key={l.level} label={l.label} value={formatPrice(symbol, l.price)} />
          ))}
        </View>
      )}
    </View>
  );
}

function PivotCalculator({ symbol }: { symbol: MarketSymbol }) {
  const c = useColors();
  const [high, setHigh] = useState("");
  const [low, setLow] = useState("");
  const [close, setClose] = useState("");
  const [type, setType] = useState<"classic" | "cam" | "woodie" | "demark">("classic");
  const [result, setResult] = useState<PivotPointResult | null>(null);

  const calculate = () => {
    const h = parseFloat(high);
    const l = parseFloat(low);
    const c = parseFloat(close);
    if (!isNaN(h) && !isNaN(l) && !isNaN(c)) setResult(calculatePivotPoints(h, l, c, type));
  };

  return (
    <View>
      <Input label="High" value={high} onChangeText={setHigh} onBlur={calculate} />
      <Input label="Low" value={low} onChangeText={setLow} onBlur={calculate} />
      <Input label="Close" value={close} onChangeText={setClose} onBlur={calculate} />
      <View style={{ flexDirection: "row", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {(["classic", "cam", "woodie", "demark"] as const).map((t) => (
          <Pressable key={t} onPress={() => { setType(t); calculate(); }} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: type === t ? c.primary : c.muted }}>
            <Text style={{ color: type === t ? c.primaryForeground : c.foreground, fontSize: 11, fontFamily: "Inter_500Medium", textTransform: "capitalize" }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {result && (
        <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: c.border }}>
          <ResultRow label="Pivot" value={formatPrice(symbol, result.pivot)} color={c.primary} />
          <ResultRow label="R1" value={formatPrice(symbol, result.r1)} color={c.bullish} />
          <ResultRow label="R2" value={formatPrice(symbol, result.r2)} color={c.bullish} />
          <ResultRow label="R3" value={formatPrice(symbol, result.r3)} color={c.bullish} />
          <ResultRow label="S1" value={formatPrice(symbol, result.s1)} color={c.bearish} />
          <ResultRow label="S2" value={formatPrice(symbol, result.s2)} color={c.bearish} />
          <ResultRow label="S3" value={formatPrice(symbol, result.s3)} color={c.bearish} />
        </View>
      )}
    </View>
  );
}

function Input({ label, value, onChangeText, onBlur }: { label: string; value: string; onChangeText: (v: string) => void; onBlur?: () => void }) {
  const c = useColors();
  return (
    <View>
      <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 4, fontFamily: "Inter_500Medium" }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        keyboardType="decimal-pad"
        style={{
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 8,
          paddingHorizontal: 12,
          paddingVertical: 10,
          color: c.foreground,
          fontSize: 14,
          fontFamily: "Inter_500Medium",
        }}
        placeholderTextColor={c.mutedForeground}
      />
    </View>
  );
}

function ResultRow({ label, value, color }: { label: string; value: string; color?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.border }}>
      <Text style={{ color: c.mutedForeground, fontSize: 12, fontFamily: "Inter_500Medium" }}>{label}</Text>
      <Text style={{ color: color ?? c.foreground, fontSize: 13, fontFamily: "Inter_700Bold" }}>{value}</Text>
    </View>
  );
}

function metaDecimals(d: number): number {
  return d;
}

import { View, Text, Pressable, Alert } from "react-native";
import { useMemo } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { useSettings } from "@/contexts/SettingsContext";
import { calculateSize } from "@/lib/risk";
import { hapticSuccess, hapticError } from "@/lib/haptic";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import { Platform } from "react-native";
import type { Signal } from "@/lib/types";

interface QuickTradeActionProps {
  signal: Signal;
  onTrade?: () => void;
}

export function QuickTradeAction({ signal, onTrade }: QuickTradeActionProps) {
  const c = useColors();
  const { t } = useLanguage();
  const { openPaperTrade } = useJournal();
  const { accountSize, riskPercent } = useSettings();
  const isIOS = Platform.OS === "ios";

  const sizing = useMemo(() => {
    if (signal.direction === "NEUTRAL") return null;
    return calculateSize(
      signal.symbol,
      signal.entry,
      signal.sl,
      signal.tp1,
      { accountSize, riskPercent }
    );
  }, [signal, accountSize, riskPercent]);

  const handleTrade = () => {
    if (signal.direction === "NEUTRAL" || !sizing) {
      hapticError();
      Alert.alert(t("trade_error") ?? "Cannot Trade", t("trade_error_neutral") ?? "Signal is neutral");
      return;
    }

    openPaperTrade({
      signalId: signal.id,
      symbol: signal.symbol,
      direction: signal.direction,
      entry: signal.entry,
      sl: signal.sl,
      tp1: signal.tp1,
      tp2: signal.tp2,
      tp3: signal.tp3,
      size: sizing.lotSize,
      mode: signal.mode,
    });

    hapticSuccess();
    onTrade?.();
  };

  if (signal.direction === "NEUTRAL") return null;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 14,
        borderRadius: 12,
        backgroundColor: signal.direction === "BUY" ? c.bullish + "10" : c.bearish + "10",
        borderWidth: 1,
        borderColor: signal.direction === "BUY" ? c.bullish + "30" : c.bearish + "30",
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.foreground, fontSize: 13, fontFamily: "Inter_700Bold" }}>
          {signal.direction === "BUY" ? "▲" : "▼"} {signal.symbol}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>
          Entry {signal.entry} • SL {signal.sl} • R:R {signal.rr}
        </Text>
        {sizing && (
          <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>
            Size: {sizing.lotSize.toFixed(4)} lots • Risk: ${sizing.riskAmount.toFixed(2)}
          </Text>
        )}
      </View>
      <Pressable
        onPress={handleTrade}
        style={{
          backgroundColor: signal.direction === "BUY" ? c.bullish : c.bearish,
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderRadius: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        }}
      >
        {isIOS ? (
          <SymbolView name="paperplane.fill" size={14} tintColor="#fff" />
        ) : (
          <Feather name="send" size={14} color="#fff" />
        )}
        <Text style={{ color: "#fff", fontSize: 12, fontFamily: "Inter_700Bold" }}>
          {t("quick_trade") ?? "Paper Trade"}
        </Text>
      </Pressable>
    </View>
  );
}

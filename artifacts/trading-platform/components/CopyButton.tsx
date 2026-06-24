import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

interface CopyButtonProps {
  symbol: string;
  direction: "BUY" | "SELL" | "NEUTRAL";
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  color: string;
  size?: number;
}

export function CopyButton({ symbol, direction, entry, sl, tp1, tp2, tp3, color, size = 16 }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const dirText = direction === "BUY" ? "Buy" : direction === "SELL" ? "Sell" : "Neutral";
    const text = `اسم الرمز :- ${symbol} نوع الصفقة (${dirText})
الدخول :- ${entry.toFixed(5)}
وقف الخسارة:- ${sl.toFixed(5)}
الهدف الاول :- ${tp1.toFixed(5)}
الهدف الثاني:- ${tp2.toFixed(5)}
الهدف الثالث:- ${tp3.toFixed(5)}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
    } catch { /* silent */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Pressable onPress={handleCopy} style={{ padding: 6, borderRadius: 8, backgroundColor: copied ? color + "25" : color + "12", borderWidth: 1, borderColor: copied ? color + "50" : color + "25" }}>
      {copied ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Feather name="check" size={size} color={color} />
          <Text style={{ color, fontSize: 8, fontWeight: "700" }}>Copied</Text>
        </View>
      ) : (
        <Feather name="copy" size={size} color={color} />
      )}
    </Pressable>
  );
}

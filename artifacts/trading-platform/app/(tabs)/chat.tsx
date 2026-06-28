import React, { useCallback, useMemo, useRef, useState, useEffect } from "react";
import { ActivityIndicator, Clipboard, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { useSelectedSymbol } from "@/contexts/SelectedSymbolContext";
import { useLivePrice } from "@/contexts/LivePriceContext";
import { useEngines } from "@/contexts/EnginesContext";
import { analyzeDeep, buildSignalFromDeep } from "@/lib/analysisEngine";
import { fetchCandles } from "@/lib/dataProviders";
import { chat, ChatMsg } from "@/lib/chatClient";
import { formatPrice } from "@/lib/format";
import { symbolMeta } from "@/lib/symbols";
import type { Timeframe } from "@/lib/types";
import { TopBar } from "@/components/TopBar";

const TFS: Timeframe[] = ["M1", "M3", "M5", "M10", "M15", "M20", "M30", "M45", "H1", "H2", "H4", "D1", "W1", "MN"];

export default function ChatScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { mode } = useTradingMode();
  const { selectedSymbol, setSelectedSymbol } = useSelectedSymbol();
  const liveQ = useLivePrice(selectedSymbol);
  const livePrice = liveQ?.price ?? symbolMeta(selectedSymbol).basePrice;
  const livePct = liveQ?.changePct ?? 0;
  const isLive = !!liveQ;

  const [tf, setTf] = useState<Timeframe>("H1");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contextSnapshot, setContextSnapshot] = useState<any>(null);
  const listRef = useRef<FlatList<any>>(null);

  const refreshContext = useCallback(async () => {
    try {
      const data = await fetchCandles(selectedSymbol, tf);
      const deep = analyzeDeep({ symbol: selectedSymbol, tf, mode, candles: data.candles });
      const signal = buildSignalFromDeep({ symbol: selectedSymbol, tf, mode, deep });
      setContextSnapshot({
        symbol: selectedSymbol, tf, mode,
        source: data.source,
        price: deep.candles[deep.candles.length - 1]?.close,
        signal: {
          state: signal.state, direction: signal.direction, confidence: signal.confidence,
          entry: signal.entry, sl: signal.sl, tp1: signal.tp1, tp2: signal.tp2, tp3: signal.tp3, rr: signal.rr,
        },
        reliability: deep.reliability,
        reversalProb: deep.reversalProb,
        readings: deep.readings.map((r) => ({ name: r.key, verdict: r.verdict, weight: r.weight, reading: r.reading })),
        zones: { support: deep.zones.support.map((z) => z.price), resistance: deep.zones.resistance.map((z) => z.price) },
        patterns: deep.patterns,
      });
    } catch (e) {
      setContextSnapshot({ symbol: selectedSymbol, tf, mode, error: String(e) });
    }
  }, [selectedSymbol, tf, mode]);

  useEffect(() => { refreshContext(); }, [refreshContext]);

  const send = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || busy) return;
    const next: ChatMsg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const reply = await chat(next, contextSnapshot, language);
      setMessages([...next, { role: "assistant", content: reply || "(empty)" }]);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    } catch {
      setError(t("chat_error"));
    } finally {
      setBusy(false);
    }
  }, [input, messages, busy, contextSnapshot, language, t]);

  const quickChips = useMemo(() => [
    t("chat_quick_explain"),
    t("chat_quick_levels"),
    t("chat_quick_risk"),
    t("chat_quick_reverse"),
    language === "ar" ? "ما توقعك للسعر؟" : "Price outlook?",
    language === "ar" ? "هل السوق صاعد؟" : "Bullish or bearish?",
  ], [t, language]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "المساعد الذكي" : "AI Assistant"} />

      {/* Live price header — always visible */}
      <View style={[styles.priceHeader, { backgroundColor: c.card, borderBottomColor: c.border }]}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: isLive ? c.bullish : c.mutedForeground }} />
          <Text style={{ color: c.primary, fontFamily: "Inter_700Bold", fontSize: 16 }}>{selectedSymbol}</Text>
          <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 15 }}>
            {formatPrice(selectedSymbol, livePrice)}
          </Text>
          <Text style={{ color: livePct >= 0 ? c.bullish : c.bearish, fontSize: 12, fontWeight: "700" }}>
            {livePct >= 0 ? "▲" : "▼"}{Math.abs(livePct).toFixed(2)}%
          </Text>
        </View>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
          {/* TF buttons */}
          {TFS.map((f) => (
            <Pressable key={f} onPress={() => setTf(f)} style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: tf === f ? c.primary + "22" : "transparent", borderWidth: 1, borderColor: tf === f ? c.primary : c.border }}>
              <Text style={{ color: tf === f ? c.primary : c.mutedForeground, fontSize: 10, fontWeight: "700" }}>{f}</Text>
            </Pressable>
          ))}
          <Pressable onPress={refreshContext} style={{ padding: 5, borderRadius: 7, borderWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
            <Feather name="refresh-cw" size={13} color={c.foreground} />
          </Pressable>
          <Pressable onPress={() => setMessages([])} style={{ padding: 5, borderRadius: 7, borderWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
            <Feather name="trash-2" size={13} color={c.danger} />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} keyboardVerticalOffset={88}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(_, i) => `m${i}`}
          contentContainerStyle={{ padding: 14, paddingBottom: 8 }}
          ListEmptyComponent={
            <View style={{ paddingVertical: 28, alignItems: "center" }}>
              <Feather name="message-circle" size={36} color={c.mutedForeground + "60"} />
              <Text style={{ color: c.mutedForeground, fontSize: 13, marginTop: 10, textAlign: "center" }}>
                {contextSnapshot?.signal
                  ? `${selectedSymbol} ${tf} · ${mode}\n${contextSnapshot.signal.state} ${contextSnapshot.signal.confidence}%`
                  : language === "ar" ? "اسأل عن أي شيء يخص السوق..." : "Ask anything about the market..."}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={[styles.bubbleWrap, { alignSelf: item.role === "user" ? (isRTL ? "flex-start" : "flex-end") : (isRTL ? "flex-end" : "flex-start") }]}>
              <View style={[styles.bubble, { backgroundColor: item.role === "user" ? c.primary : c.card, borderColor: item.role === "user" ? c.primary : c.border }]}>
                <Text style={{ color: item.role === "user" ? c.primaryForeground : c.foreground, fontSize: 14, lineHeight: 20, textAlign: isRTL ? "right" : "left" }}>
                  {item.content}
                </Text>
              </View>
              {item.role === "assistant" && (
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 6, marginTop: 4, marginHorizontal: 4 }}>
                  <Pressable onPress={() => { if (contextSnapshot?.signal) { setSelectedSymbol(contextSnapshot.symbol); } }} style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, backgroundColor: c.primary + "15", borderWidth: 1, borderColor: c.primary + "30" }}>
                    <Feather name="map-pin" size={9} color={c.primary} />
                    <Text style={{ color: c.primary, fontSize: 9, fontFamily: "Inter_600SemiBold" }}>{language === "ar" ? "عرض على الرسم" : "Chart"}</Text>
                  </Pressable>
                  <Pressable onPress={() => { Clipboard.setString(item.content); }} style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, backgroundColor: c.muted + "30", borderWidth: 1, borderColor: c.border }}>
                    <Feather name="copy" size={9} color={c.mutedForeground} />
                    <Text style={{ color: c.mutedForeground, fontSize: 9, fontFamily: "Inter_600SemiBold" }}>{language === "ar" ? "نسخ" : "Copy"}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        />

        {busy && (
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 4, gap: 8 }}>
            <ActivityIndicator size="small" color={c.primary} />
            <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{t("chat_thinking")}</Text>
          </View>
        )}
        {error && <Text style={{ color: c.danger, paddingHorizontal: 14, paddingBottom: 4, fontSize: 12 }}>{error}</Text>}

        {/* Quick chips — small text-only rectangles (6px 12px padding) */}
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", paddingHorizontal: 12, gap: 5, paddingBottom: 6 }}>
          {quickChips.map((q) => (
            <Pressable
              key={q}
              onPress={() => send(q)}
              style={({ pressed }) => ({
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 5,
                backgroundColor: pressed ? c.primary + "22" : c.card,
                borderWidth: 1,
                borderColor: c.border,
              })}
            >
              <Text style={{ fontSize: 11, color: c.foreground, fontFamily: language === "ar" ? "Cairo_500Medium" : "Inter_500Medium" }}>{q}</Text>
            </Pressable>
          ))}
        </View>

        {/* Input row */}
        <View style={[styles.inputRow, { borderTopColor: c.border, backgroundColor: c.background, flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <TextInput
            style={[styles.input, { backgroundColor: c.card, borderColor: c.border, color: c.foreground, textAlign: isRTL ? "right" : "left" }]}
            value={input}
            onChangeText={setInput}
            placeholder={t("chat_input_ph")}
            placeholderTextColor={c.mutedForeground}
            multiline
            editable={!busy}
            onSubmitEditing={() => send()}
          />
          <Pressable
            onPress={() => send()}
            disabled={busy || !input.trim()}
            style={[styles.send, { backgroundColor: c.primary, opacity: busy || !input.trim() ? 0.5 : 1 }]}
          >
            <Feather name="send" size={16} color={c.primaryForeground} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  priceHeader: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderBottomWidth: 1, gap: 7,
  },
  bubbleWrap: { marginBottom: 10, maxWidth: "82%" },
  bubble: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  inputRow: { paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 1, alignItems: "flex-end", gap: 8 },
  input: { flex: 1, minHeight: 40, maxHeight: 120, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});

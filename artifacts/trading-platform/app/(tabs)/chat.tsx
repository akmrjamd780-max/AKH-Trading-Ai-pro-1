import React, { useCallback, useMemo, useRef, useState, useEffect } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTradingMode } from "@/contexts/TradingModeContext";
import { analyzeDeep, buildSignalFromDeep } from "@/lib/analysisEngine";
import { fetchCandles } from "@/lib/dataProviders";
import { chat, ChatMsg } from "@/lib/chatClient";
import type { MarketSymbol, Timeframe } from "@/lib/types";
import { Dropdown } from "@/components/Dropdown";

const SYMBOLS: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD", "ETHUSD", "NAS100", "SPX500"];
const TFS: Timeframe[] = ["M5", "M15", "M30", "H1", "H4", "D1"];

export default function ChatScreen() {
  const c = useColors();
  const { t, isRTL, language } = useLanguage();
  const { mode } = useTradingMode();

  const [symbol, setSymbol] = useState<MarketSymbol>("XAUUSD");
  const [tf, setTf] = useState<Timeframe>("H1");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contextSnapshot, setContextSnapshot] = useState<any>(null);
  const listRef = useRef<FlatList<any>>(null);

  const refreshContext = useCallback(async () => {
    try {
      const data = await fetchCandles(symbol, tf);
      const deep = analyzeDeep({ symbol, tf, mode, candles: data.candles });
      const signal = buildSignalFromDeep({ symbol, tf, mode, deep });
      setContextSnapshot({
        symbol, tf, mode,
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
      setContextSnapshot({ symbol, tf, mode, error: String(e) });
    }
  }, [symbol, tf, mode]);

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
    } catch (e) {
      setError(t("chat_error"));
    } finally {
      setBusy(false);
    }
  }, [input, messages, busy, contextSnapshot, language, t]);

  const quickButtons = useMemo(() => [
    t("chat_quick_explain"),
    t("chat_quick_levels"),
    t("chat_quick_risk"),
    t("chat_quick_reverse"),
  ], [t]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <Text style={[styles.title, { color: c.foreground }]}>{t("chat_title")}</Text>
        <Text style={[styles.subtitle, { color: c.mutedForeground }]}>{t("chat_subtitle")}</Text>
        <View style={[styles.controls, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <Dropdown<MarketSymbol> value={symbol} onChange={setSymbol} width={120}
            options={SYMBOLS.map((s) => ({ value: s, label: s }))} label={t("symbol")} />
          <Dropdown<Timeframe> value={tf} onChange={setTf} width={90}
            options={TFS.map((s) => ({ value: s, label: s }))} label={t("timeframe")} />
          <Pressable onPress={refreshContext} style={[styles.refresh, { borderColor: c.border, backgroundColor: c.card }]}>
            <Feather name="refresh-cw" size={14} color={c.foreground} />
          </Pressable>
          <Pressable onPress={() => setMessages([])} style={[styles.refresh, { borderColor: c.border, backgroundColor: c.card }]}>
            <Feather name="trash-2" size={14} color={c.danger} />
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
            <View style={{ paddingVertical: 24 }}>
              <Text style={{ color: c.mutedForeground, fontSize: 13, textAlign: "center" }}>
                {contextSnapshot?.signal
                  ? `${symbol} ${tf} • ${mode} • ${contextSnapshot.signal.state} ${contextSnapshot.signal.confidence}%`
                  : "—"}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.bubbleWrap, { alignSelf: item.role === "user" ? (isRTL ? "flex-start" : "flex-end") : (isRTL ? "flex-end" : "flex-start") }]}>
              <View style={[styles.bubble, { backgroundColor: item.role === "user" ? c.primary : c.card, borderColor: c.border }]}>
                <Text style={{ color: item.role === "user" ? c.primaryForeground : c.foreground, fontSize: 14, lineHeight: 20 }}>{item.content}</Text>
              </View>
            </View>
          )}
        />

        {busy ? (
          <View style={styles.thinking}>
            <ActivityIndicator size="small" color={c.primary} />
            <Text style={{ color: c.mutedForeground, fontSize: 12, marginLeft: 8 }}>{t("chat_thinking")}</Text>
          </View>
        ) : null}

        {error ? (
          <Text style={{ color: c.danger, paddingHorizontal: 14, paddingBottom: 4, fontSize: 12 }}>{error}</Text>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 6, paddingBottom: 6 }}>
          {quickButtons.map((q) => (
            <Pressable key={q} onPress={() => send(q)} style={[styles.quick, { borderColor: c.border, backgroundColor: c.muted }]}>
              <Text style={{ fontSize: 11, color: c.foreground, fontWeight: "600" }}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>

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
          <Pressable onPress={() => send()} disabled={busy || !input.trim()} style={[styles.send, { backgroundColor: c.primary, opacity: busy || !input.trim() ? 0.5 : 1 }]}>
            <Feather name="send" size={16} color={c.primaryForeground} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, gap: 6 },
  title: { fontSize: 18, fontWeight: "800" },
  subtitle: { fontSize: 11 },
  controls: { gap: 8, alignItems: "flex-end", marginTop: 6 },
  refresh: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  bubbleWrap: { marginBottom: 10, maxWidth: "82%" },
  bubble: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  thinking: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 4 },
  quick: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  inputRow: { paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 1, alignItems: "flex-end", gap: 8 },
  input: { flex: 1, minHeight: 40, maxHeight: 120, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});

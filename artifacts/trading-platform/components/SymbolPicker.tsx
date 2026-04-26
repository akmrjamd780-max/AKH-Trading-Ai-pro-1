import { useMemo, useState } from "react";
import { Modal, View, Text, Pressable, FlatList, TextInput } from "react-native";
import { SymbolView } from "expo-symbols";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { ALL_SYMBOLS, symbolMeta } from "@/lib/symbols";
import type { MarketSymbol, SymbolCategory } from "@/lib/types";

const CATEGORIES: { id: "all" | SymbolCategory; key: string }[] = [
  { id: "all", key: "all" },
  { id: "metals", key: "cat_metals" },
  { id: "fx", key: "cat_fx" },
  { id: "crypto", key: "cat_crypto" },
  { id: "indices", key: "cat_indices" },
  { id: "energy", key: "cat_energy" },
];

export function SymbolPicker({
  visible,
  current,
  onSelect,
  onClose,
}: {
  visible: boolean;
  current: MarketSymbol;
  onSelect: (s: MarketSymbol) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const { t, isRTL } = useLanguage();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<"all" | SymbolCategory>("all");

  const items = useMemo(() => {
    return ALL_SYMBOLS.filter((s) => {
      const m = symbolMeta(s);
      if (cat !== "all" && m.category !== cat) return false;
      if (query && !s.toLowerCase().includes(query.toLowerCase()) && !m.display.toLowerCase().includes(query.toLowerCase()))
        return false;
      return true;
    });
  }, [query, cat]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{ flex: 1, backgroundColor: "#0008", justifyContent: "flex-end" }}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: c.background,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: "85%",
            paddingTop: 12,
          }}
        >
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <View style={{ width: 40, height: 4, backgroundColor: c.border, borderRadius: 2 }} />
          </View>
          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              marginBottom: 12,
            }}
          >
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 18 }}>{t("chart_select_symbol")}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name="xmark" size={20} tintColor={c.mutedForeground} fallback={<Text style={{ color: c.mutedForeground }}>×</Text>} />
            </Pressable>
          </View>

          <View style={{ paddingHorizontal: 16 }}>
            <View
              style={{
                backgroundColor: c.muted,
                borderRadius: 10,
                paddingHorizontal: 12,
                flexDirection: isRTL ? "row-reverse" : "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <SymbolView name="magnifyingglass" size={14} tintColor={c.mutedForeground} fallback={<Text>·</Text>} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search…"
                placeholderTextColor={c.mutedForeground}
                style={{ flex: 1, color: c.foreground, paddingVertical: 10, textAlign: isRTL ? "right" : "left" }}
              />
            </View>
          </View>

          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              flexWrap: "wrap",
              paddingHorizontal: 12,
              marginTop: 12,
              marginBottom: 8,
              gap: 6,
            }}
          >
            {CATEGORIES.map((cat2) => {
              const active = cat === cat2.id;
              return (
                <Pressable
                  key={cat2.id}
                  onPress={() => setCat(cat2.id as any)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: active ? c.primary : c.muted,
                  }}
                >
                  <Text style={{ color: active ? c.primaryForeground : c.foreground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                    {t(cat2.key as any)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <FlatList
            data={items}
            keyExtractor={(it) => it}
            renderItem={({ item }) => {
              const m = symbolMeta(item);
              const active = item === current;
              return (
                <Pressable
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottomWidth: 1,
                    borderBottomColor: c.border,
                  }}
                >
                  <View>
                    <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>{item}</Text>
                    <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 2 }}>{m.display}</Text>
                  </View>
                  {active ? <SymbolView name="checkmark" size={16} tintColor={c.primary} fallback={<Text style={{ color: c.primary }}>✓</Text>} /> : null}
                </Pressable>
              );
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

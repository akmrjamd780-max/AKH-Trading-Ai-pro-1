import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";

export interface DropdownOption<T extends string> { value: T; label: string }

export function Dropdown<T extends string>({
  value, options, onChange, label, width = 130,
}: {
  value: T;
  options: DropdownOption<T>[];
  onChange: (v: T) => void;
  label?: string;
  width?: number;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? value;

  return (
    <View>
      {label ? <Text style={[styles.label, { color: c.mutedForeground }]}>{label}</Text> : null}
      <TouchableOpacity onPress={() => setOpen(true)} activeOpacity={0.7} style={[styles.trigger, { borderColor: c.border, backgroundColor: c.card, width }]}>
        <Text style={[styles.triggerText, { color: c.foreground }]} numberOfLines={1}>{current}</Text>
        <Feather name="chevron-down" size={14} color={c.mutedForeground} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={[styles.menu, { backgroundColor: c.card, borderColor: c.border }]}>
            {options.map((o) => (
              <TouchableOpacity key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} style={[styles.item, { borderBottomColor: c.border }]} activeOpacity={0.6}>
                <Text style={[styles.itemText, { color: o.value === value ? c.primary : c.foreground, fontWeight: o.value === value ? "700" : "500" }]}>{o.label}</Text>
                {o.value === value ? <Feather name="check" size={16} color={c.primary} /> : null}
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 10, marginBottom: 4, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.6 },
  trigger: {
    height: 36, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6,
  },
  triggerText: { fontSize: 13, fontWeight: "600", flex: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center", padding: 24 },
  menu: { borderWidth: 1, borderRadius: 12, minWidth: 220, maxHeight: 380, overflow: "hidden" },
  item: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  itemText: { fontSize: 14 },
});

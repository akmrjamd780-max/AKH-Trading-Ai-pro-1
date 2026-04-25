import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t("nav.settings")}</Text>
      
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.text }]}>{t("settings.theme")}</Text>
        <View style={styles.row}>
          {(["system", "light", "dark", "medium"] as const).map(t => (
            <TouchableOpacity key={t} onPress={() => setTheme(t)} style={[styles.btn, theme === t && { backgroundColor: colors.primary }]}>
              <Text style={{ color: theme === t ? colors.primaryForeground : colors.text }}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.text }]}>{t("settings.language")}</Text>
        <View style={styles.row}>
          <TouchableOpacity onPress={() => setLanguage("en")} style={[styles.btn, language === "en" && { backgroundColor: colors.primary }]}>
            <Text style={{ color: language === "en" ? colors.primaryForeground : colors.text }}>English</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setLanguage("ar")} style={[styles.btn, language === "ar" && { backgroundColor: colors.primary }]}>
            <Text style={{ color: language === "ar" ? colors.primaryForeground : colors.text }}>العربية</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 28, fontWeight: "bold", marginBottom: 24 },
  card: { padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 16 },
  label: { fontSize: 16, fontWeight: "600", marginBottom: 12 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  btn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "transparent" }
});

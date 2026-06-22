import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { TopBar } from "@/components/TopBar";

export default function RobotsScreen() {
  const c = useColors();
  const { isRTL, language } = useLanguage();

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title={language === "ar" ? "روبوتات التحليل" : "Analysis Robots"} />
      <View style={styles.container}>
        <View style={[styles.iconWrapper, { backgroundColor: c.primary + "18", borderColor: c.primary + "30" }]}>
          <Feather name="server" size={48} color={c.primary} />
        </View>
        <Text style={[styles.title, { color: c.foreground, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
          {language === "ar" ? "روبوتات التحليل" : "Analysis Robots"}
        </Text>
        <Text style={[styles.subtitle, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
          {language === "ar"
            ? "هذه الصفحة قيد الإعداد.\nسيتم إضافة قواعد التحليل الآلي قريباً."
            : "This section is under construction.\nAutomated analysis rules will be added soon."}
        </Text>
        <View style={[styles.badge, { backgroundColor: c.muted, borderColor: c.border }]}>
          <Feather name="clock" size={13} color={c.mutedForeground} />
          <Text style={[styles.badgeText, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium" }]}>
            {language === "ar" ? "قريباً" : "Coming Soon"}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    gap: 16,
  },
  iconWrapper: {
    width: 96,
    height: 96,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 8,
  },
  badgeText: {
    fontSize: 12,
  },
});

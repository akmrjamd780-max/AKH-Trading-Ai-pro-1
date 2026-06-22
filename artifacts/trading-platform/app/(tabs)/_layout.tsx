import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";

import { useColors, useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { SideDrawer } from "@/components/SideDrawer";

export default function TabLayout() {
  const c = useColors();
  const { resolved } = useTheme();
  const isDark = resolved !== "light";
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { t, isRTL } = useLanguage();

  const sfIcon = (fallback: keyof typeof Feather.glyphMap) =>
    ({ color }: { color: string }) =>
      <Feather name={fallback} size={22} color={color} />;

  return (
    <>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.mutedForeground,
          headerShown: false,
          tabBarStyle: {
            position: "absolute",
            backgroundColor: isIOS ? "transparent" : c.background,
            borderTopWidth: isWeb ? 1 : StyleSheet.hairlineWidth,
            borderTopColor: c.border,
            elevation: 0,
            ...(isWeb ? { height: 84 } : {}),
          },
          tabBarBackground: () =>
            isIOS ? (
              <BlurView intensity={100} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
            ) : (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]} />
            ),
          tabBarLabelStyle: {
            fontSize: 10,
            fontFamily: isRTL ? "Cairo_500Medium" : "Inter_500Medium",
          },
          tabBarItemStyle: { flex: 1 },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: isRTL ? "الرئيسية" : "Home",
            tabBarIcon: sfIcon("home"),
          }}
        />
        <Tabs.Screen
          name="chart"
          options={{
            title: t("tab_chart"),
            tabBarIcon: sfIcon("activity"),
          }}
        />
        <Tabs.Screen
          name="intelligence"
          options={{
            title: isRTL ? "إنتل" : "Intel",
            tabBarIcon: sfIcon("cpu"),
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            title: t("tab_chat"),
            tabBarIcon: sfIcon("message-circle"),
          }}
        />
        <Tabs.Screen
          name="robots"
          options={{
            title: isRTL ? "روبوتات" : "Robots",
            tabBarIcon: sfIcon("server"),
          }}
        />

        {/* Hidden from tab bar — accessible via Side Drawer */}
        <Tabs.Screen
          name="portfolio"
          options={{ tabBarButton: () => null, title: t("tab_portfolio") }}
        />
        <Tabs.Screen
          name="alerts"
          options={{ tabBarButton: () => null, title: t("tab_alerts") }}
        />
        <Tabs.Screen
          name="tools"
          options={{ tabBarButton: () => null, title: t("tab_tools") }}
        />
        <Tabs.Screen
          name="settings"
          options={{ tabBarButton: () => null, title: t("tab_settings") }}
        />
        <Tabs.Screen
          name="backtest"
          options={{ tabBarButton: () => null, title: t("tab_lab") }}
        />
        <Tabs.Screen
          name="news"
          options={{ tabBarButton: () => null, title: isRTL ? "الأخبار" : "News" }}
        />

        {/* Fully removed from nav — files kept */}
        <Tabs.Screen
          name="signals"
          options={{ tabBarButton: () => null, title: t("tab_signals") }}
        />
        <Tabs.Screen
          name="scanner"
          options={{ tabBarButton: () => null, title: t("tab_scanner") }}
        />
        <Tabs.Screen
          name="calendar"
          options={{ tabBarButton: () => null, title: t("tab_calendar") }}
        />
        <Tabs.Screen
          name="heatmap"
          options={{ tabBarButton: () => null, title: t("tab_heatmap") }}
        />
      </Tabs>
      <SideDrawer />
    </>
  );
}

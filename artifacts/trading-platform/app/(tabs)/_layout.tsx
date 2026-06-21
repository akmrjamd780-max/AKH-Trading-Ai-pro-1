import { BlurView } from "expo-blur";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Tabs } from "expo-router";
import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";

import { useColors, useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

function NativeTabLayout() {
  const { t } = useLanguage();
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <Icon sf={{ default: "chart.bar", selected: "chart.bar.fill" }} />
        <Label>{t("tab_markets")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chart">
        <Icon sf={{ default: "chart.xyaxis.line", selected: "chart.xyaxis.line" }} />
        <Label>{t("tab_chart")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="signals">
        <Icon sf={{ default: "bell.badge", selected: "bell.badge.fill" }} />
        <Label>{t("tab_signals")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="intelligence">
        <Icon sf={{ default: "brain", selected: "brain.fill" }} />
        <Label>Intel</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chat">
        <Icon sf={{ default: "bubble.left.and.bubble.right", selected: "bubble.left.and.bubble.right.fill" }} />
        <Label>{t("tab_chat")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="backtest">
        <Icon sf={{ default: "flask", selected: "flask.fill" }} />
        <Label>{t("tab_lab")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="portfolio">
        <Icon sf={{ default: "briefcase", selected: "briefcase.fill" }} />
        <Label>{t("tab_portfolio")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="alerts">
        <Icon sf={{ default: "bell", selected: "bell.fill" }} />
        <Label>{t("tab_alerts")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="scanner">
        <Icon sf={{ default: "magnifyingglass", selected: "magnifyingglass" }} />
        <Label>{t("tab_scanner")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="calendar">
        <Icon sf={{ default: "calendar", selected: "calendar" }} />
        <Label>{t("tab_calendar")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tools">
        <Icon sf={{ default: "wrench", selected: "wrench.fill" }} />
        <Label>{t("tab_tools")}</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <Icon sf={{ default: "gearshape", selected: "gearshape.fill" }} />
        <Label>{t("tab_settings")}</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const c = useColors();
  const { resolved } = useTheme();
  const isDark = resolved !== "light";
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { t } = useLanguage();

  const sfIcon = (sf: string, fallback: keyof typeof Feather.glyphMap) =>
    ({ color }: { color: string }) =>
      isIOS
        ? <SymbolView name={sf as any} tintColor={color} size={24} />
        : <Feather name={fallback} size={22} color={color} />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.mutedForeground,
        headerShown: false,
        tabBarStyle: {
          position: "absolute",
          backgroundColor: isIOS ? "transparent" : c.background,
          borderTopWidth: isWeb ? 1 : 0,
          borderTopColor: c.border,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView intensity={100} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
          ) : isWeb ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]} />
          ) : null,
        tabBarLabelStyle: { fontSize: 10 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tab_markets"), tabBarIcon: sfIcon("chart.bar", "bar-chart-2") }} />
      <Tabs.Screen name="chart" options={{ title: t("tab_chart"), tabBarIcon: sfIcon("chart.xyaxis.line", "activity") }} />
      <Tabs.Screen name="signals" options={{ title: t("tab_signals"), tabBarIcon: sfIcon("bell.badge", "bell") }} />
      <Tabs.Screen name="intelligence" options={{ title: "Intel", tabBarIcon: sfIcon("brain", "cpu") }} />
      <Tabs.Screen name="chat" options={{ title: t("tab_chat"), tabBarIcon: sfIcon("bubble.left.and.bubble.right", "message-circle") }} />
      <Tabs.Screen name="backtest" options={{ title: t("tab_lab"), tabBarIcon: sfIcon("flask", "filter") }} />
      <Tabs.Screen name="portfolio" options={{ title: t("tab_portfolio"), tabBarIcon: sfIcon("briefcase", "briefcase") }} />
      <Tabs.Screen name="alerts" options={{ title: t("tab_alerts"), tabBarIcon: sfIcon("bell", "alert-circle") }} />
      <Tabs.Screen name="scanner" options={{ title: t("tab_scanner"), tabBarIcon: sfIcon("magnifyingglass", "search") }} />
      <Tabs.Screen name="calendar" options={{ title: t("tab_calendar"), tabBarIcon: sfIcon("calendar", "calendar") }} />
      <Tabs.Screen name="tools" options={{ title: t("tab_tools"), tabBarIcon: sfIcon("wrench", "tool") }} />
      <Tabs.Screen name="settings" options={{ title: t("tab_settings"), tabBarIcon: sfIcon("gearshape", "settings") }} />
    </Tabs>
  );
}

export default function TabLayout() {
  if (isLiquidGlassAvailable()) return <NativeTabLayout />;
  return <ClassicTabLayout />;
}

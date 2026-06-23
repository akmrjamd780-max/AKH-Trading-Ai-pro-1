import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";

import { useColors, useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { SideDrawer } from "@/components/SideDrawer";

// The 5 visible tab routes in order
const VISIBLE_ROUTES = ["index", "chart", "intelligence", "robots", "chat"];

type TabIcon = keyof typeof Feather.glyphMap;
const ROUTE_ICONS: Record<string, TabIcon> = {
  index: "home",
  chart: "activity",
  intelligence: "bar-chart-2",
  robots: "trending-up",
  chat: "message-circle",
};

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const c = useColors();
  const { resolved } = useTheme();
  const isDark = resolved !== "light";
  const isIOS = Platform.OS === "ios";
  const { isRTL, language } = useLanguage();
  const { width: W } = useWindowDimensions();

  const tabW = Math.floor(W / 5);

  const visibleRoutes = state.routes.filter((r) => VISIBLE_ROUTES.includes(r.name));

  const ROUTE_LABELS: Record<string, string> = {
    index: language === "ar" ? "الرئيسية" : "Home",
    chart: language === "ar" ? "الشارت" : "Chart",
    intelligence: language === "ar" ? "تحليلات" : "Analytics",
    robots: language === "ar" ? "المحركات" : "Drivers",
    chat: language === "ar" ? "الدردشة" : "Chat",
  };

  return (
    <View style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
      {isIOS && (
        <BlurView
          intensity={90}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
      )}
      {!isIOS && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]} />
      )}
      <View style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: c.border,
        paddingBottom: Platform.OS === "ios" ? 22 : 6,
        paddingTop: 6,
      }}>
        {visibleRoutes.map((route) => {
          const isActive = state.routes[state.index]?.name === route.name;
          const label = ROUTE_LABELS[route.name] ?? route.name;
          const icon = ROUTE_ICONS[route.name] ?? "circle";
          const color = isActive ? c.primary : c.mutedForeground;

          return (
            <Pressable
              key={route.key}
              onPress={() => navigation.navigate(route.name)}
              style={{ width: tabW, flex: 1, alignItems: "center", position: "relative" }}
            >
              {/* Active underline spanning full tab width */}
              {isActive && (
                <View style={{
                  position: "absolute",
                  top: -6,
                  left: 0,
                  right: 0,
                  height: 2.5,
                  backgroundColor: c.primary,
                  borderBottomLeftRadius: 2,
                  borderBottomRightRadius: 2,
                }} />
              )}
              <Feather name={icon} size={20} color={color} />
              <Text style={{
                color,
                fontSize: 9.5,
                fontFamily: language === "ar" ? "Cairo_500Medium" : "Inter_500Medium",
                marginTop: 3,
              }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <>
      <Tabs
        tabBar={(props) => <CustomTabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="chart" />
        <Tabs.Screen name="intelligence" />
        <Tabs.Screen name="robots" />
        <Tabs.Screen name="chat" />

        {/* Hidden from tab bar */}
        <Tabs.Screen name="portfolio" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="alerts" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="tools" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="settings" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="backtest" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="news" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="signals" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="scanner" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="calendar" options={{ tabBarButton: () => null }} />
        <Tabs.Screen name="heatmap" options={{ tabBarButton: () => null }} />
      </Tabs>
      <SideDrawer />
    </>
  );
}

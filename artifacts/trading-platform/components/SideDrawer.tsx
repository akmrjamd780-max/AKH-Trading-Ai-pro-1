import React, { useEffect, useRef } from "react";
import {
  View, Text, Pressable, Animated, StyleSheet, Dimensions, TouchableWithoutFeedback,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDrawer } from "@/contexts/DrawerContext";

const DRAWER_WIDTH = Dimensions.get("window").width * 0.8;

interface DrawerItem {
  key: string;
  icon: keyof typeof Feather.glyphMap;
  route: string;
  titleAr: string;
  titleEn: string;
}

const DRAWER_ITEMS: DrawerItem[] = [
  { key: "portfolio", icon: "briefcase", route: "/(tabs)/portfolio", titleAr: "المحفظة", titleEn: "Portfolio" },
  { key: "tools", icon: "tool", route: "/(tabs)/tools", titleAr: "الأدوات", titleEn: "Tools" },
  { key: "alerts", icon: "bell", route: "/(tabs)/alerts", titleAr: "التنبيهات", titleEn: "Alerts" },
  { key: "news", icon: "rss", route: "/(tabs)/news", titleAr: "الأخبار", titleEn: "News" },
  { key: "lab", icon: "filter", route: "/(tabs)/backtest", titleAr: "المختبر", titleEn: "Lab" },
  { key: "settings", icon: "settings", route: "/(tabs)/settings", titleAr: "الإعدادات", titleEn: "Settings" },
];

export function SideDrawer() {
  const c = useColors();
  const { isRTL, language } = useLanguage();
  const { isOpen, closeDrawer } = useDrawer();
  const router = useRouter();

  const translateX = useRef(new Animated.Value(isRTL ? DRAWER_WIDTH : -DRAWER_WIDTH)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isOpen) {
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: false,
          tension: 65,
          friction: 11,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: false,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: isRTL ? DRAWER_WIDTH : -DRAWER_WIDTH,
          useNativeDriver: false,
          tension: 65,
          friction: 11,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: false,
        }),
      ]).start();
    }
  }, [isOpen, isRTL]);

  const navigate = (route: string) => {
    closeDrawer();
    setTimeout(() => router.push(route as any), 50);
  };

  if (!isOpen) return null;

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 9999 }]} pointerEvents="box-none">
      <TouchableWithoutFeedback onPress={closeDrawer}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.5)", opacity }]} />
      </TouchableWithoutFeedback>

      <Animated.View
        style={[
          styles.drawer,
          {
            backgroundColor: c.card,
            borderRightColor: isRTL ? undefined : c.border,
            borderLeftColor: isRTL ? c.border : undefined,
            borderRightWidth: isRTL ? 0 : StyleSheet.hairlineWidth,
            borderLeftWidth: isRTL ? StyleSheet.hairlineWidth : 0,
            [isRTL ? "right" : "left"]: 0,
            transform: [{ translateX }],
          },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <View>
            <Text style={[styles.appName, { color: c.primary, fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold" }]}>
              {language === "ar" ? "سهم" : "Sahm"}
            </Text>
            <Text style={[styles.tagline, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular" }]}>
              {language === "ar" ? "تحليل وتداول احترافي" : "Pro trading & analysis"}
            </Text>
          </View>
          <Pressable onPress={closeDrawer} style={styles.closeBtn} hitSlop={8}>
            <Feather name="x" size={20} color={c.mutedForeground} />
          </Pressable>
        </View>

        <View style={styles.itemsContainer}>
          {DRAWER_ITEMS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => navigate(item.route)}
              style={({ pressed }) => [
                styles.item,
                {
                  backgroundColor: pressed ? c.muted : "transparent",
                  flexDirection: isRTL ? "row-reverse" : "row",
                },
              ]}
            >
              <View style={[styles.iconWrapper, { backgroundColor: c.primary + "18" }]}>
                <Feather name={item.icon} size={18} color={c.primary} />
              </View>
              <Text style={[
                styles.itemText,
                {
                  color: c.foreground,
                  fontFamily: isRTL ? "Cairo_600SemiBold" : "Inter_600SemiBold",
                  textAlign: isRTL ? "right" : "left",
                },
              ]}>
                {language === "ar" ? item.titleAr : item.titleEn}
              </Text>
              <Feather
                name={isRTL ? "chevron-left" : "chevron-right"}
                size={16}
                color={c.mutedForeground}
                style={{ marginLeft: isRTL ? 0 : "auto", marginRight: isRTL ? "auto" : 0 }}
              />
            </Pressable>
          ))}
        </View>

        <View style={[styles.footer, { borderTopColor: c.border }]}>
          <Text style={[styles.footerText, { color: c.mutedForeground, fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular", textAlign: isRTL ? "right" : "left" }]}>
            {language === "ar" ? "سهم — منصة تداول وتحليل v2" : "Sahm — Trading Platform v2"}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: "space-between",
    alignItems: "center",
  },
  appName: {
    fontSize: 22,
  },
  tagline: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  itemsContainer: {
    paddingTop: 8,
    flex: 1,
  },
  item: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    alignItems: "center",
    gap: 14,
    borderRadius: 12,
    marginHorizontal: 8,
    marginVertical: 2,
  },
  iconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: {
    fontSize: 15,
    flex: 1,
  },
  footer: {
    padding: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerText: {
    fontSize: 11,
  },
});

import React, { useState } from "react";
import { View, Text, Pressable, TextInput, StyleSheet, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors, useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDrawer } from "@/contexts/DrawerContext";

interface TopBarProps {
  showSearch?: boolean;
  title?: string;
  onSearch?: (q: string) => void;
}

export function TopBar({ showSearch = false, title, onSearch }: TopBarProps) {
  const c = useColors();
  const { theme, setTheme, resolved } = useTheme();
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { openDrawer } = useDrawer();
  const [searchText, setSearchText] = useState("");
  const isDark = resolved !== "light";

  const handleSearch = (text: string) => {
    setSearchText(text);
    onSearch?.(text);
  };

  const toggleTheme = () => {
    if (resolved === "light") setTheme("dark");
    else if (resolved === "dark") setTheme("medium");
    else setTheme("light");
  };

  const toggleLang = () => {
    setLanguage(language === "ar" ? "en" : "ar");
  };

  const themeIcon = resolved === "light" ? "sun" : resolved === "medium" ? "moon" : "moon";

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: c.background,
          borderBottomColor: c.border,
          flexDirection: isRTL ? "row-reverse" : "row",
        },
      ]}
    >
      <Pressable onPress={openDrawer} style={styles.iconBtn} hitSlop={8}>
        <Feather name="menu" size={22} color={c.foreground} />
      </Pressable>

      <View style={styles.centerSection}>
        {showSearch ? (
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: c.muted,
                borderColor: c.border,
                flexDirection: isRTL ? "row-reverse" : "row",
              },
            ]}
          >
            <Feather name="search" size={15} color={c.mutedForeground} />
            <TextInput
              value={searchText}
              onChangeText={handleSearch}
              placeholder={isRTL ? "ابحث عن رمز..." : "Search symbol..."}
              placeholderTextColor={c.mutedForeground}
              style={[
                styles.searchInput,
                {
                  color: c.foreground,
                  fontFamily: isRTL ? "Cairo_400Regular" : "Inter_400Regular",
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
              autoCapitalize="characters"
            />
            {searchText.length > 0 && (
              <Pressable onPress={() => handleSearch("")}>
                <Feather name="x" size={14} color={c.mutedForeground} />
              </Pressable>
            )}
          </View>
        ) : (
          <Text
            style={[
              styles.pageTitle,
              {
                color: c.foreground,
                fontFamily: isRTL ? "Cairo_700Bold" : "Inter_700Bold",
              },
            ]}
            numberOfLines={1}
          >
            {title ?? ""}
          </Text>
        )}
      </View>

      <View style={[styles.rightActions, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable onPress={toggleLang} style={[styles.langBtn, { backgroundColor: c.primary + "20", borderColor: c.primary + "40" }]} hitSlop={8}>
          <Text style={[styles.langText, { color: c.primary, fontFamily: "Inter_700Bold" }]}>
            {language === "ar" ? "En" : "AR"}
          </Text>
        </Pressable>
        <Pressable onPress={toggleTheme} style={styles.iconBtn} hitSlop={8}>
          <Feather name={themeIcon} size={20} color={c.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 56,
    paddingHorizontal: 16,
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  centerSection: {
    flex: 1,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 36,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: 36,
    padding: 0,
  },
  pageTitle: {
    fontSize: 18,
  },
  rightActions: {
    alignItems: "center",
    gap: 4,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  langText: {
    fontSize: 12,
  },
});

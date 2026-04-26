import { createContext, useContext, useState, useEffect, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import colors from "@/constants/colors";
import type { ThemeMode } from "@/lib/types";

type Palette = typeof colors.dark;

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  resolved: "light" | "dark" | "medium";
  c: Palette;
  radius: number;
}

const defaultPalette = colors.dark;

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  setTheme: () => {},
  resolved: "dark",
  c: defaultPalette,
  radius: colors.radius,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("system");
  const sys = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem("sahm_theme").then((saved) => {
      if (saved === "system" || saved === "light" || saved === "dark" || saved === "medium") {
        setThemeState(saved);
      }
    });
  }, []);

  const setTheme = (t: ThemeMode) => {
    setThemeState(t);
    AsyncStorage.setItem("sahm_theme", t);
  };

  const resolved: "light" | "dark" | "medium" = useMemo(() => {
    if (theme === "system") return sys === "light" ? "light" : "dark";
    return theme;
  }, [theme, sys]);

  const c = colors[resolved];

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolved, c, radius: colors.radius }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).c;

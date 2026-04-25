import { useColorScheme } from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import colors from "@/constants/colors";

export function useColors() {
  const systemScheme = useColorScheme();
  const { theme } = useTheme();
  
  let activeScheme: "light" | "dark" | "medium" = "dark"; // Default to dark

  if (theme === "system") {
    activeScheme = systemScheme === "dark" ? "dark" : "light";
  } else {
    activeScheme = theme;
  }

  const palette = colors[activeScheme] || colors.dark;
  return { ...palette, radius: colors.radius };
}

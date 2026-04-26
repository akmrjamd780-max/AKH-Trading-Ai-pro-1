import colors from "@/constants/colors";
import { useColors as useColorsCtx } from "@/contexts/ThemeContext";

export function useColors() {
  const palette = useColorsCtx();
  return { ...palette, radius: colors.radius };
}

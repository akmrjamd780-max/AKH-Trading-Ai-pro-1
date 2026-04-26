import { View, type ViewProps, type ViewStyle } from "react-native";

import { useColors, useTheme } from "@/contexts/ThemeContext";

interface CardProps extends ViewProps {
  padding?: number;
  flat?: boolean;
}

export function Card({ style, padding = 16, flat = false, children, ...rest }: CardProps) {
  const c = useColors();
  const { radius } = useTheme();
  const base: ViewStyle = {
    backgroundColor: c.card,
    borderRadius: radius,
    padding,
    borderWidth: flat ? 0 : 1,
    borderColor: c.border,
  };
  return (
    <View style={[base, style]} {...rest}>
      {children}
    </View>
  );
}

import { View, Text, Pressable, type StyleProp, type ViewStyle } from "react-native";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface SectionProps {
  title: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export function Section({ title, action, style, children }: SectionProps) {
  const c = useColors();
  const { isRTL } = useLanguage();
  return (
    <View style={[{ marginBottom: 18 }, style]}>
      <View
        style={{
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          marginBottom: 10,
        }}
      >
        <Text style={{ color: c.foreground, fontFamily: "Inter_600SemiBold", fontSize: 16 }}>{title}</Text>
        {action ? (
          <Pressable onPress={action.onPress} hitSlop={8}>
            <Text style={{ color: c.primary, fontFamily: "Inter_500Medium", fontSize: 13 }}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

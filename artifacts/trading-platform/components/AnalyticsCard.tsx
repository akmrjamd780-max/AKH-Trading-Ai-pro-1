import React from "react";
import { View, Text, Pressable, type ViewStyle } from "react-native";
import { Feather } from "@expo/vector-icons";

interface AnalyticsCardProps {
  title: string;
  subtitle?: string;
  icon: string;
  iconColor: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
  borderColor?: string;
  c: Record<string, string>;
  style?: ViewStyle;
}

export function AnalyticsCard({
  title,
  subtitle,
  icon,
  iconColor,
  rightAction,
  children,
  borderColor,
  c,
  style,
}: AnalyticsCardProps) {
  return (
    <View
      style={{
        backgroundColor: c.card,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: borderColor || c.border,
        overflow: "hidden",
        ...style,
      }}
    >
      {/* Glassy top */}
      <View
        style={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 8,
          borderBottomWidth: 1,
          borderBottomColor: (borderColor || c.border) + "30",
          backgroundColor: (borderColor || c.border) + "08",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: iconColor + "18",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name={icon as any} size={14} color={iconColor} />
            </View>
            <View>
              <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={{ color: c.mutedForeground, fontSize: 9, fontWeight: "500", marginTop: 1 }}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>
          {rightAction ? rightAction : null}
        </View>
      </View>

      {/* Content */}
      <View style={{ padding: 14 }}>
        {children}
      </View>
    </View>
  );
}

import { View, Text, Pressable } from "react-native";
import { useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { hapticLight, hapticSuccess } from "@/lib/haptic";
import { Feather } from "@expo/vector-icons";
import { Platform } from "react-native";

const VOICE_COMMANDS = [
  { cmd: "show gold", desc: "Open XAUUSD chart" },
  { cmd: "buy eur usd", desc: "Execute BUY on EURUSD" },
  { cmd: "sell bitcoin", desc: "Execute SELL on BTCUSD" },
  { cmd: "show signals", desc: "Navigate to signals tab" },
  { cmd: "set alert", desc: "Open new alert modal" },
  { cmd: "show portfolio", desc: "Navigate to portfolio" },
];

export function VoiceCommand() {
  const c = useColors();
  const { t } = useLanguage();
  const [active, setActive] = useState(false);
  const isIOS = Platform.OS === "ios";

  return (
    <View style={{ width: "100%" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <Text style={{ color: c.foreground, fontSize: 14, fontFamily: "Inter_700Bold" }}>
          {t("voice_command") ?? "Voice Command"}
        </Text>
        <Pressable
          onPress={() => {
            hapticLight();
            setActive(!active);
          }}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 8,
            backgroundColor: active ? c.primary : c.card,
            borderWidth: 1,
            borderColor: active ? c.primary : c.border,
          }}
        >
          <Text style={{ color: active ? c.primaryForeground : c.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
            {active ? (t("listening") ?? "Listening") : (t("activate") ?? "Activate")}
          </Text>
        </Pressable>
      </View>

      <View style={{ padding: 12, backgroundColor: c.card, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
        <Text style={{ color: c.mutedForeground, fontSize: 11, marginBottom: 8, textAlign: "center" }}>
          {t("voice_placeholder") ?? "Voice command framework (placeholder)"}
        </Text>
        {active && (
          <View style={{ alignItems: "center", marginVertical: 12 }}>
            <View style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              backgroundColor: c.primary + "20",
              justifyContent: "center",
              alignItems: "center",
            }}>
              <Feather name="mic" size={24} color={c.primary} />
            </View>
            <Text style={{ color: c.primary, fontSize: 12, marginTop: 8, fontFamily: "Inter_600SemiBold" }}>
              {t("listening") ?? "Listening..."}
            </Text>
          </View>
        )}
        <View style={{ gap: 6, marginTop: 8 }}>
          <Text style={{ color: c.mutedForeground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>
            {t("voice_examples") ?? "Example commands:"}
          </Text>
          {VOICE_COMMANDS.map((v, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 6, backgroundColor: c.muted, borderRadius: 4 }}>
              <Feather name="mic" size={10} color={c.primary} />
              <Text style={{ color: c.foreground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>
                &quot;{v.cmd}&quot;
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: 9, marginLeft: "auto" }}>
                {v.desc}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

import { View, Text, SafeAreaView, ScrollView } from "react-native";
import { CalculatorPanel } from "@/components/CalculatorPanel";
import { CorrelationMatrix } from "@/components/CorrelationMatrix";
import { SessionOverlap } from "@/components/SessionOverlap";
import { TradeChecklist } from "@/components/TradeChecklist";
import { ExportData } from "@/components/ExportData";
import { TrailingStopCalculator } from "@/components/TrailingStopCalculator";
import { TrendLineTool } from "@/components/TrendLineTool";
import { VoiceCommand } from "@/components/VoiceCommand";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function ToolsScreen() {
  const c = useColors();
  const { t } = useLanguage();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, gap: 24 }}>
        <Text style={{ color: c.foreground, fontSize: 22, fontFamily: "Inter_700Bold", marginBottom: 4 }}>
          {t("tools_title") ?? "Trading Tools"}
        </Text>

        {/* Calculator Panel */}
        <CalculatorPanel />

        {/* Session Overlap */}
        <View style={{ marginTop: 8 }}>
          <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("session_title") ?? "Trading Sessions"}
          </Text>
          <SessionOverlap />
        </View>

        {/* Correlation Matrix */}
        <View style={{ marginTop: 8 }}>
          <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("correlation_title") ?? "Correlation Matrix"}
          </Text>
          <CorrelationMatrix />
        </View>

        {/* Trade Checklist */}
        <View style={{ marginTop: 8 }}>
          <TradeChecklist />
        </View>

        {/* ATR Trailing Stop Calculator */}
        <View style={{ marginTop: 8 }}>
          <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("trailing_stop") ?? "ATR Trailing Stop"}
          </Text>
          <TrailingStopCalculator symbol="XAUUSD" />
        </View>

        {/* Trend Line Tool */}
        <View style={{ marginTop: 8 }}>
          <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 8 }}>
            {t("trend_line_tool") ?? "Trend Line Tool"}
          </Text>
          <TrendLineTool symbol="XAUUSD" />
        </View>

        {/* Voice Command */}
        <View style={{ marginTop: 8 }}>
          <VoiceCommand />
        </View>

        {/* Export Data */}
        <View style={{ marginTop: 8 }}>
          <ExportData />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

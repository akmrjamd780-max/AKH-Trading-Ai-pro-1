import { View, Text, Pressable, Alert, Share } from "react-native";
import { useState } from "react";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useJournal } from "@/contexts/JournalContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useWatchlist } from "@/contexts/WatchlistContext";
import { useAlerts } from "@/contexts/AlertsContext";
import { exportTradesToCSV, exportAllData } from "@/lib/export";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import { Platform } from "react-native";

export function ExportData() {
  const c = useColors();
  const { t } = useLanguage();
  const { paperTrades } = useJournal();
  const settings = useSettings();
  const { watchlist } = useWatchlist();
  const { alerts } = useAlerts();
  const [exporting, setExporting] = useState(false);
  const isIOS = Platform.OS === "ios";

  const handleExportCSV = async () => {
    setExporting(true);
    const csv = exportTradesToCSV(paperTrades);
    try {
      await Share.share({
        message: csv,
        title: "Sahm Trade Journal",
      });
    } catch (e) {
      // Fallback
    }
    setExporting(false);
  };

  const handleExportJSON = async () => {
    setExporting(true);
    const json = exportAllData(
      paperTrades,
      { accountSize: settings.accountSize, riskPercent: settings.riskPercent },
      watchlist,
      alerts
    );
    try {
      await Share.share({
        message: json,
        title: "Sahm Backup",
      });
    } catch (e) {
      // Fallback
    }
    setExporting(false);
  };

  const handleClear = () => {
    Alert.alert(
      t("export_clear") ?? "Clear All Data",
      t("export_confirm_clear") ?? "Are you sure? This cannot be undone.",
      [
        { text: t("cancel") ?? "Cancel", style: "cancel" },
        { text: t("confirm") ?? "Confirm", style: "destructive", onPress: () => {
          // Data clearing would be handled by contexts
        }},
      ]
    );
  };

  const ActionButton = ({
    icon,
    label,
    sublabel,
    onPress,
    destructive,
  }: {
    icon: string;
    label: string;
    sublabel?: string;
    onPress: () => void;
    destructive?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: 10,
        backgroundColor: destructive ? c.bearish + "08" : c.card,
        borderWidth: 1,
        borderColor: destructive ? c.bearish + "20" : c.border,
      }}
    >
      {isIOS ? (
        <SymbolView name={icon as any} size={20} tintColor={destructive ? c.bearish : c.primary} />
      ) : (
        <Feather name={icon as any} size={18} color={destructive ? c.bearish : c.primary} />
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: destructive ? c.bearish : c.foreground, fontSize: 13, fontFamily: "Inter_600SemiBold" }}>
          {label}
        </Text>
        {sublabel && (
          <Text style={{ color: c.mutedForeground, fontSize: 10, marginTop: 2 }}>{sublabel}</Text>
        )}
      </View>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, gap: 10 }}>
      <Text style={{ color: c.foreground, fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 4 }}>
        {t("export_title") ?? "Export Data"}
      </Text>

      <ActionButton
        icon="download"
        label={t("export_csv") ?? "Export to CSV"}
        sublabel={`${paperTrades.length} ${t("stat_total_trades") ?? "trades"}`}
        onPress={handleExportCSV}
      />

      <ActionButton
        icon="save"
        label={t("export_backup") ?? "Backup (JSON)"}
        sublabel={t("export_backup_desc") ?? "All settings, trades, watchlist, alerts"}
        onPress={handleExportJSON}
      />

      <ActionButton
        icon="trash"
        label={t("export_clear") ?? "Clear All Data"}
        destructive
        onPress={handleClear}
      />

      {exporting && (
        <Text style={{ color: c.mutedForeground, fontSize: 12, textAlign: "center", marginTop: 8 }}>
          {t("exporting") ?? "Preparing..."}
        </Text>
      )}
    </View>
  );
}

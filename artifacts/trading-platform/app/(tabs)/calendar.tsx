import { View, SafeAreaView } from "react-native";
import { EconomicCalendar } from "@/components/EconomicCalendar";
import { useColors } from "@/contexts/ThemeContext";

export default function CalendarScreen() {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1, padding: 16 }}>
        <EconomicCalendar />
      </View>
    </SafeAreaView>
  );
}

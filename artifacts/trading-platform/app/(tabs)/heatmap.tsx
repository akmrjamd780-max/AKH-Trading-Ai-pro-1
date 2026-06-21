import { View, SafeAreaView } from "react-native";
import { Heatmap } from "@/components/Heatmap";
import { useColors } from "@/contexts/ThemeContext";

export default function HeatmapScreen() {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1, padding: 16 }}>
        <Heatmap />
      </View>
    </SafeAreaView>
  );
}

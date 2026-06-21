import { View, SafeAreaView } from "react-native";
import { Scanner } from "@/components/Scanner";
import { useColors } from "@/contexts/ThemeContext";

export default function ScannerScreen() {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1, padding: 16 }}>
        <Scanner />
      </View>
    </SafeAreaView>
  );
}

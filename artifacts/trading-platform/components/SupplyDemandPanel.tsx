import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { OrderBlock, SupportResistance } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import type { MarketSymbol } from "@/lib/types";

function getOrderBlockStrength(ob: OrderBlock): { label: string; labelAr: string; color: string; icon: string } {
  const touches = ob.touches ?? 0;
  if (touches >= 3) return { label: "Very Strong", labelAr: "قوية جداً", color: "#10B981", icon: "📗" };
  if (touches >= 1) return { label: "Good", labelAr: "جيدة", color: "#3B82F6", icon: "📘" };
  return { label: "Weak", labelAr: "ضعيفة", color: "#F59E0B", icon: "📙" };
}

function getSRStrength(sr: SupportResistance): { label: string; labelAr: string; color: string } {
  if (sr.strength >= 3 && sr.touches >= 3) return { label: "Very Strong", labelAr: "قوية جداً", color: "#10B981" };
  if (sr.strength >= 2 || sr.touches >= 2) return { label: "Good", labelAr: "جيدة", color: "#F59E0B" };
  return { label: "Weak", labelAr: "ضعيفة", color: "#EF4444" };
}

interface Props {
  orderBlocks: OrderBlock[];
  supportResistance: SupportResistance[];
  symbol: MarketSymbol;
  currentPrice?: number;
}

export function SupplyDemandPanel({ orderBlocks, supportResistance, symbol, currentPrice }: Props) {
  const c = useColors();
  const { language, isRTL } = useLanguage();
  const ar = language === "ar";

  const activeOBs = orderBlocks.filter((ob) => !ob.mitigated).slice(0, 6);
  const demandOBs = activeOBs.filter((ob) => ob.type === "demand");
  const supplyOBs = activeOBs.filter((ob) => ob.type === "supply");
  const supports = supportResistance.filter((sr) => sr.type === "support").slice(0, 4);
  const resistances = supportResistance.filter((sr) => sr.type === "resistance").slice(0, 4);

  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, paddingHorizontal: 14, paddingBottom: 10 }}>
      {/* Supply & Demand Zones */}
      <View style={{ flex: 1, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, padding: 10 }}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", marginBottom: 8, gap: 4 }}>
          <Feather name="layers" size={11} color={c.primary} />
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10 }}>
            {ar ? "العرض والطلب" : "Supply & Demand"}
          </Text>
        </View>

        {activeOBs.length === 0 ? (
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "لا توجد مناطق" : "No active zones"}</Text>
        ) : (
          <>
            {demandOBs.length > 0 && (
              <>
                <Text style={{ color: "#10B981", fontSize: 8, fontFamily: "Inter_600SemiBold", marginBottom: 3 }}>
                  {ar ? "طلب" : "DEMAND"}
                </Text>
                {demandOBs.map((ob, i) => {
                  const str = getOrderBlockStrength(ob);
                  const isNear = currentPrice ? currentPrice >= ob.bottom * 0.998 && currentPrice <= ob.top * 1.002 : false;
                  return (
                    <View key={i} style={[styles.zoneRow, { backgroundColor: isNear ? "#10B981" + "15" : "transparent", borderRadius: isNear ? 6 : 0 }]}>
                      <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: str.color, marginRight: 5 }} />
                      <Text style={{ color: c.foreground, fontSize: 9, flex: 1 }}>
                        {formatPrice(symbol, ob.bottom)}–{formatPrice(symbol, ob.top)}
                      </Text>
                      <Text style={{ color: str.color, fontSize: 8, fontFamily: "Inter_600SemiBold" }}>
                        {ar ? str.labelAr : str.label}
                      </Text>
                    </View>
                  );
                })}
              </>
            )}
            {supplyOBs.length > 0 && (
              <>
                <Text style={{ color: "#EF4444", fontSize: 8, fontFamily: "Inter_600SemiBold", marginTop: 5, marginBottom: 3 }}>
                  {ar ? "عرض" : "SUPPLY"}
                </Text>
                {supplyOBs.map((ob, i) => {
                  const str = getOrderBlockStrength(ob);
                  const isNear = currentPrice ? currentPrice >= ob.bottom * 0.998 && currentPrice <= ob.top * 1.002 : false;
                  return (
                    <View key={i} style={[styles.zoneRow, { backgroundColor: isNear ? "#EF4444" + "15" : "transparent", borderRadius: isNear ? 6 : 0 }]}>
                      <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: str.color, marginRight: 5 }} />
                      <Text style={{ color: c.foreground, fontSize: 9, flex: 1 }}>
                        {formatPrice(symbol, ob.bottom)}–{formatPrice(symbol, ob.top)}
                      </Text>
                      <Text style={{ color: str.color, fontSize: 8, fontFamily: "Inter_600SemiBold" }}>
                        {ar ? str.labelAr : str.label}
                      </Text>
                    </View>
                  );
                })}
              </>
            )}
          </>
        )}
      </View>

      {/* Support & Resistance */}
      <View style={{ flex: 1, borderRadius: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, padding: 10 }}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", marginBottom: 8, gap: 4 }}>
          <Feather name="bar-chart-2" size={11} color={c.primary} />
          <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 10 }}>
            {ar ? "الدعم والمقاومة" : "Support & Resistance"}
          </Text>
        </View>

        {supportResistance.length === 0 ? (
          <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{ar ? "لا توجد مستويات" : "No levels found"}</Text>
        ) : (
          <>
            {resistances.length > 0 && (
              <>
                <Text style={{ color: "#EF4444", fontSize: 8, fontFamily: "Inter_600SemiBold", marginBottom: 3 }}>
                  {ar ? "مقاومة" : "RESISTANCE"}
                </Text>
                {resistances.sort((a, b) => a.price - b.price).map((sr, i) => {
                  const str = getSRStrength(sr);
                  const isNear = currentPrice ? Math.abs(currentPrice - sr.price) / sr.price < 0.003 : false;
                  return (
                    <View key={i} style={[styles.zoneRow, { backgroundColor: isNear ? "#EF4444" + "15" : "transparent", borderRadius: isNear ? 6 : 0 }]}>
                      <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: str.color, marginRight: 5 }} />
                      <Text style={{ color: c.foreground, fontSize: 9, flex: 1 }}>{formatPrice(symbol, sr.price)}</Text>
                      <Text style={{ color: str.color, fontSize: 8, fontFamily: "Inter_600SemiBold" }}>
                        {ar ? str.labelAr : str.label}
                      </Text>
                    </View>
                  );
                })}
              </>
            )}
            {supports.length > 0 && (
              <>
                <Text style={{ color: "#10B981", fontSize: 8, fontFamily: "Inter_600SemiBold", marginTop: 5, marginBottom: 3 }}>
                  {ar ? "دعم" : "SUPPORT"}
                </Text>
                {supports.sort((a, b) => b.price - a.price).map((sr, i) => {
                  const str = getSRStrength(sr);
                  const isNear = currentPrice ? Math.abs(currentPrice - sr.price) / sr.price < 0.003 : false;
                  return (
                    <View key={i} style={[styles.zoneRow, { backgroundColor: isNear ? "#10B981" + "15" : "transparent", borderRadius: isNear ? 6 : 0 }]}>
                      <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: str.color, marginRight: 5 }} />
                      <Text style={{ color: c.foreground, fontSize: 9, flex: 1 }}>{formatPrice(symbol, sr.price)}</Text>
                      <Text style={{ color: str.color, fontSize: 8, fontFamily: "Inter_600SemiBold" }}>
                        {ar ? str.labelAr : str.label}
                      </Text>
                    </View>
                  );
                })}
              </>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  zoneRow: { flexDirection: "row", alignItems: "center", paddingVertical: 3, paddingHorizontal: 4, marginBottom: 1 },
});

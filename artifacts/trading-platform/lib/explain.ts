import { Language, ReasonKey, Signal } from "./types";

const REASON_TEXT: Record<ReasonKey, { en: string; ar: string }> = {
  trend_aligned: { en: "Trend aligns with direction", ar: "الاتجاه يدعم القرار" },
  trend_against: { en: "Trend opposes direction", ar: "الاتجاه ضد القرار" },
  fvg_present: { en: "Fair Value Gap detected", ar: "وجود فجوة قيمة عادلة (FVG)" },
  bos_confirmed: { en: "Break of Structure confirmed", ar: "كسر هيكلي مؤكد (BOS)" },
  choch_warning: { en: "Change of Character warning", ar: "تنبيه تغير في الطابع (CHOCH)" },
  rsi_oversold: { en: "RSI in oversold zone", ar: "RSI في منطقة التشبع البيعي" },
  rsi_overbought: { en: "RSI in overbought zone", ar: "RSI في منطقة التشبع الشرائي" },
  rsi_neutral: { en: "RSI in neutral zone", ar: "RSI في منطقة محايدة" },
  adx_strong: { en: "Trend strength is strong (ADX)", ar: "قوة اتجاه عالية (ADX)" },
  adx_weak: { en: "Trend strength is weak (ADX)", ar: "قوة اتجاه ضعيفة (ADX)" },
  near_support: { en: "Price near key support", ar: "السعر قرب دعم رئيسي" },
  near_resistance: { en: "Price near key resistance", ar: "السعر قرب مقاومة رئيسية" },
  liquidity_below: { en: "Liquidity pool below", ar: "سيولة أسفل السعر" },
  liquidity_above: { en: "Liquidity pool above", ar: "سيولة أعلى السعر" },
  mtf_confluence_bull: { en: "Bullish higher-timeframe alignment", ar: "توافق صاعد متعدد الأطر" },
  mtf_confluence_bear: { en: "Bearish higher-timeframe alignment", ar: "توافق هابط متعدد الأطر" },
  volatility_high: { en: "High volatility", ar: "تذبذب مرتفع" },
  volatility_low: { en: "Low volatility", ar: "تذبذب منخفض" },
  volume_spike: { en: "Volume spike detected", ar: "ارتفاع غير اعتيادي في الحجم" },
  rr_acceptable: { en: "Risk/Reward acceptable", ar: "نسبة المخاطرة/العائد مقبولة" },
  rr_low: { en: "Risk/Reward too low", ar: "نسبة المخاطرة/العائد منخفضة" },
  ob_demand_zone: { en: "Price in Order Block demand zone", ar: "السعر في منطقة بلوك أوامر الطلب" },
  ob_supply_zone: { en: "Price at Order Block supply zone", ar: "السعر عند منطقة بلوك أوامر العرض" },
  premium_zone: { en: "Price in premium zone (overbought range)", ar: "السعر في منطقة بريميوم (ذروة الشراء)" },
  discount_zone: { en: "Price in discount zone (oversold range)", ar: "السعر في منطقة ديسكاونت (ذروة البيع)" },
  kill_zone_active: { en: "Active session Kill Zone", ar: "منطقة كيل زون نشطة" },
};

export function reasonText(key: ReasonKey, lang: Language): string {
  return REASON_TEXT[key]?.[lang] ?? key;
}

export function explainSignal(signal: Signal, lang: Language): string[] {
  return signal.reasons.map((r) => reasonText(r, lang));
}

export function summary(signal: Signal, lang: Language): string {
  const verdict =
    signal.state === "BUY" || signal.state === "PENDING_BUY"
      ? lang === "ar"
        ? "فرصة شراء"
        : "Buy opportunity"
      : signal.state === "SELL" || signal.state === "PENDING_SELL"
        ? lang === "ar"
          ? "فرصة بيع"
          : "Sell opportunity"
        : signal.state === "WAIT"
          ? lang === "ar"
            ? "انتظار"
            : "Wait"
          : signal.state === "INVALID"
            ? lang === "ar"
              ? "غير صالح"
              : "Invalid"
            : signal.state === "HIGH_RISK"
              ? lang === "ar"
                ? "مخاطرة مرتفعة"
                : "High risk"
              : lang === "ar"
                ? "محايد"
                : "Neutral";
  return `${verdict} • ${signal.confidence}%`;
}

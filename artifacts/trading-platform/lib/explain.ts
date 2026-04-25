import { Signal } from "./types";
import { useLanguage } from "@/contexts/LanguageContext";

export function getSignalExplanation(signal: Signal, language: "en" | "ar"): string {
  const isAr = language === "ar";
  
  if (signal.state === "NEUTRAL") {
    return isAr 
      ? "السوق في حالة تذبذب حالياً. لا يوجد اتجاه واضح أو زخم قوي يدعم الدخول. يفضل الانتظار حتى تتضح الرؤية وتتشكل فرصة أفضل."
      : "The market is currently ranging. There is no clear trend or strong momentum to support an entry. It is better to wait until the picture clears and a better opportunity forms.";
  }

  const direction = signal.direction === "BUY" ? (isAr ? "شراء" : "BUY") : (isAr ? "بيع" : "SELL");
  const trendScore = signal.factorScores.find(f => f.name === "Trend")?.score || 0;
  const momentumScore = signal.factorScores.find(f => f.name === "Momentum")?.score || 0;

  let explanation = "";

  if (isAr) {
    explanation += `بناءً على التحليل المتعدد الأطر الزمنية، تم رصد فرصة ${direction} قوية بنسبة ثقة ${signal.confidence}%. `;
    
    if (trendScore > 1) {
      explanation += "الاتجاه العام قوي جداً ويدعم هذه الحركة. ";
    } else if (trendScore > 0) {
      explanation += "الاتجاه الحالي إيجابي ويدعم الصفقة. ";
    } else {
      explanation += "رغم أن الاتجاه العام غير داعم بالكامل، إلا أن هناك ارتداد محتمل. ";
    }

    if (momentumScore > 0) {
      explanation += "الزخم الحالي يتزايد مما يؤكد صحة الدخول من المستويات الحالية. ";
    }

    if (signal.patterns.length > 0) {
      explanation += `كما تم رصد نماذج فنية داعمة: ${signal.patterns.join("، ")}. `;
    }

    explanation += `\n\nنوصي بالدخول عند ${signal.entry.toFixed(5)} مع وضع وقف الخسارة عند ${signal.sl.toFixed(5)} لحماية رأس المال. `;
    explanation += `الأهداف المتوقعة هي ${signal.tp1.toFixed(5)} كهدف أول، و ${signal.tp2.toFixed(5)} كهدف ثانٍ.`;
  } else {
    explanation += `Based on multi-timeframe analysis, a strong ${direction} opportunity has been identified with ${signal.confidence}% confidence. `;
    
    if (trendScore > 1) {
      explanation += "The overall trend is very strong and supports this move. ";
    } else if (trendScore > 0) {
      explanation += "The current trend is positive and supports the trade. ";
    } else {
      explanation += "Although the overall trend is not fully supportive, a potential reversal is forming. ";
    }

    if (momentumScore > 0) {
      explanation += "Current momentum is building up, confirming the validity of entering at current levels. ";
    }

    if (signal.patterns.length > 0) {
      explanation += `Supportive technical patterns were also detected: ${signal.patterns.join(", ")}. `;
    }

    explanation += `\n\nWe recommend entering at ${signal.entry.toFixed(5)} with a stop loss at ${signal.sl.toFixed(5)} to protect capital. `;
    explanation += `Expected targets are ${signal.tp1.toFixed(5)} for TP1, and ${signal.tp2.toFixed(5)} for TP2.`;
  }

  return explanation;
}

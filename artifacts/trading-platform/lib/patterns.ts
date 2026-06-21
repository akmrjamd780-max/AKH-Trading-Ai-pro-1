import { Candle } from "./types";

export type PatternKey =
  | "engulfing_bullish"
  | "engulfing_bearish"
  | "pin_bar"
  | "inside_bar"
  | "morning_star"
  | "evening_star"
  | "hammer"
  | "shooting_star"
  | "triangle_ascending"
  | "triangle_descending"
  | "triangle_symmetrical"
  | "wedge_rising"
  | "wedge_falling"
  | "flag_bullish"
  | "flag_bearish"
  | "head_and_shoulders"
  | "inverse_head_and_shoulders"
  | "double_top"
  | "double_bottom"
  | "three_black_crows"
  | "three_white_soldiers"
  | "doji"
  | "dragonfly_doji"
  | "gravestone_doji"
  | "harami"
  | "harami_cross"
  | "piercing"
  | "dark_cloud_cover"
  | "rising_three"
  | "falling_three"
  | "breakaway"
  | "breakaway_bearish";

export interface DetectedPattern {
  key: PatternKey;
  name: string;
  confidence: number;
  startIndex: number;
  endIndex: number;
  direction: "bullish" | "bearish" | "neutral";
  description: string;
}

export function detectPatterns(candles: Candle[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];
  if (candles.length < 5) return patterns;

  // Single candle patterns
  for (let i = 2; i < candles.length; i++) {
    const c = candles[i];
    const body = Math.abs(c.close - c.open);
    const range = c.high - c.low;
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;

    // Doji
    if (body < range * 0.05 && range > 0) {
      patterns.push({
        key: "doji",
        name: "Doji",
        confidence: 60,
        startIndex: i,
        endIndex: i,
        direction: "neutral",
        description: "Indecision pattern — market unsure",
      });
    }

    // Dragonfly Doji
    if (body < range * 0.05 && lowerWick > range * 0.6 && upperWick < range * 0.1) {
      patterns.push({
        key: "dragonfly_doji",
        name: "Dragonfly Doji",
        confidence: 70,
        startIndex: i,
        endIndex: i,
        direction: "bullish",
        description: "Strong rejection of lower prices",
      });
    }

    // Gravestone Doji
    if (body < range * 0.05 && upperWick > range * 0.6 && lowerWick < range * 0.1) {
      patterns.push({
        key: "gravestone_doji",
        name: "Gravestone Doji",
        confidence: 70,
        startIndex: i,
        endIndex: i,
        direction: "bearish",
        description: "Strong rejection of higher prices",
      });
    }

    // Hammer
    if (lowerWick > body * 2 && upperWick < body * 0.5 && body > 0) {
      patterns.push({
        key: "hammer",
        name: "Hammer",
        confidence: 65,
        startIndex: i,
        endIndex: i,
        direction: "bullish",
        description: "Potential bullish reversal after downtrend",
      });
    }

    // Shooting Star
    if (upperWick > body * 2 && lowerWick < body * 0.5 && body > 0) {
      patterns.push({
        key: "shooting_star",
        name: "Shooting Star",
        confidence: 65,
        startIndex: i,
        endIndex: i,
        direction: "bearish",
        description: "Potential bearish reversal after uptrend",
      });
    }

    // Pin Bar
    if ((upperWick > body * 2.5 && lowerWick < body * 0.3) || (lowerWick > body * 2.5 && upperWick < body * 0.3)) {
      patterns.push({
        key: "pin_bar",
        name: "Pin Bar",
        confidence: 75,
        startIndex: i,
        endIndex: i,
        direction: upperWick > lowerWick ? "bearish" : "bullish",
        description: "Strong rejection wick — possible reversal",
      });
    }
  }

  // Two candle patterns
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1];
    const curr = candles[i];
    const prevBody = Math.abs(prev.close - prev.open);
    const currBody = Math.abs(curr.close - curr.open);

    // Bullish Engulfing
    if (prevBody > 0 && currBody > prevBody * 1.2 && prev.close < prev.open && curr.close > curr.open && curr.open < prev.close && curr.close > prev.open) {
      patterns.push({
        key: "engulfing_bullish",
        name: "Bullish Engulfing",
        confidence: 75,
        startIndex: i - 1,
        endIndex: i,
        direction: "bullish",
        description: "Bullish reversal — buyers took control",
      });
    }

    // Bearish Engulfing
    if (prevBody > 0 && currBody > prevBody * 1.2 && prev.close > prev.open && curr.close < curr.open && curr.open > prev.close && curr.close < prev.open) {
      patterns.push({
        key: "engulfing_bearish",
        name: "Bearish Engulfing",
        confidence: 75,
        startIndex: i - 1,
        endIndex: i,
        direction: "bearish",
        description: "Bearish reversal — sellers took control",
      });
    }

    // Harami
    if (prevBody > 0 && currBody < prevBody * 0.6 &&
        ((prev.close > prev.open && curr.close < prev.open && curr.open > prev.close) ||
         (prev.close < prev.open && curr.close > prev.open && curr.open < prev.close))) {
      patterns.push({
        key: "harami",
        name: "Harami",
        confidence: 60,
        startIndex: i - 1,
        endIndex: i,
        direction: "neutral",
        description: "Indecision — possible trend pause",
      });
    }

    // Piercing Pattern
    if (prev.close < prev.open && curr.close > curr.open && curr.open < prev.low && curr.close > prev.open - prevBody * 0.5 && curr.close < prev.open) {
      patterns.push({
        key: "piercing",
        name: "Piercing Pattern",
        confidence: 70,
        startIndex: i - 1,
        endIndex: i,
        direction: "bullish",
        description: "Bullish reversal signal",
      });
    }

    // Dark Cloud Cover
    if (prev.close > prev.open && curr.close < curr.open && curr.open > prev.high && curr.close < prev.open - prevBody * 0.5 && curr.close > prev.open) {
      patterns.push({
        key: "dark_cloud_cover",
        name: "Dark Cloud Cover",
        confidence: 70,
        startIndex: i - 1,
        endIndex: i,
        direction: "bearish",
        description: "Bearish reversal signal",
      });
    }
  }

  // Three candle patterns
  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2];
    const c2 = candles[i - 1];
    const c3 = candles[i];

    // Morning Star
    if (c1.close < c1.open && Math.abs(c2.close - c2.open) < Math.abs(c1.close - c1.open) * 0.3 && c3.close > c3.open && c3.close > (c1.open + c1.close) / 2) {
      patterns.push({
        key: "morning_star",
        name: "Morning Star",
        confidence: 80,
        startIndex: i - 2,
        endIndex: i,
        direction: "bullish",
        description: "Strong bullish reversal pattern",
      });
    }

    // Evening Star
    if (c1.close > c1.open && Math.abs(c2.close - c2.open) < Math.abs(c1.close - c1.open) * 0.3 && c3.close < c3.open && c3.close < (c1.open + c1.close) / 2) {
      patterns.push({
        key: "evening_star",
        name: "Evening Star",
        confidence: 80,
        startIndex: i - 2,
        endIndex: i,
        direction: "bearish",
        description: "Strong bearish reversal pattern",
      });
    }

    // Three Black Crows
    if (c1.close < c1.open && c2.close < c2.open && c3.close < c3.open && c3.close < c2.close && c2.close < c1.close) {
      patterns.push({
        key: "three_black_crows",
        name: "Three Black Crows",
        confidence: 75,
        startIndex: i - 2,
        endIndex: i,
        direction: "bearish",
        description: "Strong bearish continuation",
      });
    }

    // Three White Soldiers
    if (c1.close > c1.open && c2.close > c2.open && c3.close > c3.open && c3.close > c2.close && c2.close > c1.close) {
      patterns.push({
        key: "three_white_soldiers",
        name: "Three White Soldiers",
        confidence: 75,
        startIndex: i - 2,
        endIndex: i,
        direction: "bullish",
        description: "Strong bullish continuation",
      });
    }

    // Inside Bar
    if (c2.high < c1.high && c2.low > c1.low && c3.high < c2.high && c3.low > c2.low) {
      patterns.push({
        key: "inside_bar",
        name: "Inside Bar",
        confidence: 55,
        startIndex: i - 2,
        endIndex: i,
        direction: "neutral",
        description: "Consolidation — breakout pending",
      });
    }
  }

  // Triangle patterns (need 20+ candles)
  if (candles.length >= 20) {
    const recent = candles.slice(-20);
    const highs = recent.map((c) => c.high);
    const lows = recent.map((c) => c.low);

    // Ascending triangle
    const highFlat = Math.abs(Math.max(...highs) - Math.min(...highs.slice(-5))) / Math.max(...highs) < 0.005;
    const lowsRising = lows[0] < lows[lows.length - 1];
    if (highFlat && lowsRising) {
      patterns.push({
        key: "triangle_ascending",
        name: "Ascending Triangle",
        confidence: 60,
        startIndex: candles.length - 20,
        endIndex: candles.length - 1,
        direction: "bullish",
        description: "Bullish continuation — resistance being tested",
      });
    }

    // Descending triangle
    const lowFlat = Math.abs(Math.max(...lows.slice(-5)) - Math.min(...lows)) / Math.min(...lows) < 0.005;
    const highsFalling = highs[0] > highs[highs.length - 1];
    if (lowFlat && highsFalling) {
      patterns.push({
        key: "triangle_descending",
        name: "Descending Triangle",
        confidence: 60,
        startIndex: candles.length - 20,
        endIndex: candles.length - 1,
        direction: "bearish",
        description: "Bearish continuation — support being tested",
      });
    }
  }

  // Sort by confidence descending
  return patterns.sort((a, b) => b.confidence - a.confidence);
}

export function getPatternName(key: PatternKey): string {
  const names: Record<PatternKey, string> = {
    engulfing_bullish: "Bullish Engulfing",
    engulfing_bearish: "Bearish Engulfing",
    pin_bar: "Pin Bar",
    inside_bar: "Inside Bar",
    morning_star: "Morning Star",
    evening_star: "Evening Star",
    hammer: "Hammer",
    shooting_star: "Shooting Star",
    triangle_ascending: "Ascending Triangle",
    triangle_descending: "Descending Triangle",
    triangle_symmetrical: "Symmetrical Triangle",
    wedge_rising: "Rising Wedge",
    wedge_falling: "Falling Wedge",
    flag_bullish: "Bullish Flag",
    flag_bearish: "Bearish Flag",
    head_and_shoulders: "Head & Shoulders",
    inverse_head_and_shoulders: "Inverse H&S",
    double_top: "Double Top",
    double_bottom: "Double Bottom",
    three_black_crows: "Three Black Crows",
    three_white_soldiers: "Three White Soldiers",
    doji: "Doji",
    dragonfly_doji: "Dragonfly Doji",
    gravestone_doji: "Gravestone Doji",
    harami: "Harami",
    harami_cross: "Harami Cross",
    piercing: "Piercing Pattern",
    dark_cloud_cover: "Dark Cloud Cover",
    rising_three: "Rising Three",
    falling_three: "Falling Three",
    breakaway: "Breakaway",
    breakaway_bearish: "Breakaway Bearish",
  };
  return names[key] || key;
}

import { TradingMode } from "./types";

export interface ModePreset {
  mode: TradingMode;
  rsiPeriod: number;
  emaRsiPeriod: number;
  adxThreshold: number;
  swingLength: number;
  atrPeriod: number;
  minRR: number;
  slAtrMul: number;
  tp1AtrMul: number;
  tp2AtrMul: number;
  tp3AtrMul: number;
  enabledFilters: {
    bos: boolean;
    fvg: boolean;
    rsi: boolean;
    adx: boolean;
    sr: boolean;
    mtf: boolean;
    vwap: boolean;
    war_zone: boolean;
    wall: boolean;
    elliott: boolean;
    moon_phase: boolean;
    dxy: boolean;
    macd_div: boolean;
    patterns: boolean;
  };
  noiseTolerance: number;
  confirmationDepth: number;
  signalFrequency: "high" | "medium" | "low";
}

const DEFAULT_FILTERS = {
  bos: true,
  fvg: true,
  rsi: true,
  adx: true,
  sr: true,
  mtf: false,
  vwap: false,
  war_zone: false,
  wall: false,
  elliott: false,
  moon_phase: false,
  dxy: false,
  macd_div: false,
  patterns: false,
};

// CRITICAL: ensure tp1AtrMul / slAtrMul > minRR so signals are not always INVALID
// Ratios: Scalp=1.5x, Balanced=1.8x, Institutional=2.3x, Day=1.6x, Swing=2.7x, Medium=2.2x, Long=3.5x
export const MODE_PRESETS: Record<TradingMode, ModePreset> = {
  "Scalp Fast": {
    mode: "Scalp Fast",
    rsiPeriod: 7,
    emaRsiPeriod: 5,
    adxThreshold: 18,
    swingLength: 2,
    atrPeriod: 14,
    minRR: 1.2,
    slAtrMul: 0.8,       // SL = 0.8 × ATR
    tp1AtrMul: 1.4,      // TP1 = 1.4 × ATR  →  1.4/0.8 = 1.75  >  minRR 1.2 ✓
    tp2AtrMul: 2.4,
    tp3AtrMul: 4.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: false, sr: false },
    noiseTolerance: 0.7,
    confirmationDepth: 1,
    signalFrequency: "high",
  },
  Balanced: {
    mode: "Balanced",
    rsiPeriod: 9,
    emaRsiPeriod: 7,
    adxThreshold: 20,
    swingLength: 4,
    atrPeriod: 14,
    minRR: 1.5,
    slAtrMul: 1.0,       // SL = 1.0 × ATR
    tp1AtrMul: 1.8,      // TP1 = 1.8 × ATR  →  1.8/1.0 = 1.8  >  minRR 1.5 ✓
    tp2AtrMul: 3.5,
    tp3AtrMul: 6.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: true, patterns: true },
    noiseTolerance: 0.5,
    confirmationDepth: 2,
    signalFrequency: "medium",
  },
  Institutional: {
    mode: "Institutional",
    rsiPeriod: 14,
    emaRsiPeriod: 9,
    adxThreshold: 22,
    swingLength: 6,
    atrPeriod: 14,
    minRR: 2.0,
    slAtrMul: 1.2,       // SL = 1.2 × ATR
    tp1AtrMul: 2.8,      // TP1 = 2.8 × ATR  →  2.8/1.2 = 2.33  >  minRR 2.0 ✓
    tp2AtrMul: 5.0,
    tp3AtrMul: 8.0,
    enabledFilters: {
      ...DEFAULT_FILTERS,
      mtf: true,
      vwap: true,
      war_zone: true,
      wall: true,
      dxy: true,
      macd_div: true,
      patterns: true,
    },
    noiseTolerance: 0.3,
    confirmationDepth: 3,
    signalFrequency: "low",
  },
  Swing: {
    mode: "Swing",
    rsiPeriod: 14,
    emaRsiPeriod: 9,
    adxThreshold: 20,
    swingLength: 7,
    atrPeriod: 14,
    minRR: 2.5,
    slAtrMul: 1.5,       // SL = 1.5 × ATR
    tp1AtrMul: 4.0,      // TP1 = 4.0 × ATR  →  4.0/1.5 = 2.67  >  minRR 2.5 ✓
    tp2AtrMul: 8.0,
    tp3AtrMul: 13.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: true, patterns: true, sr: true },
    noiseTolerance: 0.4,
    confirmationDepth: 2,
    signalFrequency: "low",
  },
  Day: {
    mode: "Day",
    rsiPeriod: 9,
    emaRsiPeriod: 7,
    adxThreshold: 18,
    swingLength: 4,
    atrPeriod: 14,
    minRR: 1.3,
    slAtrMul: 0.9,       // SL = 0.9 × ATR
    tp1AtrMul: 1.6,      // TP1 = 1.6 × ATR  →  1.6/0.9 = 1.78  >  minRR 1.3 ✓
    tp2AtrMul: 3.0,
    tp3AtrMul: 5.0,
    enabledFilters: { ...DEFAULT_FILTERS, vwap: true, mtf: true },
    noiseTolerance: 0.55,
    confirmationDepth: 2,
    signalFrequency: "medium",
  },
  Medium: {
    mode: "Medium",
    rsiPeriod: 14,
    emaRsiPeriod: 9,
    adxThreshold: 20,
    swingLength: 6,
    atrPeriod: 14,
    minRR: 2.0,
    slAtrMul: 1.3,       // SL = 1.3 × ATR
    tp1AtrMul: 2.9,      // TP1 = 2.9 × ATR  →  2.9/1.3 = 2.23  >  minRR 2.0 ✓
    tp2AtrMul: 5.5,
    tp3AtrMul: 9.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: true, patterns: true, sr: true },
    noiseTolerance: 0.4,
    confirmationDepth: 2,
    signalFrequency: "low",
  },
  Long: {
    mode: "Long",
    rsiPeriod: 21,
    emaRsiPeriod: 14,
    adxThreshold: 22,
    swingLength: 10,
    atrPeriod: 14,
    minRR: 3.0,
    slAtrMul: 2.0,       // SL = 2.0 × ATR
    tp1AtrMul: 7.0,      // TP1 = 7.0 × ATR  →  7.0/2.0 = 3.5  >  minRR 3.0 ✓
    tp2AtrMul: 14.0,
    tp3AtrMul: 22.0,
    enabledFilters: {
      ...DEFAULT_FILTERS,
      mtf: true,
      patterns: true,
      sr: true,
      macd_div: true,
    },
    noiseTolerance: 0.3,
    confirmationDepth: 3,
    signalFrequency: "low",
  },
};

export const ALL_MODES: TradingMode[] = [
  "Scalp Fast",
  "Balanced",
  "Institutional",
  "Day",
  "Swing",
  "Medium",
  "Long",
];

export function getPreset(mode: TradingMode): ModePreset {
  return MODE_PRESETS[mode];
}

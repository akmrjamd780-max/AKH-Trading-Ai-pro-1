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

export const MODE_PRESETS: Record<TradingMode, ModePreset> = {
  "Scalp Fast": {
    mode: "Scalp Fast",
    rsiPeriod: 7,
    emaRsiPeriod: 5,
    adxThreshold: 18,
    swingLength: 2,
    atrPeriod: 14,
    minRR: 1.0,
    slAtrMul: 1.0,
    tp1AtrMul: 1.0,
    tp2AtrMul: 2.0,
    tp3AtrMul: 3.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: false, sr: false },
    noiseTolerance: 0.7,
    confirmationDepth: 1,
    signalFrequency: "high",
  },
  Balanced: {
    mode: "Balanced",
    rsiPeriod: 9,
    emaRsiPeriod: 7,
    adxThreshold: 22,
    swingLength: 5,
    atrPeriod: 14,
    minRR: 1.5,
    slAtrMul: 1.3,
    tp1AtrMul: 1.5,
    tp2AtrMul: 3.0,
    tp3AtrMul: 4.5,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: true, patterns: true },
    noiseTolerance: 0.5,
    confirmationDepth: 2,
    signalFrequency: "medium",
  },
  Institutional: {
    mode: "Institutional",
    rsiPeriod: 14,
    emaRsiPeriod: 9,
    adxThreshold: 25,
    swingLength: 7,
    atrPeriod: 14,
    minRR: 2.0,
    slAtrMul: 1.5,
    tp1AtrMul: 2.0,
    tp2AtrMul: 4.0,
    tp3AtrMul: 6.0,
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
    adxThreshold: 23,
    swingLength: 8,
    atrPeriod: 14,
    minRR: 2.5,
    slAtrMul: 2.0,
    tp1AtrMul: 2.5,
    tp2AtrMul: 5.0,
    tp3AtrMul: 8.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: true, patterns: true, sr: true },
    noiseTolerance: 0.4,
    confirmationDepth: 2,
    signalFrequency: "low",
  },
  Day: {
    mode: "Day",
    rsiPeriod: 9,
    emaRsiPeriod: 7,
    adxThreshold: 20,
    swingLength: 4,
    atrPeriod: 14,
    minRR: 1.3,
    slAtrMul: 1.2,
    tp1AtrMul: 1.3,
    tp2AtrMul: 2.5,
    tp3AtrMul: 4.0,
    enabledFilters: { ...DEFAULT_FILTERS, vwap: true, mtf: true },
    noiseTolerance: 0.55,
    confirmationDepth: 2,
    signalFrequency: "medium",
  },
  Medium: {
    mode: "Medium",
    rsiPeriod: 14,
    emaRsiPeriod: 9,
    adxThreshold: 22,
    swingLength: 7,
    atrPeriod: 14,
    minRR: 2.0,
    slAtrMul: 1.8,
    tp1AtrMul: 2.0,
    tp2AtrMul: 4.0,
    tp3AtrMul: 6.0,
    enabledFilters: { ...DEFAULT_FILTERS, mtf: true, patterns: true, sr: true },
    noiseTolerance: 0.4,
    confirmationDepth: 2,
    signalFrequency: "low",
  },
  Long: {
    mode: "Long",
    rsiPeriod: 21,
    emaRsiPeriod: 14,
    adxThreshold: 25,
    swingLength: 10,
    atrPeriod: 14,
    minRR: 3.0,
    slAtrMul: 2.5,
    tp1AtrMul: 3.0,
    tp2AtrMul: 6.0,
    tp3AtrMul: 10.0,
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

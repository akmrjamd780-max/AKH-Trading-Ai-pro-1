import { TradingModeContext } from "@/contexts/TradingModeContext";
import { TradingMode } from "./types";

export const MODES: Record<TradingMode, {
  name: TradingMode;
  rsiPeriod: number;
  emaFast: number;
  emaSlow: number;
  rrMin: number;
}> = {
  "Scalp Fast": { name: "Scalp Fast", rsiPeriod: 7, emaFast: 5, emaSlow: 15, rrMin: 1.5 },
  "Balanced": { name: "Balanced", rsiPeriod: 14, emaFast: 9, emaSlow: 21, rrMin: 2.0 },
  "Institutional": { name: "Institutional", rsiPeriod: 14, emaFast: 20, emaSlow: 50, rrMin: 3.0 },
  "Swing": { name: "Swing", rsiPeriod: 14, emaFast: 20, emaSlow: 50, rrMin: 2.5 },
  "Day": { name: "Day", rsiPeriod: 14, emaFast: 9, emaSlow: 21, rrMin: 2.0 },
  "Medium": { name: "Medium", rsiPeriod: 14, emaFast: 20, emaSlow: 50, rrMin: 2.0 },
  "Long": { name: "Long", rsiPeriod: 21, emaFast: 50, emaSlow: 200, rrMin: 3.0 }
};

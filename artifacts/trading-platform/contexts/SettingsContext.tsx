import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { TradingMode } from "@/lib/types";

interface SettingsValue {
  accountSize: number;
  riskPercent: number;
  defaultMode: TradingMode;
  fontScale: number;
  candleUpColor: string;
  candleDownColor: string;
  showGrid: boolean;
  setAccountSize: (n: number) => void;
  setRiskPercent: (n: number) => void;
  setDefaultMode: (m: TradingMode) => void;
  setFontScale: (n: number) => void;
  setCandleUpColor: (c: string) => void;
  setCandleDownColor: (c: string) => void;
  setShowGrid: (v: boolean) => void;
}

const SettingsContext = createContext<SettingsValue>({
  accountSize: 10000,
  riskPercent: 1,
  defaultMode: "Balanced",
  fontScale: 1,
  candleUpColor: "#10B981",
  candleDownColor: "#EF4444",
  showGrid: true,
  setAccountSize: () => {},
  setRiskPercent: () => {},
  setDefaultMode: () => {},
  setFontScale: () => {},
  setCandleUpColor: () => {},
  setCandleDownColor: () => {},
  setShowGrid: () => {},
});

const STORAGE_KEY = "sahm_settings_v2";

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [accountSize, setAS] = useState(10000);
  const [riskPercent, setRP] = useState(1);
  const [defaultMode, setDM] = useState<TradingMode>("Balanced");
  const [fontScale, setFS] = useState(1.0);
  const [candleUpColor, setCUC] = useState("#10B981");
  const [candleDownColor, setCDC] = useState("#EF4444");
  const [showGrid, setSG] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((s) => {
      if (!s) return;
      try {
        const v = JSON.parse(s);
        if (typeof v.accountSize === "number") setAS(v.accountSize);
        if (typeof v.riskPercent === "number") setRP(v.riskPercent);
        if (typeof v.defaultMode === "string") setDM(v.defaultMode);
        if (typeof v.fontScale === "number") setFS(v.fontScale);
        if (typeof v.candleUpColor === "string") setCUC(v.candleUpColor);
        if (typeof v.candleDownColor === "string") setCDC(v.candleDownColor);
        if (typeof v.showGrid === "boolean") setSG(v.showGrid);
      } catch {}
    });
  }, []);

  const persist = (next: Partial<{
    accountSize: number; riskPercent: number; defaultMode: TradingMode;
    fontScale: number; candleUpColor: string; candleDownColor: string; showGrid: boolean;
  }>) => {
    const merged = {
      accountSize: next.accountSize ?? accountSize,
      riskPercent: next.riskPercent ?? riskPercent,
      defaultMode: next.defaultMode ?? defaultMode,
      fontScale: next.fontScale ?? fontScale,
      candleUpColor: next.candleUpColor ?? candleUpColor,
      candleDownColor: next.candleDownColor ?? candleDownColor,
      showGrid: next.showGrid ?? showGrid,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  };

  return (
    <SettingsContext.Provider
      value={{
        accountSize, riskPercent, defaultMode, fontScale, candleUpColor, candleDownColor, showGrid,
        setAccountSize: (n) => { setAS(n); persist({ accountSize: n }); },
        setRiskPercent: (n) => { setRP(n); persist({ riskPercent: n }); },
        setDefaultMode: (m) => { setDM(m); persist({ defaultMode: m }); },
        setFontScale: (n) => { setFS(n); persist({ fontScale: n }); },
        setCandleUpColor: (c) => { setCUC(c); persist({ candleUpColor: c }); },
        setCandleDownColor: (c) => { setCDC(c); persist({ candleDownColor: c }); },
        setShowGrid: (v) => { setSG(v); persist({ showGrid: v }); },
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);

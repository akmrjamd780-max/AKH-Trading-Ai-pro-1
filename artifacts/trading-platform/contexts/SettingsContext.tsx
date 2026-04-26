import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { TradingMode } from "@/lib/types";

interface SettingsValue {
  accountSize: number;
  riskPercent: number;
  defaultMode: TradingMode;
  setAccountSize: (n: number) => void;
  setRiskPercent: (n: number) => void;
  setDefaultMode: (m: TradingMode) => void;
}

const SettingsContext = createContext<SettingsValue>({
  accountSize: 10000,
  riskPercent: 1,
  defaultMode: "Balanced",
  setAccountSize: () => {},
  setRiskPercent: () => {},
  setDefaultMode: () => {},
});

const STORAGE_KEY = "sahm_settings_v1";

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [accountSize, setAS] = useState(10000);
  const [riskPercent, setRP] = useState(1);
  const [defaultMode, setDM] = useState<TradingMode>("Balanced");

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((s) => {
      if (!s) return;
      try {
        const v = JSON.parse(s);
        if (typeof v.accountSize === "number") setAS(v.accountSize);
        if (typeof v.riskPercent === "number") setRP(v.riskPercent);
        if (typeof v.defaultMode === "string") setDM(v.defaultMode);
      } catch {}
    });
  }, []);

  const persist = (next: Partial<{ accountSize: number; riskPercent: number; defaultMode: TradingMode }>) => {
    const merged = {
      accountSize: next.accountSize ?? accountSize,
      riskPercent: next.riskPercent ?? riskPercent,
      defaultMode: next.defaultMode ?? defaultMode,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  };

  return (
    <SettingsContext.Provider
      value={{
        accountSize,
        riskPercent,
        defaultMode,
        setAccountSize: (n) => {
          setAS(n);
          persist({ accountSize: n });
        },
        setRiskPercent: (n) => {
          setRP(n);
          persist({ riskPercent: n });
        },
        setDefaultMode: (m) => {
          setDM(m);
          persist({ defaultMode: m });
        },
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);

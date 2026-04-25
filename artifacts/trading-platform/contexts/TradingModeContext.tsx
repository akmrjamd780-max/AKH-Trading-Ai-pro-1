import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TradingMode } from "@/lib/types";

interface TradingModeContextValue {
  mode: TradingMode;
  setMode: (mode: TradingMode) => void;
}

const TradingModeContext = createContext<TradingModeContextValue>({
  mode: "Balanced",
  setMode: () => {},
});

export function TradingModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<TradingMode>("Balanced");

  useEffect(() => {
    AsyncStorage.getItem("sahm_mode").then((saved) => {
      if (saved) setModeState(saved as TradingMode);
    });
  }, []);

  const setMode = (newMode: TradingMode) => {
    setModeState(newMode);
    AsyncStorage.setItem("sahm_mode", newMode);
  };

  return (
    <TradingModeContext.Provider value={{ mode, setMode }}>
      {children}
    </TradingModeContext.Provider>
  );
}

export const useTradingMode = () => useContext(TradingModeContext);

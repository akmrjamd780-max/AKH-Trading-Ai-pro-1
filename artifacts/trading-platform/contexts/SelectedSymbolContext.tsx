import React, { createContext, useContext, useState } from "react";
import type { MarketSymbol } from "@/lib/types";

interface SelectedSymbolContextValue {
  selectedSymbol: MarketSymbol;
  setSelectedSymbol: (sym: MarketSymbol) => void;
}

const SelectedSymbolContext = createContext<SelectedSymbolContextValue>({
  selectedSymbol: "XAUUSD",
  setSelectedSymbol: () => {},
});

export function SelectedSymbolProvider({ children }: { children: React.ReactNode }) {
  const [selectedSymbol, setSelectedSymbol] = useState<MarketSymbol>("XAUUSD");
  return (
    <SelectedSymbolContext.Provider value={{ selectedSymbol, setSelectedSymbol }}>
      {children}
    </SelectedSymbolContext.Provider>
  );
}

export function useSelectedSymbol() {
  return useContext(SelectedSymbolContext);
}

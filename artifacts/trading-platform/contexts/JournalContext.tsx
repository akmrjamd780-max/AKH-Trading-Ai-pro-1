import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PaperTrade, Signal } from "@/lib/types";

interface JournalContextValue {
  savedSignals: Signal[];
  paperTrades: PaperTrade[];
  saveSignal: (signal: Signal) => void;
  openPaperTrade: (trade: Omit<PaperTrade, "id" | "status" | "openTime">) => void;
  closePaperTrade: (id: string, pnl: number) => void;
}

const JournalContext = createContext<JournalContextValue>({
  savedSignals: [],
  paperTrades: [],
  saveSignal: () => {},
  openPaperTrade: () => {},
  closePaperTrade: () => {},
});

export function JournalProvider({ children }: { children: ReactNode }) {
  const [savedSignals, setSavedSignals] = useState<Signal[]>([]);
  const [paperTrades, setPaperTrades] = useState<PaperTrade[]>([]);

  useEffect(() => {
    AsyncStorage.getItem("sahm_journal_signals").then(saved => {
      if (saved) setSavedSignals(JSON.parse(saved));
    });
    AsyncStorage.getItem("sahm_journal_trades").then(saved => {
      if (saved) setPaperTrades(JSON.parse(saved));
    });
  }, []);

  const saveSignal = (signal: Signal) => {
    const newList = [signal, ...savedSignals.filter(s => s.id !== signal.id)];
    setSavedSignals(newList);
    AsyncStorage.setItem("sahm_journal_signals", JSON.stringify(newList));
  };

  const openPaperTrade = (trade: Omit<PaperTrade, "id" | "status" | "openTime">) => {
    const newTrade: PaperTrade = {
      ...trade,
      id: `pt-${Date.now()}`,
      status: "OPEN",
      openTime: Date.now()
    };
    const newList = [newTrade, ...paperTrades];
    setPaperTrades(newList);
    AsyncStorage.setItem("sahm_journal_trades", JSON.stringify(newList));
  };

  const closePaperTrade = (id: string, pnl: number) => {
    const newList = paperTrades.map(t => 
      t.id === id ? { ...t, status: "CLOSED" as const, pnl, closeTime: Date.now() } : t
    );
    setPaperTrades(newList);
    AsyncStorage.setItem("sahm_journal_trades", JSON.stringify(newList));
  };

  return (
    <JournalContext.Provider value={{ savedSignals, paperTrades, saveSignal, openPaperTrade, closePaperTrade }}>
      {children}
    </JournalContext.Provider>
  );
}

export const useJournal = () => useContext(JournalContext);

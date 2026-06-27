import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_ENGINES, DEFAULT_BOTS, EngineConfig, EngineSignalDetail, runEngine } from "@/lib/engineModels";
import { fetchCandles } from "@/lib/dataProviders";
import type { MarketSymbol, Timeframe } from "@/lib/types";

const STORAGE_KEY = "@engines_state_v2";

interface EnginesContextValue {
  engines: EngineConfig[];
  bots: EngineConfig[];
  startEngine: (id: string) => Promise<void>;
  stopEngine: (id: string) => void;
  updateEngine: (id: string, patch: Partial<EngineConfig>) => void;
  refreshEngine: (id: string) => Promise<void>;
  getEngineById: (id: string) => EngineConfig | undefined;
  allConfigs: EngineConfig[];
  activeCount: number;
  notificationCount: number;
  clearNotifications: () => void;
  globalBusy: boolean;
}

const EnginesContext = createContext<EnginesContextValue>({
  engines: [], bots: [], allConfigs: [], activeCount: 0, notificationCount: 0, globalBusy: false,
  startEngine: async () => {}, stopEngine: () => {}, updateEngine: () => {}, refreshEngine: async () => {},
  getEngineById: () => undefined, clearNotifications: () => {},
});

export function useEngines() { return useContext(EnginesContext); }

export function EnginesProvider({ children }: { children: React.ReactNode }) {
  const [engines, setEngines] = useState<EngineConfig[]>(DEFAULT_ENGINES);
  const [bots, setBots] = useState<EngineConfig[]>(DEFAULT_BOTS);
  const [notificationCount, setNotificationCount] = useState(0);
  const [globalBusy, setGlobalBusy] = useState(false);
  const intervals = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const saved: { engines?: EngineConfig[]; bots?: EngineConfig[] } = JSON.parse(raw);
        if (saved.engines && Array.isArray(saved.engines)) {
          setEngines((prev) => prev.map((e) => {
            const s = saved.engines!.find((x) => x.id === e.id);
            return s ? { ...e, ...s, status: "stopped" } : e;
          }));
        }
        if (saved.bots && Array.isArray(saved.bots)) {
          setBots((prev) => prev.map((b) => {
            const s = saved.bots!.find((x) => x.id === b.id);
            return s ? { ...b, ...s, status: "stopped" } : b;
          }));
        }
      } catch {}
    });
  }, []);

  const persist = useCallback((eng: EngineConfig[], bts: EngineConfig[]) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ engines: eng, bots: bts })).catch(() => {});
  }, []);

  const updateEngineInternal = useCallback((id: string, patch: Partial<EngineConfig>) => {
    setEngines((prev) => {
      const next = prev.map((e) => e.id === id ? { ...e, ...patch } : e);
      setBots((prevBots) => { persist(next, prevBots); return prevBots; });
      return next;
    });
    setBots((prev) => {
      const next = prev.map((b) => b.id === id ? { ...b, ...patch } : b);
      setEngines((prevEng) => { persist(prevEng, next); return prevEng; });
      return next;
    });
  }, [persist]);

  const updateEngine = useCallback((id: string, patch: Partial<EngineConfig>) => {
    setEngines((prev) => prev.map((e) => e.id === id ? { ...e, ...patch } : e));
    setBots((prev) => prev.map((b) => b.id === id ? { ...b, ...patch } : b));
  }, []);

  const runEngineAnalysis = useCallback(async (config: EngineConfig): Promise<EngineSignalDetail | null> => {
    try {
      const tf: Timeframe = config.selectedTimeframes[0] ?? "H1";
      const data = await fetchCandles(config.symbol, tf);
      const signal = runEngine(config, data.candles);
      return signal;
    } catch {
      return null;
    }
  }, []);

  const startEngine = useCallback(async (id: string) => {
    const allConfigs = [...engines, ...bots];
    const config = allConfigs.find((e) => e.id === id);
    if (!config) return;

    updateEngine(id, { status: "warming" });
    const signal = await runEngineAnalysis(config);
    if (signal) {
      const withHistory: Partial<EngineConfig> = {
        status: "active",
        lastSignal: signal,
        signalHistory: [signal, ...(config.signalHistory ?? [])].slice(0, 50),
      };
      updateEngine(id, withHistory);
      setNotificationCount((n) => n + 1);
    } else {
      updateEngine(id, { status: "active" });
    }

    const interval = setInterval(async () => {
      const freshConfig = { ...config, status: "active" as const };
      const newSignal = await runEngineAnalysis(freshConfig);
      if (newSignal) {
        updateEngine(id, {
          lastSignal: newSignal,
          signalHistory: [newSignal, ...(freshConfig.signalHistory ?? [])].slice(0, 50),
        });
        setNotificationCount((n) => n + 1);
      }
    }, 120_000);

    intervals.current.set(id, interval);
  }, [engines, bots, updateEngine, runEngineAnalysis]);

  const stopEngine = useCallback((id: string) => {
    const interval = intervals.current.get(id);
    if (interval) { clearInterval(interval); intervals.current.delete(id); }
    updateEngine(id, { status: "stopped" });
  }, [updateEngine]);

  const refreshEngine = useCallback(async (id: string) => {
    const allConfigs = [...engines, ...bots];
    const config = allConfigs.find((e) => e.id === id);
    if (!config) return;
    setGlobalBusy(true);
    const signal = await runEngineAnalysis(config);
    if (signal) {
      updateEngine(id, {
        lastSignal: signal,
        signalHistory: [signal, ...(config.signalHistory ?? [])].slice(0, 50),
      });
      setNotificationCount((n) => n + 1);
    }
    setGlobalBusy(false);
  }, [engines, bots, updateEngine, runEngineAnalysis]);

  const getEngineById = useCallback((id: string) => {
    return [...engines, ...bots].find((e) => e.id === id);
  }, [engines, bots]);

  const clearNotifications = useCallback(() => setNotificationCount(0), []);

  const activeCount = [...engines, ...bots].filter((e) => e.status === "active").length;
  const allConfigs = [...engines, ...bots];

  return (
    <EnginesContext.Provider value={{
      engines, bots, allConfigs, activeCount, notificationCount, globalBusy,
      startEngine, stopEngine, updateEngine, refreshEngine, getEngineById, clearNotifications,
    }}>
      {children}
    </EnginesContext.Provider>
  );
}

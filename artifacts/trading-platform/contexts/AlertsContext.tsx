import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Alert } from "@/lib/types";

interface AlertsValue {
  alerts: Alert[];
  add: (alert: Omit<Alert, "id" | "createdAt" | "active" | "triggered">) => void;
  remove: (id: string) => void;
  toggle: (id: string) => void;
  clearAll: () => void;
}

const AlertsContext = createContext<AlertsValue>({
  alerts: [],
  add: () => {},
  remove: () => {},
  toggle: () => {},
  clearAll: () => {},
});

const STORAGE_KEY = "sahm_alerts_v1";

export function AlertsProvider({ children }: { children: ReactNode }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((s) => {
      if (!s) return;
      try {
        const v = JSON.parse(s);
        if (Array.isArray(v)) setAlerts(v);
      } catch {}
    });
  }, []);

  const persist = (next: Alert[]) => {
    setAlerts(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  return (
    <AlertsContext.Provider
      value={{
        alerts,
        add: (a) =>
          persist([
            { ...a, id: `al-${Date.now()}`, createdAt: Date.now(), active: true, triggered: false },
            ...alerts,
          ]),
        remove: (id) => persist(alerts.filter((a) => a.id !== id)),
        toggle: (id) => persist(alerts.map((a) => (a.id === id ? { ...a, active: !a.active } : a))),
        clearAll: () => persist([]),
      }}
    >
      {children}
    </AlertsContext.Provider>
  );
}

export const useAlerts = () => useContext(AlertsContext);

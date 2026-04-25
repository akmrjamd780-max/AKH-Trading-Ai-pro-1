import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MarketSymbol } from "@/lib/types";

const DEFAULT_WATCHLIST: MarketSymbol[] = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "BTCUSD", "ETHUSD", "US30", "NAS100"];

interface WatchlistContextValue {
  watchlist: MarketSymbol[];
  addSymbol: (sym: MarketSymbol) => void;
  removeSymbol: (sym: MarketSymbol) => void;
}

const WatchlistContext = createContext<WatchlistContextValue>({
  watchlist: DEFAULT_WATCHLIST,
  addSymbol: () => {},
  removeSymbol: () => {},
});

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const [watchlist, setWatchlistState] = useState<MarketSymbol[]>(DEFAULT_WATCHLIST);

  useEffect(() => {
    AsyncStorage.getItem("sahm_watchlist").then((saved) => {
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setWatchlistState(parsed);
          }
        } catch (e) {}
      }
    });
  }, []);

  const save = (newList: MarketSymbol[]) => {
    setWatchlistState(newList);
    AsyncStorage.setItem("sahm_watchlist", JSON.stringify(newList));
  };

  const addSymbol = (sym: MarketSymbol) => {
    if (!watchlist.includes(sym)) save([...watchlist, sym]);
  };

  const removeSymbol = (sym: MarketSymbol) => {
    save(watchlist.filter(s => s !== sym));
  };

  return (
    <WatchlistContext.Provider value={{ watchlist, addSymbol, removeSymbol }}>
      {children}
    </WatchlistContext.Provider>
  );
}

export const useWatchlist = () => useContext(WatchlistContext);

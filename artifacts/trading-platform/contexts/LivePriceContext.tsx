/**
 * LivePriceContext — single source of truth for live prices across ALL screens.
 * Polls /api/quotes every 5s + WebSocket subscriptions per symbol.
 * All screens call useLivePrice(symbol) or useLivePrices() — no duplicate polling.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { fetchQuotes, subscribeLivePrice, type QuotePayload } from "@/lib/dataProviders";
import { ALL_SYMBOLS } from "@/lib/symbols";
import type { MarketSymbol } from "@/lib/types";

export interface LivePriceContextValue {
  quotes: Map<MarketSymbol, QuotePayload>;
  getQuote: (symbol: MarketSymbol) => QuotePayload | undefined;
  isLoaded: boolean;
  lastUpdated: number | null;
}

const LivePriceContext = createContext<LivePriceContextValue>({
  quotes: new Map(),
  getQuote: () => undefined,
  isLoaded: false,
  lastUpdated: null,
});

const POLL_MS = 5_000;

export function LivePriceProvider({ children }: { children: React.ReactNode }) {
  const [quotes, setQuotes] = useState<Map<MarketSymbol, QuotePayload>>(new Map());
  const [isLoaded, setIsLoaded] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const loadedRef = useRef(false);

  const markLoaded = useCallback(() => {
    if (!loadedRef.current) {
      loadedRef.current = true;
      setIsLoaded(true);
    }
  }, []);

  // Batch poll — refresh ALL symbols at once
  const loadAll = useCallback(async () => {
    try {
      const q = await fetchQuotes(ALL_SYMBOLS);
      if (q.size === 0) return;
      setQuotes(new Map(q) as Map<MarketSymbol, QuotePayload>);
      setLastUpdated(Date.now());
      markLoaded();
    } catch { /* silent */ }
  }, [markLoaded]);

  useEffect(() => {
    loadAll();
    const t = setInterval(loadAll, POLL_MS);
    return () => clearInterval(t);
  }, [loadAll]);

  // Per-symbol WebSocket for real-time ticks (sub-second when available)
  useEffect(() => {
    const unsubs = ALL_SYMBOLS.map((sym) =>
      subscribeLivePrice(sym, (q: QuotePayload) => {
        setQuotes((prev) => {
          const next = new Map(prev);
          next.set(sym, q);
          return next;
        });
        setLastUpdated(Date.now());
        markLoaded();
      })
    );
    return () => unsubs.forEach((fn) => fn());
  }, [markLoaded]);

  const getQuote = useCallback(
    (symbol: MarketSymbol) => quotes.get(symbol),
    [quotes]
  );

  return (
    <LivePriceContext.Provider value={{ quotes, getQuote, isLoaded, lastUpdated }}>
      {children}
    </LivePriceContext.Provider>
  );
}

/** Get live quote for a single symbol */
export function useLivePrice(symbol: MarketSymbol): QuotePayload | undefined {
  const { quotes } = useContext(LivePriceContext);
  return quotes.get(symbol);
}

/** Get the full live price context */
export function useLivePrices(): LivePriceContextValue {
  return useContext(LivePriceContext);
}

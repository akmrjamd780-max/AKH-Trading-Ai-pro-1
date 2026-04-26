import { MarketSymbol, SymbolMeta } from "./types";

export const SYMBOL_META: Record<MarketSymbol, SymbolMeta> = {
  XAUUSD: { symbol: "XAUUSD", display: "Gold / USD", category: "metals", decimals: 2, pipSize: 0.1, contractSize: 100, basePrice: 2380, volatility: 0.008, spread: 0.3 },
  XAGUSD: { symbol: "XAGUSD", display: "Silver / USD", category: "metals", decimals: 3, pipSize: 0.01, contractSize: 5000, basePrice: 28.5, volatility: 0.012, spread: 0.02 },
  EURUSD: { symbol: "EURUSD", display: "Euro / Dollar", category: "fx", decimals: 5, pipSize: 0.0001, contractSize: 100000, basePrice: 1.0875, volatility: 0.0035, spread: 0.00008 },
  GBPUSD: { symbol: "GBPUSD", display: "Pound / Dollar", category: "fx", decimals: 5, pipSize: 0.0001, contractSize: 100000, basePrice: 1.2680, volatility: 0.0045, spread: 0.0001 },
  USDJPY: { symbol: "USDJPY", display: "Dollar / Yen", category: "fx", decimals: 3, pipSize: 0.01, contractSize: 100000, basePrice: 154.85, volatility: 0.005, spread: 0.012 },
  USDCHF: { symbol: "USDCHF", display: "Dollar / Franc", category: "fx", decimals: 5, pipSize: 0.0001, contractSize: 100000, basePrice: 0.9095, volatility: 0.004, spread: 0.0001 },
  AUDUSD: { symbol: "AUDUSD", display: "Aussie / Dollar", category: "fx", decimals: 5, pipSize: 0.0001, contractSize: 100000, basePrice: 0.6585, volatility: 0.0048, spread: 0.0001 },
  USDCAD: { symbol: "USDCAD", display: "Dollar / Loonie", category: "fx", decimals: 5, pipSize: 0.0001, contractSize: 100000, basePrice: 1.3725, volatility: 0.004, spread: 0.00012 },
  BTCUSD: { symbol: "BTCUSD", display: "Bitcoin", category: "crypto", decimals: 1, pipSize: 1, contractSize: 1, basePrice: 67250, volatility: 0.025, spread: 8 },
  ETHUSD: { symbol: "ETHUSD", display: "Ethereum", category: "crypto", decimals: 2, pipSize: 0.1, contractSize: 1, basePrice: 3265, volatility: 0.03, spread: 1.2 },
  SOLUSD: { symbol: "SOLUSD", display: "Solana", category: "crypto", decimals: 2, pipSize: 0.01, contractSize: 1, basePrice: 165, volatility: 0.04, spread: 0.15 },
  US30: { symbol: "US30", display: "Dow Jones", category: "indices", decimals: 1, pipSize: 1, contractSize: 1, basePrice: 39280, volatility: 0.008, spread: 1.5 },
  NAS100: { symbol: "NAS100", display: "Nasdaq 100", category: "indices", decimals: 1, pipSize: 1, contractSize: 1, basePrice: 18420, volatility: 0.012, spread: 1.2 },
  SPX500: { symbol: "SPX500", display: "S&P 500", category: "indices", decimals: 2, pipSize: 0.1, contractSize: 1, basePrice: 5285, volatility: 0.007, spread: 0.4 },
  USOIL: { symbol: "USOIL", display: "WTI Crude", category: "energy", decimals: 2, pipSize: 0.01, contractSize: 1000, basePrice: 78.45, volatility: 0.018, spread: 0.04 },
};

export const ALL_SYMBOLS: MarketSymbol[] = Object.keys(SYMBOL_META) as MarketSymbol[];

export function symbolMeta(s: MarketSymbol): SymbolMeta {
  return SYMBOL_META[s];
}

export function symbolsByCategory(cat: SymbolMeta["category"]): MarketSymbol[] {
  return ALL_SYMBOLS.filter((s) => SYMBOL_META[s].category === cat);
}

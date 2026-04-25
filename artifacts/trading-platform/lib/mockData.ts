import { Candle, MarketSymbol, Timeframe } from "./types";

// Seeded random number generator
function xoshiro128ss(a: number, b: number, c: number, d: number) {
  return function() {
    const t = b << 9;
    let r = a * 5;
    r = (r << 7 | r >>> 25) * 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = d << 11 | d >>> 21;
    return (r >>> 0) / 4294967296;
  };
}

function getSeed(symbol: MarketSymbol, timeframe: Timeframe): number {
  let h = 0;
  const str = symbol + timeframe;
  for (let i = 0; i < str.length; i++)
    h = Math.imul(31, h) + str.charCodeAt(i) | 0;
  return h;
}

export function generateCandles(symbol: MarketSymbol, timeframe: Timeframe, count: number = 100): Candle[] {
  const seed = getSeed(symbol, timeframe);
  const rng = xoshiro128ss(seed, seed + 1, seed + 2, seed + 3);

  let basePrice = 1000;
  if (symbol.includes("JPY")) basePrice = 150;
  if (symbol === "BTCUSD") basePrice = 65000;
  if (symbol === "ETHUSD") basePrice = 3500;
  if (symbol === "XAUUSD") basePrice = 2300;
  if (symbol === "EURUSD" || symbol === "GBPUSD") basePrice = 1.1;

  let currentPrice = basePrice;
  const candles: Candle[] = [];
  const now = Date.now();
  
  // Time delta in ms
  let dt = 60000;
  if (timeframe === "M5") dt *= 5;
  if (timeframe === "M15") dt *= 15;
  if (timeframe === "M30") dt *= 30;
  if (timeframe === "H1") dt *= 60;
  if (timeframe === "H4") dt *= 240;
  if (timeframe === "D1") dt *= 1440;
  if (timeframe === "W1") dt *= 10080;

  const volatility = basePrice * 0.002; // 0.2% per candle base

  for (let i = count; i > 0; i--) {
    const time = now - i * dt;
    const change = (rng() - 0.5) * 2 * volatility;
    
    const open = currentPrice;
    const close = currentPrice + change;
    
    // Add wicks
    const high = Math.max(open, close) + rng() * volatility * 0.5;
    const low = Math.min(open, close) - rng() * volatility * 0.5;
    
    const volume = Math.floor(rng() * 10000) + 1000;

    candles.push({ time, open, high, low, close, volume });
    currentPrice = close;
  }

  return candles;
}

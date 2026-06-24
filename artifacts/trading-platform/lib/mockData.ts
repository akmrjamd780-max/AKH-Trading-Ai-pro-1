import { Candle, MarketSymbol, Timeframe } from "./types";
import { symbolMeta } from "./symbols";

function xoshiro128ss(a: number, b: number, c: number, d: number) {
  return function () {
    const t = b << 9;
    let r = a * 5;
    r = ((r << 7) | (r >>> 25)) * 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = (d << 11) | (d >>> 21);
    return (r >>> 0) / 4294967296;
  };
}

function getSeed(symbol: MarketSymbol, timeframe: Timeframe): number {
  let h = 0;
  const str = symbol + timeframe;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}

const TIMEFRAME_MS: Record<Timeframe, number> = {
  M1: 60_000, M3: 180_000, M5: 300_000, M10: 600_000, M15: 900_000, M20: 1_200_000, M30: 1_800_000, M45: 2_700_000,
  H1: 3_600_000, H2: 7_200_000, H4: 14_400_000, D1: 86_400_000, W1: 604_800_000, MN: 2_592_000_000,
};

export function timeframeMs(tf: Timeframe): number {
  return TIMEFRAME_MS[tf];
}

export function generateCandles(
  symbol: MarketSymbol,
  timeframe: Timeframe,
  count: number = 240,
): Candle[] {
  const seed = getSeed(symbol, timeframe);
  const rng = xoshiro128ss(seed | 0, (seed + 1) | 0, (seed + 2) | 0, (seed + 3) | 0);
  const meta = symbolMeta(symbol);

  let price = meta.basePrice;
  const baseVol = meta.basePrice * meta.volatility;

  const candles: Candle[] = [];
  const dt = TIMEFRAME_MS[timeframe];
  const now = Math.floor(Date.now() / dt) * dt;

  // Generate regimes (trend / range / breakout)
  const regimeLen = 18 + Math.floor(rng() * 22);
  let regimeStart = 0;
  let regimeBias = (rng() - 0.5) * 0.6;
  let regimeStrength = 0.4 + rng() * 0.8;

  for (let i = count - 1; i >= 0; i--) {
    if (i % regimeLen === 0) {
      regimeBias = (rng() - 0.5) * 0.6;
      regimeStrength = 0.3 + rng() * 1.2;
      regimeStart = i;
    }

    const time = now - i * dt;

    // Volatility breathing (higher near "session opens")
    const hour = new Date(time).getUTCHours();
    const sessionMul =
      hour >= 7 && hour <= 9 ? 1.4 : hour >= 13 && hour <= 16 ? 1.6 : hour >= 0 && hour <= 4 ? 0.7 : 1;

    const noise = (rng() - 0.5) * 2;
    const drift = regimeBias * regimeStrength;
    const change = (drift * 0.4 + noise * 0.9) * baseVol * sessionMul;

    const open = price;
    const close = price + change;

    // Candle body / wick proportions
    const range = Math.abs(change) + baseVol * (0.3 + rng() * 0.7) * sessionMul;
    const upWick = range * (0.15 + rng() * 0.55);
    const dnWick = range * (0.15 + rng() * 0.55);
    const high = Math.max(open, close) + upWick;
    const low = Math.min(open, close) - dnWick;

    // Volume spikes near regime starts
    const proximityToRegime = Math.exp(-((i - regimeStart) ** 2) / 12);
    const volBase = 1000 + rng() * 4000;
    const volume = Math.floor(volBase * (1 + proximityToRegime * 3 + Math.abs(change) / baseVol));

    candles.push({ time, open, high, low, close, volume });
    price = close;
  }

  return candles;
}

export function lastClose(symbol: MarketSymbol, timeframe: Timeframe = "M15"): number {
  const c = generateCandles(symbol, timeframe, 60);
  return c[c.length - 1].close;
}

export function previousClose(symbol: MarketSymbol, timeframe: Timeframe = "M15"): number {
  const c = generateCandles(symbol, timeframe, 60);
  return c[Math.max(0, c.length - 25)].close;
}

export function dailyChange(symbol: MarketSymbol): number {
  const c = generateCandles(symbol, "M15", 100);
  const last = c[c.length - 1].close;
  const open = c[Math.max(0, c.length - 96)].open;
  return ((last - open) / open) * 100;
}

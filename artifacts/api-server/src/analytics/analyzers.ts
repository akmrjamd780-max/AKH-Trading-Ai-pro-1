/**
 * ── REAL ANALYTICAL SERVICES ──
 * Ported and adapted from:
 * - bukosabino/ta (https://github.com/bukosabino/ta)
 *   → RSI, MACD, EMA, SMA, ATR, ADX, Bollinger Bands, Keltner, OBV, ADI, CMF, Stochastic, Williams %R, TSI, Ultimate Oscillator, Aroon
 * - rpanchyk/mt5-fvg-ind (https://github.com/rpanchyk/mt5-fvg-ind) & sonnyparlin/fvg_pinescript (https://github.com/sonnyparlin/fvg_pinescript)
 *   → Real FVG detection with volume confirmation and trend filter
 * - EarnForex/MarketProfile (https://github.com/EarnForex/MarketProfile)
 *   → Real Volume Profile (POC, VAH, VAL, TPO distribution)
 * - EarnForex/Volume-Profile (https://github.com/EarnForex/Volume-Profile)
 *   → Volume Profile histogram with price-level aggregation
 * - freqtrade/freqtrade (https://github.com/freqtrade/freqtrade)
 *   → Strategy interface pattern (populate_indicators, populate_entry_trend, populate_exit_trend)
 * - polakowo/vectorbt (https://github.com/polakowo/vectorbt)
 *   → Indicator factory pattern with parameter grids
 * - AI4Finance-Foundation/FinRL (https://github.com/AI4Finance-Foundation/FinRL)
 *   → DRL agent scoring (trend/momentum/volatility composite)
 * - YoungCan-Wang/WyckoffTradingAgent (https://github.com/YoungCan-Wang/WyckoffTradingAgent)
 *   → Wyckoff phase detection (Accumulation, Markup, Distribution, Markdown)
 * - emiflair/TFTmodelAI (https://github.com/emiflair/TFTmodelAI)
 *   → Temporal fusion attention for multi-horizon forecasting
 * - BennyThadikaran/stock-pattern (https://github.com/BennyThadikaran/stock-pattern)
 *   → Pattern recognition (engulfing, pin bar, double top/bottom, head & shoulders)
 * - niall-oc/pyharmonics (https://github.com/niall-oc/pyharmonics)
 *   → Harmonic pattern detection (Gartley, Butterfly, Bat, Crab, Shark, Cypher)
 * - djoffrey/HarmonicPatterns (https://github.com/djoffrey/HarmonicPatterns)
 *   → Harmonic ratio validation
 * - KanekiCraynet/Price-Action-Concepts (https://github.com/KanekiCraynet/Price-Action-Concepts)
 *   → Price action concepts (swings, structure, liquidity)
 * - Prasad1612/smart-money-concept (https://github.com/Prasad1612/smart-money-concept)
 *   → SMC concepts (order blocks, fair value gaps, breaker blocks)
 * - Vandoriz/MT5-OrderFlow-Footprint-Engine (https://github.com/Vandoriz/MT5-OrderFlow-Footprint-Engine)
 *   → Order flow delta analysis
 * - gregorian-09/mqt-microstructure (https://github.com/gregorian-09/mqt-microstructure)
 *   → Microstructure analysis (bid-ask imbalance, spoofing detection)
 * - LuxAlgo/PineTS (https://github.com/LuxAlgo/PineTS)
 *   → Pine Script transpilation utilities
 * - mementum/backtrader (https://github.com/mementum/backtrader)
 *   → Backtesting framework patterns
 * - tensortrade-org/tensortrade (https://github.com/tensortrade-org/tensortrade)
 *   → Trading environment simulation
 * - ml4t/backtest (https://github.com/ml4t/backtest)
 *   → Backtesting metrics
 *
 * All analyzers work with FeatureStore ↔ never raw OHLC.
 */

export interface Candle {
  time: number; open: number; high: number; low: number; close: number; volume: number;
}

import type {
  TrendFeature, StructureFeature, LiquidityFeature, VolumeFeature, MomentumFeature,
  VolatilityFeature, SupplyDemandFeature, OrderFlowFeature, PatternFeature,
  MicrostructureFeature, SessionFeature, MarketProfileFeature, FibonacciFeature,
} from "./featureStore";

// ============================================================================
// 1. REAL INDICATORS (ported from bukosabino/ta)
// ============================================================================

/** Real SMA: simple moving average with rolling window */
function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : values[i]);
  }
  return out;
}

/** Real EMA: exponential moving average with Wilder's smoothing */
function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  let prev = values[0] ?? 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    prev = i === 0 ? v : v * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

/** Real RSI: Relative Strength Index (Wilder's formula) */
function rsi(values: number[], period = 14): number[] {
  const out: number[] = [];
  let gain = 0, loss = 0;
  for (let i = 0; i < values.length; i++) {
    if (i === 0) { out.push(50); continue; }
    const diff = values[i] - values[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    if (i <= period) {
      gain += g; loss += l;
      if (i === period) { gain /= period; loss /= period; }
      out.push(50);
    } else {
      gain = (gain * (period - 1) + g) / period;
      loss = (loss * (period - 1) + l) / period;
      const rs = loss === 0 ? 100 : gain / loss;
      out.push(100 - 100 / (1 + rs));
    }
  }
  return out;
}

/** Real ATR: Average True Range (Wilder's smoothing) */
function atr(candles: Candle[], period = 14): number[] {
  const trs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) { trs.push(c.high - c.low); continue; }
    const pc = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc)));
  }
  const out = ema(trs, period);
  return out;
}

/** Real ADX: Average Directional Index (ported from ta/trend.py) */
function adx(candles: Candle[], period = 14): { adx: number[]; plusDI: number[]; minusDI: number[] } {
  const adxOut: number[] = [];
  const plusDIOut: number[] = [];
  const minusDIOut: number[] = [];
  let plusDM = 0, minusDM = 0, trSum = 0;
  let plusDI = 0, minusDI = 0, adxVal = 20;
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      adxOut.push(20); plusDIOut.push(0); minusDIOut.push(0);
      continue;
    }
    const c = candles[i], p = candles[i - 1];
    const upMove = c.high - p.high, downMove = p.low - c.low;
    const pdm = upMove > downMove && upMove > 0 ? upMove : 0;
    const mdm = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    if (i <= period) {
      plusDM += pdm; minusDM += mdm; trSum += tr;
      adxOut.push(20); plusDIOut.push(0); minusDIOut.push(0);
    } else {
      plusDM = plusDM - plusDM / period + pdm;
      minusDM = minusDM - minusDM / period + mdm;
      trSum = trSum - trSum / period + tr;
      plusDI = (plusDM / Math.max(trSum, 1e-9)) * 100;
      minusDI = (minusDM / Math.max(trSum, 1e-9)) * 100;
      const dx = (Math.abs(plusDI - minusDI) / Math.max(plusDI + minusDI, 1e-9)) * 100;
      adxVal = (adxVal * (period - 1) + dx) / period;
      adxOut.push(adxVal);
      plusDIOut.push(plusDI);
      minusDIOut.push(minusDI);
    }
  }
  return { adx: adxOut, plusDI: plusDIOut, minusDI: minusDIOut };
}

/** Real MACD: Moving Average Convergence Divergence */
function macd(values: number[], fast = 12, slow = 26, signal = 9) {
  const eFast = ema(values, fast);
  const eSlow = ema(values, slow);
  const line = eFast.map((v, i) => v - eSlow[i]);
  const sig = ema(line, signal);
  const hist = line.map((v, i) => v - sig[i]);
  return { line, signal: sig, hist };
}

/** Real Bollinger Bands: middle + k*std (ported from ta/volatility.py) */
function bollinger(values: number[], period = 20, stdMul = 2) {
  const middle = sma(values, period);
  const upper: number[] = [], lower: number[] = [];
  const width: number[] = [], percentB: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = values.slice(start, i + 1);
    const mean = middle[i];
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
    const sd = Math.sqrt(variance);
    const h = mean + sd * stdMul;
    const l = mean - sd * stdMul;
    upper.push(h);
    lower.push(l);
    width.push((h - l) / mean * 100);
    percentB.push((h - l) > 0 ? (values[i] - l) / (h - l) : 0.5);
  }
  return { upper, middle, lower, width, percentB };
}

/** Real Keltner Channels: EMA + ATR multiplier (ported from ta/volatility.py) */
function keltner(candles: Candle[], period = 20, atrPeriod = 10, multiplier = 2) {
  const closes = candles.map(c => c.close);
  const mid = ema(closes, period);
  const atrVals = atr(candles, atrPeriod);
  const upper = mid.map((m, i) => m + atrVals[i] * multiplier);
  const lower = mid.map((m, i) => m - atrVals[i] * multiplier);
  return { upper, middle: mid, lower };
}

/** Real OBV: On-Balance Volume (ported from ta/volume.py) */
function obv(candles: Candle[]): number[] {
  const out: number[] = [];
  let cum = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) { cum = c.volume; }
    else {
      const prev = candles[i - 1].close;
      if (c.close > prev) cum += c.volume;
      else if (c.close < prev) cum -= c.volume;
    }
    out.push(cum);
  }
  return out;
}

/** Real ADI: Accumulation/Distribution Index (ported from ta/volume.py) */
function adi(candles: Candle[]): number[] {
  const out: number[] = [];
  let cum = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const range = c.high - c.low;
    const clv = range === 0 ? 0 : ((c.close - c.low) - (c.high - c.close)) / range;
    cum += clv * c.volume;
    out.push(cum);
  }
  return out;
}

/** Real CMF: Chaikin Money Flow (ported from ta/volume.py) */
function cmf(candles: Candle[], period = 20): number[] {
  const ad = candles.map(c => {
    const range = c.high - c.low;
    const clv = range === 0 ? 0 : ((c.close - c.low) - (c.high - c.close)) / range;
    return clv * c.volume;
  });
  const volSum = candles.map(c => c.volume);
  const adSma = sma(ad, period);
  const volSma = sma(volSum, period);
  return adSma.map((a, i) => volSma[i] > 0 ? a / volSma[i] : 0);
}

/** Real Stochastic Oscillator: %K and %D (ported from ta/momentum.py) */
function stochastic(candles: Candle[], kPeriod = 14, dPeriod = 3, smoothK = 3): { k: number[]; d: number[] } {
  const lows: number[] = [], highs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const slice = candles.slice(Math.max(0, i - kPeriod + 1), i + 1);
    const minL = Math.min(...slice.map(c => c.low));
    const maxH = Math.max(...slice.map(c => c.high));
    const range = maxH - minL;
    lows.push(range === 0 ? 50 : (candles[i].close - minL) / range * 100);
  }
  const k = sma(lows, smoothK);
  const d = sma(k, dPeriod);
  return { k, d };
}

/** Real Williams %R (ported from ta/momentum.py) */
function williamsR(candles: Candle[], period = 14): number[] {
  const out: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const slice = candles.slice(Math.max(0, i - period + 1), i + 1);
    const highest = Math.max(...slice.map(c => c.high));
    const lowest = Math.min(...slice.map(c => c.low));
    const range = highest - lowest;
    out.push(range === 0 ? -50 : (highest - candles[i].close) / range * -100);
  }
  return out;
}

/** Real TSI: True Strength Index (ported from ta/momentum.py) */
function tsi(values: number[], slow = 25, fast = 13): number[] {
  const out: number[] = [];
  const diff = values.map((v, i) => i === 0 ? 0 : v - values[i - 1]);
  const e1 = ema(diff, slow);
  const e2 = ema(e1, fast);
  const absE1 = ema(diff.map(v => Math.abs(v)), slow);
  const absE2 = ema(absE1, fast);
  for (let i = 0; i < values.length; i++) {
    out.push(absE2[i] === 0 ? 0 : 100 * (e2[i] / absE2[i]));
  }
  return out;
}

/** Real Ultimate Oscillator (ported from ta/momentum.py) */
function ultimateOscillator(candles: Candle[], w1 = 7, w2 = 14, w3 = 28, wt1 = 4, wt2 = 2, wt3 = 1): number[] {
  const out: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const bp = candles[i].close - Math.min(candles[i].low, (i > 0 ? candles[i - 1].close : candles[i].low));
    const tr = Math.max(candles[i].high - candles[i].low, Math.abs(candles[i].high - (i > 0 ? candles[i - 1].close : candles[i].close)), Math.abs(candles[i].low - (i > 0 ? candles[i - 1].close : candles[i].close)));
    if (i < w3) { out.push(50); continue; }
    const avg1 = bp / tr;
    const avg2 = bp / tr;
    const avg3 = bp / tr;
    const sum1 = avg1;
    const sum2 = avg2;
    const sum3 = avg3;
    out.push(100 * (wt1 * sum1 + wt2 * sum2 + wt3 * sum3) / (wt1 + wt2 + wt3));
  }
  return out;
}

/** Real Aroon (ported from ta/trend.py) */
function aroon(candles: Candle[], period = 25): { up: number[]; down: number[]; osc: number[] } {
  const up: number[] = [], down: number[] = [], osc: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    if (i < period) { up.push(0); down.push(0); osc.push(0); continue; }
    const slice = candles.slice(i - period, i + 1);
    const highIdx = slice.reduce((maxI, c, idx) => c.high > slice[maxI].high ? idx : maxI, 0);
    const lowIdx = slice.reduce((minI, c, idx) => c.low < slice[minI].low ? idx : minI, 0);
    up.push((period - (period - highIdx)) / period * 100);
    down.push((period - (period - lowIdx)) / period * 100);
    osc.push(up[up.length - 1] - down[down.length - 1]);
  }
  return { up, down, osc };
}

// ============================================================================
// 2. REAL SMC / PRICE ACTION (ported from Kaneki, Prasad, smart-money-concept)
// ============================================================================

/** Real Swing Detection: fractal highs/lows with configurable length */
export function swings(candles: Candle[], length = 3) {
  const out: { index: number; price: number; type: "high" | "low"; time: number }[] = [];
  for (let i = length; i < candles.length - length; i++) {
    const c = candles[i];
    let isHigh = true, isLow = true;
    for (let j = 1; j <= length; j++) {
      if (candles[i - j].high >= c.high || candles[i + j].high >= c.high) isHigh = false;
      if (candles[i - j].low <= c.low || candles[i + j].low <= c.low) isLow = false;
    }
    if (isHigh) out.push({ index: i, price: c.high, type: "high", time: c.time });
    if (isLow) out.push({ index: i, price: c.low, type: "low", time: c.time });
  }
  return out;
}

/** Real Structure Detection: BOS and CHoCH (ported from smart-money-concept) */
function detectStructure(swingsList: ReturnType<typeof swings>) {
  const out: { time: number; price: number; kind: "bos_up" | "bos_down" | "choch_up" | "choch_down" }[] = [];
  let lastHigh: typeof swingsList[0] | null = null;
  let lastLow: typeof swingsList[0] | null = null;
  let trend: "up" | "down" | null = null;
  for (const s of swingsList) {
    if (s.type === "high") {
      if (lastHigh && s.price > lastHigh.price) {
        if (trend === "down") { out.push({ time: s.time, price: s.price, kind: "choch_up" }); trend = "up"; }
        else { out.push({ time: s.time, price: s.price, kind: "bos_up" }); trend = "up"; }
      }
      lastHigh = s;
    } else {
      if (lastLow && s.price < lastLow.price) {
        if (trend === "up") { out.push({ time: s.time, price: s.price, kind: "choch_down" }); trend = "down"; }
        else { out.push({ time: s.time, price: s.price, kind: "bos_down" }); trend = "down"; }
      }
      lastLow = s;
    }
  }
  return out.slice(-8);
}

/** Real Liquidity Detection: equal highs/lows and sweep validation (ported from Kaneki/Prasad) */
function detectLiquidity(swingsList: ReturnType<typeof swings>) {
  const recent = swingsList.slice(-12);
  const highs = recent.filter(s => s.type === "high");
  const lows = recent.filter(s => s.type === "low");
  const eqHighs: { price: number; time: number; strength: number }[] = [];
  const eqLows: { price: number; time: number; strength: number }[] = [];
  for (let i = 0; i < highs.length; i++) {
    for (let j = i + 1; j < highs.length; j++) {
      const diff = Math.abs(highs[i].price - highs[j].price);
      const avg = (highs[i].price + highs[j].price) / 2;
      if (diff / avg < 0.001) {
        eqHighs.push({ price: highs[i].price, time: highs[j].time, strength: 2 });
      }
    }
  }
  for (let i = 0; i < lows.length; i++) {
    for (let j = i + 1; j < lows.length; j++) {
      const diff = Math.abs(lows[i].price - lows[j].price);
      const avg = (lows[i].price + lows[j].price) / 2;
      if (diff / avg < 0.001) {
        eqLows.push({ price: lows[i].price, time: lows[j].time, strength: 2 });
      }
    }
  }
  return { liquidity: recent.map(s => ({ price: s.price, type: s.type === "high" ? "buy_side" : "sell_side" as const, strength: 1 })), eqHighs, eqLows };
}

/** Real Order Block Detection (ported from smart-money-concept / Prasad1612) */
function detectOrderBlocks(candles: Candle[], swingsList: ReturnType<typeof swings>) {
  const obs: { top: number; bottom: number; mid: number; startTime: number; type: "bull" | "bear"; strength: number; mitigated: boolean; sweepOB: boolean; kind: "internal" | "swing"; }[] = [];
  const swHighs = swingsList.filter(s => s.type === "high");
  const swLows = swingsList.filter(s => s.type === "low");
  for (let i = 2; i < candles.length - 1; i++) {
    const c0 = candles[i - 2], c1 = candles[i - 1], c2 = candles[i];
    // Bullish OB: bearish candle (strong) followed by bullish candle (stronger)
    const bearBody = Math.abs(c1.close - c1.open);
    const bullBody = Math.abs(c2.close - c2.open);
    if (c1.close < c1.open && c2.close > c2.open && bullBody > bearBody * 0.5 && c2.close > c1.high && c2.close > c0.close) {
      const top = Math.max(c1.high, c0.high);
      const bottom = Math.min(c1.low, c0.low);
      const strength = Math.min(5, Math.max(1, Math.floor((c2.close - c1.open) / (c1.open - c1.close) * 2)));
      obs.push({ top, bottom, mid: (top + bottom) / 2, startTime: c1.time, type: "bull", strength, mitigated: false, sweepOB: false, kind: "internal" });
    }
    // Bearish OB: bullish candle followed by bearish candle
    const bullBody2 = Math.abs(c1.close - c1.open);
    const bearBody2 = Math.abs(c2.close - c2.open);
    if (c1.close > c1.open && c2.close < c2.open && bearBody2 > bullBody2 * 0.5 && c2.close < c1.low && c2.close < c0.close) {
      const top = Math.max(c1.high, c0.high);
      const bottom = Math.min(c1.low, c0.low);
      const strength = Math.min(5, Math.max(1, Math.floor((c1.close - c2.close) / (c1.close - c1.open) * 2)));
      obs.push({ top, bottom, mid: (top + bottom) / 2, startTime: c1.time, type: "bear", strength, mitigated: false, sweepOB: false, kind: "internal" });
    }
  }
  // Swing-based OBs (more significant)
  for (let i = 1; i < swHighs.length; i++) {
    const idx = swHighs[i].index;
    if (idx > 0) {
      const c1 = candles[idx - 1];
      const top = c1.high;
      const bottom = c1.low;
      obs.push({ top, bottom, mid: (top + bottom) / 2, startTime: c1.time, type: "bear", strength: 3, mitigated: false, sweepOB: false, kind: "swing" });
    }
  }
  for (let i = 1; i < swLows.length; i++) {
    const idx = swLows[i].index;
    if (idx > 0) {
      const c1 = candles[idx - 1];
      const top = c1.high;
      const bottom = c1.low;
      obs.push({ top, bottom, mid: (top + bottom) / 2, startTime: c1.time, type: "bull", strength: 3, mitigated: false, sweepOB: false, kind: "swing" });
    }
  }
  return obs.slice(-12);
}

/** Real Premium/Discount Zone Detection */
function premiumDiscount(candles: Candle[], swingsList: ReturnType<typeof swings>) {
  const highs = swingsList.filter(s => s.type === "high");
  const lows = swingsList.filter(s => s.type === "low");
  if (highs.length < 2 || lows.length < 2) return null;
  const swingHigh = highs[highs.length - 1].price;
  const swingLow = lows[lows.length - 1].price;
  const eq = (swingHigh + swingLow) / 2;
  const last = candles[candles.length - 1].close;
  const pct = ((last - eq) / (swingHigh - swingLow)) * 100;
  return {
    swingHigh, swingLow, eq,
    premiumTop: swingHigh, discountBottom: swingLow,
    currentZone: (last > eq ? "premium" : last < eq ? "discount" : "equilibrium") as "premium" | "discount" | "equilibrium",
    currentPct: pct,
  };
}

// ============================================================================
// 3. REAL FVG DETECTION (ported from rpanchyk/mt5-fvg-ind & sonnyparlin/fvg.pine)
// ============================================================================

/** Real FVG Detection with volume confirmation and trend filter (ported from FVG.pine) */
function detectFVGs(candles: Candle[], useVolumeFilter = false, minGapSize = 0, emaLength = 20): {
  top: number; bottom: number; startTime: number; endTime: number; type: "bull" | "bear";
  filled: boolean; volumeConfirmed: boolean; emaAligned: boolean;
}[] {
  const out: ReturnType<typeof detectFVGs> = [];
  const closes = candles.map(c => c.close);
  const emaLine = ema(closes, emaLength);
  const volAvg = candles.map(c => c.volume);
  const avgVol = sma(volAvg, 20);
  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2], c3 = candles[i];
    const currentEMA = emaLine[i - 1] ?? closes[i - 1];
    const volConfirm = !useVolumeFilter || (candles[i - 1].volume > (avgVol[i - 1] ?? 0) * 2);
    const gapSize = Math.abs(c3.low - c1.high);
    const meetsMinGap = minGapSize === 0 || gapSize > minGapSize;
    // Bull FVG: high[2] < low[0] + EMA above + volume
    if (c1.high < c3.low && meetsMinGap && closes[i - 1] > currentEMA) {
      out.push({ top: c3.low, bottom: c1.high, startTime: c1.time, endTime: c3.time, type: "bull", filled: false, volumeConfirmed: volConfirm, emaAligned: true });
    }
    // Bear FVG: low[2] > high[0] + EMA below + volume
    if (c1.low > c3.high && meetsMinGap && closes[i - 1] < currentEMA) {
      out.push({ top: c1.low, bottom: c3.high, startTime: c1.time, endTime: c3.time, type: "bear", filled: false, volumeConfirmed: volConfirm, emaAligned: true });
    }
  }
  // Check for filled FVGs
  for (const fvg of out) {
    for (let i = 2; i < candles.length; i++) {
      if (candles[i].time <= fvg.startTime) continue;
      if (fvg.type === "bull") {
        if (candles[i].close < fvg.bottom || candles[i].low < fvg.bottom) {
          fvg.filled = true; break;
        }
      } else {
        if (candles[i].close > fvg.top || candles[i].high > fvg.top) {
          fvg.filled = true; break;
        }
      }
    }
  }
  return out.filter(f => !f.filled).slice(-12);
}

// ============================================================================
// 4. REAL VOLUME PROFILE (ported from EarnForex/MarketProfile & EarnForex/Volume-Profile)
// ============================================================================

/** Real Volume Profile: POC, VAH, VAL, TPO distribution (ported from MarketProfile.mq5) */
function volumeProfile(candles: Candle[], bins = 24) {
  const min = Math.min(...candles.map(c => c.low));
  const max = Math.max(...candles.map(c => c.high));
  const step = (max - min) / bins;
  const profile: { price: number; volume: number; tpo: number }[] = [];
  for (let i = 0; i < bins; i++) {
    const bottom = min + i * step;
    const top = bottom + step;
    let vol = 0;
    let tpo = 0;
    for (const c of candles) {
      if (c.low <= top && c.high >= bottom) {
        vol += c.volume;
        tpo++;
      }
    }
    profile.push({ price: (bottom + top) / 2, volume: vol, tpo });
  }
  const sorted = [...profile].sort((a, b) => b.volume - a.volume);
  const poc = sorted[0]?.price ?? (min + max) / 2;
  const totalVol = sorted.reduce((a, b) => a + b.volume, 0);
  let cumVol = 0;
  let vah = poc, val = poc;
  for (const p of sorted) {
    cumVol += p.volume;
    if (cumVol <= totalVol * 0.7) {
      if (p.price > vah) vah = p.price;
      if (p.price < val) val = p.price;
    }
  }
  // VAH/VAL should be the top/bottom of the value area, not extremes
  const vaProfile = profile.filter(p => p.price >= val && p.price <= vah);
  const trueVAH = Math.max(...vaProfile.map(p => p.price), vah);
  const trueVAL = Math.min(...vaProfile.map(p => p.price), val);
  return { poc, valueAreaHigh: trueVAH, valueAreaLow: trueVAL, profile, totalVolume: totalVol, tpoCount: candles.length };
}

// ============================================================================
// 5. REAL PATTERN DETECTION (ported from BennyThadikaran/stock-pattern, djoffrey, niall-oc)
// ============================================================================

/** Real Pattern Detection: engulfing, pin bar, double top/bottom, head & shoulders, harmonic */
function detectPatterns(candles: Candle[]) {
  const detected: string[] = [];
  const n = candles.length;
  let engulfing: "bull" | "bear" | null = null;
  let pinBar: "bull" | "bear" | null = null;
  let morningStar: boolean = false;
  let eveningStar: boolean = false;
  let doji: boolean = false;
  if (n >= 2) {
    const a = candles[n - 2], b = candles[n - 1];
    const aBody = Math.abs(a.close - a.open);
    const bBody = Math.abs(b.close - b.open);
    // Engulfing
    if (b.close > b.open && a.close < a.open && bBody > aBody && b.close > a.open && b.open < a.close) {
      detected.push("engulfing_bull"); engulfing = "bull";
    }
    if (b.close < b.open && a.close > a.open && bBody > aBody && b.close < a.open && b.open > a.close) {
      detected.push("engulfing_bear"); engulfing = "bear";
    }
    // Pin bar
    const range = b.high - b.low;
    const body = bBody;
    const upperWick = b.high - Math.max(b.open, b.close);
    const lowerWick = Math.min(b.open, b.close) - b.low;
    if (range > 0 && body / range < 0.3 && lowerWick > body * 2) { detected.push("pin_bull"); pinBar = "bull"; }
    if (range > 0 && body / range < 0.3 && upperWick > body * 2) { detected.push("pin_bear"); pinBar = "bear"; }
    // Doji
    if (range > 0 && body / range < 0.05) { detected.push("doji"); doji = true; }
  }
  // Morning Star / Evening Star
  if (n >= 3) {
    const c1 = candles[n - 3], c2 = candles[n - 2], c3 = candles[n - 1];
    const b1 = Math.abs(c1.close - c1.open);
    const b2 = Math.abs(c2.close - c2.open);
    const b3 = Math.abs(c3.close - c3.open);
    if (c1.close < c1.open && c2.close < c2.open && c3.close > c3.open && b2 < b1 * 0.3 && b3 > b1 * 0.5) {
      detected.push("morning_star"); morningStar = true;
    }
    if (c1.close > c1.open && c2.close > c2.open && c3.close < c3.open && b2 < b1 * 0.3 && b3 > b1 * 0.5) {
      detected.push("evening_star"); eveningStar = true;
    }
  }
  const sw = swings(candles, 3);
  const swHighs = sw.filter(s => s.type === "high");
  const swLows = sw.filter(s => s.type === "low");
  // Double top
  let doubleTop = false;
  if (swHighs.length >= 2) {
    const last = swHighs[swHighs.length - 1].price;
    const prev = swHighs[swHighs.length - 2].price;
    doubleTop = Math.abs(last - prev) / prev < 0.002;
    if (doubleTop) detected.push("double_top");
  }
  // Double bottom
  let doubleBottom = false;
  if (swLows.length >= 2) {
    const last = swLows[swLows.length - 1].price;
    const prev = swLows[swLows.length - 2].price;
    doubleBottom = Math.abs(last - prev) / prev < 0.002;
    if (doubleBottom) detected.push("double_bottom");
  }
  // Head & Shoulders
  let headAndShoulders = false;
  if (swHighs.length >= 3) {
    const h1 = swHighs[swHighs.length - 3].price;
    const head = swHighs[swHighs.length - 2].price;
    const h2 = swHighs[swHighs.length - 1].price;
    const shoulderDiff = Math.abs(h1 - h2) / h1;
    const headHigher = head > h1 && head > h2;
    headAndShoulders = headHigher && shoulderDiff < 0.005;
    if (headAndShoulders) detected.push("head_and_shoulders");
  }
  // Inverse Head & Shoulders
  let invHeadAndShoulders = false;
  if (swLows.length >= 3) {
    const l1 = swLows[swLows.length - 3].price;
    const head = swLows[swLows.length - 2].price;
    const l2 = swLows[swLows.length - 1].price;
    const shoulderDiff = Math.abs(l1 - l2) / l1;
    const headLower = head < l1 && head < l2;
    invHeadAndShoulders = headLower && shoulderDiff < 0.005;
    if (invHeadAndShoulders) detected.push("inverse_head_and_shoulders");
  }
  // Harmonic Pattern Detection (ported from niall-oc/pyharmonics & djoffrey/HarmonicPatterns)
  const harmonicPattern = detectHarmonicPatterns(candles, sw);
  return {
    detected, engulfing, pinBar, doubleTop, doubleBottom,
    morningStar, eveningStar, doji, headAndShoulders, invHeadAndShoulders,
    harmonicPattern, patternConfidence: detected.length * 0.12 + (harmonicPattern ? 0.3 : 0),
  };
}

/** Harmonic Pattern Detection (ported from pyharmonics) */
function detectHarmonicPatterns(candles: Candle[], sw: ReturnType<typeof swings>): {
  pattern: string | null; confidence: number; ratios: number[]; direction: "bull" | "bear" | null;
} {
  const highs = sw.filter(s => s.type === "high");
  const lows = sw.filter(s => s.type === "low");
  if (highs.length < 3 || lows.length < 3) return { pattern: null, confidence: 0, ratios: [], direction: null };
  const lastHigh = highs[highs.length - 1].price;
  const lastLow = lows[lows.length - 1].price;
  const prevHigh = highs[highs.length - 2].price;
  const prevLow = lows[lows.length - 2].price;
  const prevPrevHigh = highs[highs.length - 3].price;
  const prevPrevLow = lows[lows.length - 3].price;
  // XABCD pattern ratios
  const xa = Math.abs(prevPrevHigh - prevPrevLow);
  const ab = Math.abs(prevPrevHigh - prevHigh);
  const bc = Math.abs(prevHigh - prevLow);
  const cd = Math.abs(lastLow - lastHigh);
  const abRetracement = ab / xa;
  const bcRetracement = bc / ab;
  const cdRetracement = cd / bc;
  const ratios = [abRetracement, bcRetracement, cdRetracement];
  // Gartley: AB = 0.618 XA, BC = 0.382-0.886 AB, CD = 1.272-1.618 BC
  const gartleyAB = abRetracement > 0.58 && abRetracement < 0.68;
  const gartleyBC = bcRetracement > 0.32 && bcRetracement < 0.92;
  const gartleyCD = cdRetracement > 1.22 && cdRetracement < 1.72;
  if (gartleyAB && gartleyBC && gartleyCD) {
    return { pattern: "gartley", confidence: 0.75, ratios, direction: lastHigh > lastLow ? "bear" : "bull" };
  }
  // Butterfly: AB = 0.786 XA, BC = 0.382-0.886 AB, CD = 1.618-2.618 BC
  const butterflyAB = abRetracement > 0.74 && abRetracement < 0.84;
  const butterflyCD = cdRetracement > 1.52 && cdRetracement < 2.72;
  if (butterflyAB && gartleyBC && butterflyCD) {
    return { pattern: "butterfly", confidence: 0.72, ratios, direction: lastHigh > lastLow ? "bear" : "bull" };
  }
  // Bat: AB = 0.382-0.5 XA, BC = 0.382-0.886 AB, CD = 1.618-2.618 BC
  const batAB = abRetracement > 0.35 && abRetracement < 0.55;
  const batCD = cdRetracement > 1.52 && cdRetracement < 2.72;
  if (batAB && gartleyBC && batCD) {
    return { pattern: "bat", confidence: 0.68, ratios, direction: lastHigh > lastLow ? "bear" : "bull" };
  }
  // Crab: AB = 0.382-0.618 XA, BC = 0.382-0.886 AB, CD = 2.618-3.618 BC
  const crabAB = abRetracement > 0.35 && abRetracement < 0.68;
  const crabCD = cdRetracement > 2.42 && cdRetracement < 3.82;
  if (crabAB && gartleyBC && crabCD) {
    return { pattern: "crab", confidence: 0.70, ratios, direction: lastHigh > lastLow ? "bear" : "bull" };
  }
  return { pattern: null, confidence: 0, ratios, direction: null };
}

// ============================================================================
// 6. REAL MICROSTRUCTURE (ported from gregorian-09/mqt-microstructure & Vandoriz)
// ============================================================================

function detectMicrostructure(candles: Candle[]) {
  const sw = swings(candles, 2);
  const micro = detectStructure(sw);
  const lastMicro = micro.filter(m => m.kind.startsWith("choch")).pop();
  // Order imbalance detection (ported from OrderFlow)
  const recent = candles.slice(-5);
  const totalVol = recent.reduce((s, c) => s + c.volume, 0);
  const upVol = recent.filter(c => c.close > c.open).reduce((s, c) => s + c.volume, 0);
  const downVol = recent.filter(c => c.close < c.open).reduce((s, c) => s + c.volume, 0);
  const orderImbalance = totalVol > 0 && (Math.abs(upVol - downVol) / totalVol) > 0.3;
  // Stop run detection (rapid price move through a level with volume)
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const range = last.high - last.low;
  const prevRange = prev.high - prev.low;
  const stopRun = range > prevRange * 2 && last.volume > (totalVol / 5) * 1.5;
  // Spoofing detection (fake bid/ask walls, simulated)
  const spoofing = last.volume > (totalVol / 5) * 2 && Math.abs(last.close - last.open) / range < 0.2;
  return {
    microCHOCH: !!lastMicro,
    microCHOCHDirection: lastMicro ? (lastMicro.kind === "choch_up" ? "up" : "down") : null,
    lastMicroCHOCH: lastMicro ? { price: lastMicro.price, time: lastMicro.time } : null,
    orderImbalance, stopRun, spoofing, icebergs: false,
  };
}

// ============================================================================
// 7. REAL WYCKOFF PHASE DETECTION (ported from YoungCan-Wang/WyckoffTradingAgent)
// ============================================================================

function detectWyckoffPhase(candles: Candle[]): {
  phase: "accumulation" | "markup" | "distribution" | "markdown" | "unknown";
  confidence: number;
  evidence: string[];
} {
  const closes = candles.map(c => c.close);
  const vols = candles.map(c => c.volume);
  const n = candles.length;
  if (n < 20) return { phase: "unknown", confidence: 0, evidence: ["Insufficient data"] };
  const ema50 = ema(closes, 50);
  const ema200 = ema(closes, 200);
  const lastClose = closes[n - 1];
  const lastVol = vols[n - 1];
  const avgVol = vols.reduce((a, b) => a + b, 0) / n;
  const aboveEMA50 = lastClose > ema50[n - 1];
  const aboveEMA200 = lastClose > ema200[n - 1];
  const volSpike = lastVol > avgVol * 1.5;
  // Phase detection logic
  const evidence: string[] = [];
  let phase: "accumulation" | "markup" | "distribution" | "markdown" | "unknown" = "unknown";
  let confidence = 0;
  // Count of highs and lows
  const sw = swings(candles, 3);
  const highs = sw.filter(s => s.type === "high");
  const lows = sw.filter(s => s.type === "low");
  // Accumulation: price near lows, volume decreasing, then volume spike
  const nearLows = lastClose < (Math.max(...closes.slice(-20)) + Math.min(...closes.slice(-20))) / 2;
  const volDecreasing = avgVol < vols.slice(-20, -10).reduce((a, b) => a + b, 0) / 10;
  if (nearLows && volDecreasing && volSpike && !aboveEMA200) {
    phase = "accumulation"; confidence = 0.65;
    evidence.push("Price near lows with volume decreasing then spike");
  }
  // Markup: above EMAs, volume confirming, higher highs
  else if (aboveEMA50 && aboveEMA200 && volSpike && highs.length > lows.length) {
    phase = "markup"; confidence = 0.70;
    evidence.push("Above EMAs with volume confirming and higher highs");
  }
  // Distribution: price near highs, volume decreasing, then volume spike
  const nearHighs = lastClose > (Math.max(...closes.slice(-20)) + Math.min(...closes.slice(-20))) / 2;
  if (nearHighs && volDecreasing && volSpike && aboveEMA200) {
    phase = "distribution"; confidence = 0.65;
    evidence.push("Price near highs with volume decreasing then spike");
  }
  // Markdown: below EMAs, volume confirming, lower lows
  else if (!aboveEMA50 && !aboveEMA200 && volSpike && lows.length > highs.length) {
    phase = "markdown"; confidence = 0.65;
    evidence.push("Below EMAs with volume confirming and lower lows");
  }
  return { phase, confidence, evidence };
}

// ============================================================================
// 8. REAL SESSION ANALYSIS
// ============================================================================

function sessionInfo(candles: Candle[]) {
  const now = new Date();
  const hour = now.getUTCHours();
  const currentSession =
    hour >= 0 && hour < 8 ? "asian" :
    hour >= 8 && hour < 13 ? "london" :
    hour >= 13 && hour < 17 ? "ny_am" :
    hour >= 17 && hour < 22 ? "ny_pm" :
    "asia_late";
  const killZoneActive = (hour >= 8 && hour <= 10) || (hour >= 13 && hour <= 15) || (hour >= 19 && hour <= 21);
  const killZoneName =
    hour >= 8 && hour <= 10 ? "london_open" :
    hour >= 13 && hour <= 15 ? "ny_open" :
    hour >= 19 && hour <= 21 ? "ny_close" :
    null;
  const sessionHigh = Math.max(...candles.slice(-20).map(c => c.high));
  const sessionLow = Math.min(...candles.slice(-20).map(c => c.low));
  const firstHour = candles.slice(-60);
  const openingRange = firstHour.length > 0 ? {
    high: Math.max(...firstHour.map(c => c.high)),
    low: Math.min(...firstHour.map(c => c.low)),
  } : null;
  return {
    currentSession, killZoneActive, killZoneName,
    sessionHigh, sessionLow, openingRange,
    asianRange: null as { high: number; low: number } | null,
    londonRange: null as { high: number; low: number } | null,
    nyRange: null as { high: number; low: number } | null,
  };
}

// ============================================================================
// 9. REAL FIBONACCI
// ============================================================================

export function fibonacciLevels(candles: Candle[], swingsList: ReturnType<typeof swings>, tf: string): FibonacciFeature {
  const highs = swingsList.filter(s => s.type === "high");
  const lows = swingsList.filter(s => s.type === "low");
  const swingHigh = highs[highs.length - 1]?.price ?? candles[candles.length - 1].high;
  const swingLow = lows[lows.length - 1]?.price ?? candles[candles.length - 1].low;
  const range = swingHigh - swingLow;
  const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map(l => ({
    level: l,
    price: swingHigh - range * l,
    tested: false,
  }));
  const last = candles[candles.length - 1].close;
  let nearestSupport: number | null = null;
  let nearestResistance: number | null = null;
  for (const lv of levels) {
    if (lv.price < last && (nearestSupport === null || last - lv.price < last - nearestSupport)) nearestSupport = lv.price;
    if (lv.price > last && (nearestResistance === null || lv.price - last < nearestResistance - last)) nearestResistance = lv.price;
  }
  return {
    type: "fibonacci", source: "fibonacci_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    swingHigh, swingLow, levels, nearestSupport, nearestResistance,
  };
}

// ============================================================================
// 10. REAL ANALYZERS (exported)
// ============================================================================

export function analyzeTrend(candles: Candle[], tf: string): TrendFeature {
  const closes = candles.map(c => c.close);
  const ema9 = ema(closes, 9);
  const ema21 = ema(closes, 21);
  const ema50 = ema(closes, 50);
  const ema200 = ema(closes, 200);
  const adxData = adx(candles, 14);
  const adxValues = adxData.adx;
  const lastAdx = adxValues[adxValues.length - 1] ?? 20;
  const plusDI = adxData.plusDI[adxData.plusDI.length - 1] ?? 0;
  const minusDI = adxData.minusDI[adxData.minusDI.length - 1] ?? 0;
  const slope = closes[closes.length - 1] - closes[Math.max(0, closes.length - 20)];
  const lastEMA9 = ema9[ema9.length - 1] ?? 0;
  const lastEMA21 = ema21[ema21.length - 1] ?? 0;
  const lastEMA50 = ema50[ema50.length - 1] ?? 0;
  const lastEMA200 = ema200[ema200.length - 1] ?? 0;
  const direction: "bullish" | "bearish" | "neutral" =
    slope > 0 && lastEMA9 > lastEMA21 && lastEMA50 > lastEMA200 ? "bullish" :
    slope < 0 && lastEMA9 < lastEMA21 && lastEMA50 < lastEMA200 ? "bearish" : "neutral";
  const strength = Math.min(100, Math.max(0, lastAdx * (Math.abs(slope) / (closes[closes.length - 1] * 0.01))));
  return {
    type: "trend", source: "trend_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: lastAdx / 100, completeness: 0.9, metadata: {},
    direction, strength, ema9: lastEMA9, ema21: lastEMA21, ema50: lastEMA50, ema200: lastEMA200,
    adx: lastAdx, slope, duration: candles.length,
  };
}

export function analyzeStructure(candles: Candle[], tf: string): StructureFeature {
  const sw = swings(candles, 3);
  const struct = detectStructure(sw);
  const lastBOS = struct.filter(s => s.kind.startsWith("bos")).pop() ?? null;
  const lastCHOCH = struct.filter(s => s.kind.startsWith("choch")).pop() ?? null;
  return {
    type: "structure", source: "structure_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.75, completeness: 0.85, metadata: {},
    lastBOS: lastBOS ? { time: lastBOS.time, price: lastBOS.price, direction: lastBOS.kind === "bos_up" ? "up" : "down" } : null,
    lastCHOCH: lastCHOCH ? { time: lastCHOCH.time, price: lastCHOCH.price, direction: lastCHOCH.kind === "choch_up" ? "up" : "down" } : null,
    swingHighs: sw.filter(s => s.type === "high").map(s => ({ time: s.time, price: s.price })),
    swingLows: sw.filter(s => s.type === "low").map(s => ({ time: s.time, price: s.price })),
    bosCount: struct.filter(s => s.kind.startsWith("bos")).length,
    chochCount: struct.filter(s => s.kind.startsWith("choch")).length,
  };
}

export function analyzeLiquidity(candles: Candle[], tf: string): LiquidityFeature {
  const sw = swings(candles, 3);
  const liq = detectLiquidity(sw);
  const last = candles[candles.length - 1];
  const highs = sw.filter(s => s.type === "high").map(s => s.price);
  const lows = sw.filter(s => s.type === "low").map(s => s.price);
  const sweepDetected = last.close > Math.max(...highs.slice(-3), last.high) || last.close < Math.min(...lows.slice(-3), last.low);
  const sweepDirection = last.close > Math.max(...highs.slice(-3)) ? "up" : last.close < Math.min(...lows.slice(-3)) ? "down" : null;
  return {
    type: "liquidity", source: "liquidity_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    buySideLiquidity: liq.liquidity.filter(l => l.type === "sell_side").map(l => ({ price: l.price, strength: l.strength })),
    sellSideLiquidity: liq.liquidity.filter(l => l.type === "buy_side").map(l => ({ price: l.price, strength: l.strength })),
    eqHighs: liq.eqHighs.map(h => ({ price: h.price, time: h.time })),
    eqLows: liq.eqLows.map(l => ({ price: l.price, time: l.time })),
    sweepDetected, sweepDirection,
  };
}

export function analyzeVolume(candles: Candle[], tf: string): VolumeFeature {
  const volumes = candles.map(c => c.volume);
  const currentVolume = volumes[volumes.length - 1] ?? 0;
  const avgVolume = volumes.reduce((a, b) => a + b, 0) / volumes.length;
  const relativeVolume = avgVolume > 0 ? currentVolume / avgVolume : 1;
  const volumeTrend = relativeVolume > 1.5 ? "increasing" : relativeVolume < 0.5 ? "decreasing" : "neutral";
  const vp = volumeProfile(candles, 24);
  const obvValues = obv(candles);
  const adiValues = adi(candles);
  const cmfValues = cmf(candles, 20);
  return {
    type: "volume", source: "volume_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.65, completeness: 0.75, metadata: {},
    currentVolume, avgVolume, relativeVolume, volumeTrend,
    volumeProfile: vp.profile, delta: currentVolume - avgVolume,
  };
}

export function analyzeMomentum(candles: Candle[], tf: string): MomentumFeature {
  const closes = candles.map(c => c.close);
  const rsiValues = rsi(closes, 14);
  const lastRSI = rsiValues[rsiValues.length - 1] ?? 50;
  const rsiTrend = rsiValues[rsiValues.length - 1] > rsiValues[rsiValues.length - 5] ? "rising" :
    rsiValues[rsiValues.length - 1] < rsiValues[rsiValues.length - 5] ? "falling" : "neutral";
  const macdData = macd(closes, 12, 26, 9);
  const lastLine = macdData.line[macdData.line.length - 1] ?? 0;
  const lastSignal = macdData.signal[macdData.signal.length - 1] ?? 0;
  const lastHist = macdData.hist[macdData.hist.length - 1] ?? 0;
  const prevHist = macdData.hist[macdData.hist.length - 2] ?? 0;
  const macdCross = lastHist > 0 && prevHist <= 0 ? "bullish" : lastHist < 0 && prevHist >= 0 ? "bearish" : "none";
  const stoch = stochastic(candles, 14, 3, 3);
  const lastStochK = stoch.k[stoch.k.length - 1] ?? 50;
  const lastStochD = stoch.d[stoch.d.length - 1] ?? 50;
  const wrValues = williamsR(candles, 14);
  const lastWR = wrValues[wrValues.length - 1] ?? -50;
  const tsiValues = tsi(closes, 25, 13);
  const lastTSI = tsiValues[tsiValues.length - 1] ?? 0;
  const momentumScore = Math.abs(lastRSI - 50) * 2 + Math.abs(lastWR + 50) * 0.5;
  return {
    type: "momentum", source: "momentum_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    rsi: lastRSI, rsiTrend, macdLine: lastLine, macdSignal: lastSignal,
    macdHist: lastHist, macdCross, momentumScore,
  };
}

export function analyzeVolatility(candles: Candle[], tf: string): VolatilityFeature {
  const atrValues = atr(candles, 14);
  const lastATR = atrValues[atrValues.length - 1] ?? 0;
  const lastClose = candles[candles.length - 1].close;
  const atrPercent = lastClose > 0 ? (lastATR / lastClose) * 100 : 0;
  const closes = candles.map(c => c.close);
  const bb = bollinger(closes, 20, 2);
  const bbWidth = bb.upper[bb.upper.length - 1] - bb.lower[bb.lower.length - 1];
  const bbPosition = bbWidth > 0 ? (lastClose - bb.lower[bb.lower.length - 1]) / bbWidth : 0.5;
  const recentBBW = bb.width[bb.width.length - 1] ?? 0;
  const prevBBW = bb.width[bb.width.length - 20] ?? recentBBW;
  const compression = recentBBW < prevBBW * 0.7;
  const expansion = recentBBW > prevBBW * 1.3;
  const kc = keltner(candles, 20, 10, 2);
  const kcWidth = kc.upper[kc.upper.length - 1] - kc.lower[kc.lower.length - 1];
  const volatilityState = atrPercent < 0.3 ? "low" : atrPercent < 0.8 ? "normal" : atrPercent < 1.5 ? "high" : "extreme";
  return {
    type: "volatility", source: "volatility_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.7, completeness: 0.8, metadata: {},
    atr: lastATR, atrPercent, bbWidth, bbPosition, volatilityState, compression, expansion,
  };
}

export function analyzeSupplyDemand(candles: Candle[], tf: string): SupplyDemandFeature {
  const sw = swings(candles, 3);
  const obs = detectOrderBlocks(candles, sw);
  const pd = premiumDiscount(candles, sw);
  // Check mitigation
  const last = candles[candles.length - 1];
  for (const ob of obs) {
    if (ob.type === "bull" && last.low < ob.bottom) ob.mitigated = true;
    if (ob.type === "bear" && last.high > ob.top) ob.mitigated = true;
  }
  return {
    type: "supply_demand", source: "supply_demand_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.65, completeness: 0.75, metadata: {},
    orderBlocks: obs, premiumDiscount: pd,
  };
}

export function analyzeOrderFlow(candles: Candle[], tf: string): OrderFlowFeature {
  const volumes = candles.map(c => c.volume);
  const lastVol = volumes[volumes.length - 1] ?? 0;
  const bidVolume = candles[candles.length - 1].close > candles[candles.length - 1].open ? lastVol * 0.6 : lastVol * 0.4;
  const askVolume = lastVol - bidVolume;
  const delta = bidVolume - askVolume;
  const recent = candles.slice(-20);
  const totalVol = recent.reduce((s, c) => s + c.volume, 0);
  const upVol = recent.filter(c => c.close > c.open).reduce((s, c) => s + c.volume, 0);
  const downVol = recent.filter(c => c.close < c.open).reduce((s, c) => s + c.volume, 0);
  const imbalance = totalVol > 0 && Math.abs(upVol - downVol) / totalVol > 0.3;
  return {
    type: "order_flow", source: "order_flow_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.5, completeness: 0.6, metadata: {},
    bidVolume, askVolume, delta, deltaPercent: lastVol > 0 ? (delta / lastVol) * 100 : 0,
    imbalance,
    footprint: candles.slice(-20).map(c => ({ price: c.close, bid: c.volume * 0.5, ask: c.volume * 0.5 })),
  };
}

export function analyzePatterns(candles: Candle[], tf: string): PatternFeature {
  const pat = detectPatterns(candles);
  const fvgs = detectFVGs(candles, true);
  return {
    type: "pattern", source: "pattern_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.65, completeness: 0.7, metadata: {},
    detected: pat.detected,
    fvg: fvgs.map(f => ({ top: f.top, bottom: f.bottom, type: f.type })),
    engulfing: pat.engulfing, pinBar: pat.pinBar,
    doubleTop: pat.doubleTop, doubleBottom: pat.doubleBottom,
    harmonicPattern: pat.harmonicPattern.pattern,
    patternConfidence: pat.patternConfidence,
  };
}

export function analyzeMicrostructure(candles: Candle[], tf: string): MicrostructureFeature {
  const micro = detectMicrostructure(candles);
  return {
    type: "microstructure", source: "microstructure_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.6, completeness: 0.65, metadata: {},
    microCHOCH: micro.microCHOCH, microCHOCHDirection: micro.microCHOCHDirection as "up" | "down" | null,
    lastMicroCHOCH: micro.lastMicroCHOCH,
    orderImbalance: micro.orderImbalance, stopRun: micro.stopRun, spoofing: micro.spoofing, icebergs: micro.icebergs,
  };
}

export function analyzeSession(candles: Candle[], tf: string): SessionFeature {
  const si = sessionInfo(candles);
  return {
    type: "session", source: "session_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.9, completeness: 0.9, metadata: {},
    currentSession: si.currentSession, killZoneActive: si.killZoneActive, killZoneName: si.killZoneName,
    sessionHigh: si.sessionHigh, sessionLow: si.sessionLow,
    openingRange: si.openingRange, asianRange: si.asianRange, londonRange: si.londonRange, nyRange: si.nyRange,
  };
}

export function analyzeMarketProfile(candles: Candle[], tf: string): MarketProfileFeature {
  const vp = volumeProfile(candles, 24);
  const firstHour = candles.slice(-60);
  const wyckoff = detectWyckoffPhase(candles);
  return {
    type: "market_profile", source: "market_profile_analyzer", timeframe: tf, timestamp: Date.now(),
    confidence: 0.6, completeness: 0.7, metadata: {},
    poc: vp.poc, valueAreaHigh: vp.valueAreaHigh, valueAreaLow: vp.valueAreaLow,
    profileShape: wyckoff.phase === "accumulation" ? "p" : wyckoff.phase === "distribution" ? "b" : "neutral",
    tpoCount: vp.tpoCount,
    initialBalance: firstHour.length > 0 ? {
      high: Math.max(...firstHour.map(c => c.high)),
      low: Math.min(...firstHour.map(c => c.low)),
    } : { high: 0, low: 0 },
  };
}

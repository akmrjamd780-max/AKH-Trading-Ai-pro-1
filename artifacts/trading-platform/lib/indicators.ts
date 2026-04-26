import {
  Candle,
  FVGZone,
  IndicatorValues,
  LiquidityLevel,
  StructurePoint,
  SupportResistance,
} from "./types";

export function ema(values: number[], period: number): number[] {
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

export function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : values[i]);
  }
  return out;
}

export function rsi(values: number[], period: number = 14): number[] {
  const out: number[] = [];
  let gain = 0;
  let loss = 0;
  for (let i = 0; i < values.length; i++) {
    if (i === 0) {
      out.push(50);
      continue;
    }
    const diff = values[i] - values[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    if (i <= period) {
      gain += g;
      loss += l;
      if (i === period) {
        gain /= period;
        loss /= period;
      }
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

export function atr(candles: Candle[], period: number = 14): number[] {
  const trs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      trs.push(c.high - c.low);
      continue;
    }
    const pc = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc)));
  }
  return ema(trs, period);
}

export function adx(candles: Candle[], period: number = 14): number[] {
  const out: number[] = [];
  let plusDM = 0;
  let minusDM = 0;
  let trSum = 0;
  let plusDI = 0;
  let minusDI = 0;
  let adxVal = 20;
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      out.push(20);
      continue;
    }
    const c = candles[i];
    const p = candles[i - 1];
    const upMove = c.high - p.high;
    const downMove = p.low - c.low;
    const pdm = upMove > downMove && upMove > 0 ? upMove : 0;
    const mdm = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    if (i <= period) {
      plusDM += pdm;
      minusDM += mdm;
      trSum += tr;
      out.push(20);
    } else {
      plusDM = plusDM - plusDM / period + pdm;
      minusDM = minusDM - minusDM / period + mdm;
      trSum = trSum - trSum / period + tr;
      plusDI = (plusDM / Math.max(trSum, 1e-9)) * 100;
      minusDI = (minusDM / Math.max(trSum, 1e-9)) * 100;
      const dx =
        (Math.abs(plusDI - minusDI) / Math.max(plusDI + minusDI, 1e-9)) * 100;
      adxVal = (adxVal * (period - 1) + dx) / period;
      out.push(adxVal);
    }
  }
  return out;
}

export function macd(
  values: number[],
  fast: number = 12,
  slow: number = 26,
  signal: number = 9,
): { line: number[]; signal: number[]; hist: number[] } {
  const eFast = ema(values, fast);
  const eSlow = ema(values, slow);
  const line = eFast.map((v, i) => v - eSlow[i]);
  const sig = ema(line, signal);
  const hist = line.map((v, i) => v - sig[i]);
  return { line, signal: sig, hist };
}

export function bollinger(
  values: number[],
  period: number = 20,
  stdMul: number = 2,
): { upper: number[]; middle: number[]; lower: number[] } {
  const middle = sma(values, period);
  const upper: number[] = [];
  const lower: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = values.slice(start, i + 1);
    const mean = middle[i];
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
    const sd = Math.sqrt(variance);
    upper.push(mean + sd * stdMul);
    lower.push(mean - sd * stdMul);
  }
  return { upper, middle, lower };
}

export function vwap(candles: Candle[]): number[] {
  const out: number[] = [];
  let pv = 0;
  let vv = 0;
  let lastDay = -1;
  for (const c of candles) {
    const day = Math.floor(c.time / 86_400_000);
    if (day !== lastDay) {
      pv = 0;
      vv = 0;
      lastDay = day;
    }
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * c.volume;
    vv += c.volume;
    out.push(vv === 0 ? tp : pv / vv);
  }
  return out;
}

export interface SwingPoint {
  index: number;
  price: number;
  type: "high" | "low";
  time: number;
}

export function swings(candles: Candle[], length: number = 3): SwingPoint[] {
  const out: SwingPoint[] = [];
  for (let i = length; i < candles.length - length; i++) {
    const c = candles[i];
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= length; j++) {
      if (candles[i - j].high >= c.high || candles[i + j].high >= c.high) isHigh = false;
      if (candles[i - j].low <= c.low || candles[i + j].low <= c.low) isLow = false;
    }
    if (isHigh) out.push({ index: i, price: c.high, type: "high", time: c.time });
    if (isLow) out.push({ index: i, price: c.low, type: "low", time: c.time });
  }
  return out;
}

export function detectFVGs(candles: Candle[]): FVGZone[] {
  const out: FVGZone[] = [];
  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2];
    const c3 = candles[i];
    if (c1.high < c3.low) {
      out.push({ top: c3.low, bottom: c1.high, startTime: c1.time, endTime: c3.time, type: "bull" });
    }
    if (c1.low > c3.high) {
      out.push({ top: c1.low, bottom: c3.high, startTime: c1.time, endTime: c3.time, type: "bear" });
    }
  }
  // Keep most recent ones
  return out.slice(-12);
}

export function detectStructure(swingsList: SwingPoint[]): StructurePoint[] {
  const out: StructurePoint[] = [];
  let lastHigh: SwingPoint | null = null;
  let lastLow: SwingPoint | null = null;
  let trend: "up" | "down" | null = null;
  for (const s of swingsList) {
    if (s.type === "high") {
      if (lastHigh && s.price > lastHigh.price) {
        if (trend === "down") {
          out.push({ time: s.time, price: s.price, kind: "choch_up" });
          trend = "up";
        } else {
          out.push({ time: s.time, price: s.price, kind: "bos_up" });
          trend = "up";
        }
      }
      lastHigh = s;
    } else {
      if (lastLow && s.price < lastLow.price) {
        if (trend === "up") {
          out.push({ time: s.time, price: s.price, kind: "choch_down" });
          trend = "down";
        } else {
          out.push({ time: s.time, price: s.price, kind: "bos_down" });
          trend = "down";
        }
      }
      lastLow = s;
    }
  }
  return out.slice(-8);
}

export function detectSR(candles: Candle[], swingsList: SwingPoint[]): {
  support: SupportResistance[];
  resistance: SupportResistance[];
} {
  const last = candles[candles.length - 1].close;
  const tolerance = (candles[candles.length - 1].high - candles[candles.length - 1].low) * 6;

  const buckets: { price: number; type: "support" | "resistance"; touches: number }[] = [];
  for (const s of swingsList) {
    const type = s.type === "high" ? "resistance" : "support";
    let added = false;
    for (const b of buckets) {
      if (b.type === type && Math.abs(b.price - s.price) < tolerance) {
        b.price = (b.price * b.touches + s.price) / (b.touches + 1);
        b.touches++;
        added = true;
        break;
      }
    }
    if (!added) buckets.push({ price: s.price, type, touches: 1 });
  }

  const support = buckets
    .filter((b) => b.type === "support" && b.price <= last)
    .map((b) => ({ price: b.price, strength: Math.min(3, b.touches), touches: b.touches, type: "support" as const }))
    .sort((a, b) => b.price - a.price)
    .slice(0, 3);
  const resistance = buckets
    .filter((b) => b.type === "resistance" && b.price >= last)
    .map((b) => ({ price: b.price, strength: Math.min(3, b.touches), touches: b.touches, type: "resistance" as const }))
    .sort((a, b) => a.price - b.price)
    .slice(0, 3);
  return { support, resistance };
}

export function detectLiquidity(swingsList: SwingPoint[]): LiquidityLevel[] {
  const recent = swingsList.slice(-12);
  return recent.map((s) => ({
    price: s.price,
    type: s.type === "high" ? "buy_side" : "sell_side",
    strength: 1,
  }));
}

export function buildIndicators(candles: Candle[], rsiPeriod: number = 14, emaRsiPeriod: number = 9): IndicatorValues {
  const closes = candles.map((c) => c.close);
  return {
    ema: [
      { period: 9, values: ema(closes, 9) },
      { period: 21, values: ema(closes, 21) },
      { period: 50, values: ema(closes, 50) },
      { period: 200, values: ema(closes, 200) },
    ],
    rsi: rsi(closes, rsiPeriod),
    rsiPeriod,
    emaRsi: ema(rsi(closes, rsiPeriod), emaRsiPeriod),
    atr: atr(candles, 14),
    adx: adx(candles, 14),
    macd: macd(closes),
    bb: bollinger(closes),
    vwap: vwap(candles),
  };
}

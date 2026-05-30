import { generateCandles } from "./mockData";
import { generateSignal } from "./strategy";
import { BacktestResult, MarketSymbol, Timeframe, Trade, TradingMode } from "./types";

export function runBacktest(
  symbol: MarketSymbol,
  tf: Timeframe,
  mode: TradingMode,
  bars: number = 500,
): BacktestResult {
  const candles = generateCandles(symbol, tf, bars);
  const trades: Trade[] = [];
  const startEquity = 10000;
  let equity = startEquity;
  const equityCurve: { time: number; equity: number }[] = [{ time: candles[0].time, equity }];
  let i = 60;
  let lastTradeIdx = 0;

  while (i < candles.length - 20) {
    if (i - lastTradeIdx < 8) {
      i++;
      continue;
    }
    // Build a sliced analysis at point i
    const window = candles.slice(0, i + 1);
    const fakeSig = signalAtIndex(symbol, tf, mode, window);
    if (fakeSig.state === "BUY" || fakeSig.state === "SELL") {
      const dir = fakeSig.state;
      const entry = candles[i].close;
      const sl = fakeSig.sl;
      const tp = fakeSig.tp1;
      const r = Math.abs(entry - sl);
      let exitIdx = i + 1;
      let exitPrice = entry;
      let reason: Trade["reason"] = "timeout";
      for (let k = i + 1; k < Math.min(i + 60, candles.length); k++) {
        const c = candles[k];
        if (dir === "BUY") {
          if (c.low <= sl) {
            exitIdx = k;
            exitPrice = sl;
            reason = "sl";
            break;
          }
          if (c.high >= tp) {
            exitIdx = k;
            exitPrice = tp;
            reason = "tp";
            break;
          }
        } else {
          if (c.high >= sl) {
            exitIdx = k;
            exitPrice = sl;
            reason = "sl";
            break;
          }
          if (c.low <= tp) {
            exitIdx = k;
            exitPrice = tp;
            reason = "tp";
            break;
          }
        }
      }
      const pnlPrice = dir === "BUY" ? exitPrice - entry : entry - exitPrice;
      const pnlR = pnlPrice / Math.max(r, 1e-9);
      const riskAmount = equity * 0.01;
      const pnlMoney = riskAmount * pnlR;
      equity += pnlMoney;
      trades.push({
        id: `t-${i}`,
        entryTime: candles[i].time,
        exitTime: candles[exitIdx].time,
        direction: dir,
        entry,
        exit: exitPrice,
        pnl: pnlMoney,
        pnlR,
        reason,
      });
      equityCurve.push({ time: candles[exitIdx].time, equity });
      i = exitIdx + 1;
      lastTradeIdx = exitIdx;
    } else {
      i++;
    }
  }

  // Metrics
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const profitFactor = grossLoss === 0 ? wins.length : grossWin / Math.max(grossLoss, 1e-9);
  const expectancy = trades.length ? trades.reduce((s, t) => s + t.pnl, 0) / trades.length : 0;
  const avgR = trades.length ? trades.reduce((s, t) => s + t.pnlR, 0) / trades.length : 0;
  const avgHoldBars = trades.length
    ? trades.reduce((s, t) => s + (t.exitTime - t.entryTime), 0) /
      trades.length /
      Math.max(candles[1].time - candles[0].time, 1)
    : 0;

  // Drawdown
  let peak = startEquity;
  let maxDd = 0;
  for (const p of equityCurve) {
    if (p.equity > peak) peak = p.equity;
    const dd = ((peak - p.equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }

  // Sharpe
  const returns: number[] = [];
  for (let k = 1; k < equityCurve.length; k++) {
    returns.push((equityCurve[k].equity - equityCurve[k - 1].equity) / equityCurve[k - 1].equity);
  }
  const meanR = returns.reduce((a, b) => a + b, 0) / Math.max(returns.length, 1);
  const variance = returns.reduce((a, b) => a + (b - meanR) ** 2, 0) / Math.max(returns.length, 1);
  const sharpe = variance > 0 ? (meanR / Math.sqrt(variance)) * Math.sqrt(252) : 0;

  return {
    trades,
    equityCurve,
    metrics: {
      totalTrades: trades.length,
      wins: wins.length,
      losses: losses.length,
      winRate,
      profitFactor: Number.isFinite(profitFactor) ? profitFactor : 0,
      expectancy,
      avgR,
      sharpe,
      maxDrawdown: maxDd,
      totalPnL: equity - startEquity,
      avgHoldBars,
    },
  };
}

function signalAtIndex(
  symbol: MarketSymbol,
  tf: Timeframe,
  mode: TradingMode,
  _candles: ReturnType<typeof generateCandles>,
) {
  // For mock backtest we re-run live signal — produces semi-realistic distribution
  return generateSignal(symbol, tf, mode);
}

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };

/** Backtest on pre-fetched real candles. Falls back to mock if fewer than 80 bars. */
export function runBacktestOnCandles(
  symbol: MarketSymbol,
  tf: Timeframe,
  mode: TradingMode,
  realCandles: Candle[],
): BacktestResult {
  const candles: ReturnType<typeof generateCandles> = (
    realCandles.length >= 80 ? realCandles : generateCandles(symbol, tf, 600)
  ) as ReturnType<typeof generateCandles>;

  const trades: Trade[] = [];
  const startEquity = 10000;
  let equity = startEquity;
  const equityCurve: { time: number; equity: number }[] = [{ time: candles[0]!.time, equity }];
  let i = 60;
  let lastTradeIdx = 0;

  while (i < candles.length - 20) {
    if (i - lastTradeIdx < 8) { i++; continue; }
    const window = candles.slice(0, i + 1);
    const fakeSig = signalAtIndex(symbol, tf, mode, window);
    if (fakeSig.state === "BUY" || fakeSig.state === "SELL") {
      const dir = fakeSig.state;
      const entry = candles[i]!.close;
      const sl = fakeSig.sl;
      const tp = fakeSig.tp1;
      const r = Math.abs(entry - sl);
      let exitIdx = i + 1;
      let exitPrice = entry;
      let reason: Trade["reason"] = "timeout";
      for (let k = i + 1; k < Math.min(i + 60, candles.length); k++) {
        const c = candles[k]!;
        if (dir === "BUY") {
          if (c.low <= sl) { exitIdx = k; exitPrice = sl; reason = "sl"; break; }
          if (c.high >= tp) { exitIdx = k; exitPrice = tp; reason = "tp"; break; }
        } else {
          if (c.high >= sl) { exitIdx = k; exitPrice = sl; reason = "sl"; break; }
          if (c.low <= tp) { exitIdx = k; exitPrice = tp; reason = "tp"; break; }
        }
      }
      const pnlPrice = dir === "BUY" ? exitPrice - entry : entry - exitPrice;
      const pnlR = pnlPrice / Math.max(r, 1e-9);
      const riskAmount = equity * 0.01;
      const pnlMoney = riskAmount * pnlR;
      equity += pnlMoney;
      trades.push({
        id: `rt-${i}`,
        entryTime: candles[i]!.time,
        exitTime: candles[exitIdx]!.time,
        direction: dir,
        entry,
        exit: exitPrice,
        pnl: pnlMoney,
        pnlR,
        reason,
      });
      equityCurve.push({ time: candles[exitIdx]!.time, equity });
      i = exitIdx + 1;
      lastTradeIdx = exitIdx;
    } else {
      i++;
    }
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const profitFactor = grossLoss === 0 ? wins.length : grossWin / Math.max(grossLoss, 1e-9);
  const expectancy = trades.length ? trades.reduce((s, t) => s + t.pnl, 0) / trades.length : 0;
  const avgR = trades.length ? trades.reduce((s, t) => s + t.pnlR, 0) / trades.length : 0;
  const dt = candles[1] && candles[0] ? candles[1]!.time - candles[0]!.time : 1;
  const avgHoldBars = trades.length
    ? trades.reduce((s, t) => s + (t.exitTime - t.entryTime), 0) / trades.length / Math.max(dt, 1)
    : 0;

  let peak = startEquity;
  let maxDd = 0;
  for (const p of equityCurve) {
    if (p.equity > peak) peak = p.equity;
    const dd = ((peak - p.equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }

  const rets: number[] = [];
  for (let k = 1; k < equityCurve.length; k++) {
    rets.push((equityCurve[k]!.equity - equityCurve[k - 1]!.equity) / equityCurve[k - 1]!.equity);
  }
  const meanR = rets.reduce((a, b) => a + b, 0) / Math.max(rets.length, 1);
  const variance = rets.reduce((a, b) => a + (b - meanR) ** 2, 0) / Math.max(rets.length, 1);
  const sharpe = variance > 0 ? (meanR / Math.sqrt(variance)) * Math.sqrt(252) : 0;

  return {
    trades,
    equityCurve,
    metrics: {
      totalTrades: trades.length,
      wins: wins.length,
      losses: losses.length,
      winRate,
      profitFactor: Number.isFinite(profitFactor) ? profitFactor : 0,
      expectancy,
      avgR,
      sharpe,
      maxDrawdown: maxDd,
      totalPnL: equity - startEquity,
      avgHoldBars,
    },
  };
}

import { PaperTrade, Trade } from "./types";

export interface TradeStatistics {
  totalTrades: number;
  openTrades: number;
  closedTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  lossRate: number;
  profitFactor: number;
  grossProfit: number;
  grossLoss: number;
  netProfit: number;
  avgWin: number;
  avgLoss: number;
  avgTrade: number;
  maxWin: number;
  maxLoss: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  expectancy: number;
  avgHoldTime: number;
  maxDrawdown: number;
  maxDrawdownPercent: number;
  sharpeRatio: number;
  calmarRatio: number;
  sortinoRatio: number;
  recoveryFactor: number;
  totalReturn: number;
  totalReturnPercent: number;
  returnPerTrade: number;
  bestDay: number;
  worstDay: number;
  avgDailyReturn: number;
  volatility: number;
  tradeDistribution: { hour: number; count: number }[];
  monthlyPnL: { month: string; profit: number; loss: number }[];
  symbolPerformance: { symbol: string; trades: number; pnl: number; winRate: number }[];
  directionPerformance: { direction: "BUY" | "SELL"; trades: number; pnl: number; winRate: number }[];
  modePerformance: { mode: string; trades: number; pnl: number; winRate: number }[];
  equityCurve: { time: number; equity: number }[];
}

export function calculateTradeStatistics(
  trades: PaperTrade[],
  initialEquity: number = 10000
): TradeStatistics {
  const closedTrades = trades.filter((t) => t.status === "CLOSED");
  const openTrades = trades.filter((t) => t.status === "OPEN");
  const totalTrades = closedTrades.length;

  if (totalTrades === 0) {
    return getEmptyStatistics(initialEquity);
  }

  const wins = closedTrades.filter((t) => (t.pnl ?? 0) > 0);
  const losses = closedTrades.filter((t) => (t.pnl ?? 0) < 0);
  const winCount = wins.length;
  const lossCount = losses.length;
  const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;

  const grossProfit = wins.reduce((sum, t) => sum + (t.pnl ?? 0), 0);
  const grossLoss = Math.abs(losses.reduce((sum, t) => sum + (t.pnl ?? 0), 0));
  const netProfit = grossProfit - grossLoss;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

  const avgWin = winCount > 0 ? grossProfit / winCount : 0;
  const avgLoss = lossCount > 0 ? grossLoss / lossCount : 0;
  const avgTrade = totalTrades > 0 ? netProfit / totalTrades : 0;

  const maxWin = winCount > 0 ? Math.max(...wins.map((t) => t.pnl ?? 0)) : 0;
  const maxLoss = lossCount > 0 ? Math.min(...losses.map((t) => t.pnl ?? 0)) : 0;

  const maxConsecutiveWins = calculateMaxConsecutive(closedTrades, true);
  const maxConsecutiveLosses = calculateMaxConsecutive(closedTrades, false);

  const expectancy = (winRate / 100) * avgWin - (1 - winRate / 100) * avgLoss;

  const avgHoldTime = totalTrades > 0
    ? closedTrades.reduce((sum, t) => {
        const hold = (t.closeTime ?? t.openTime) - t.openTime;
        return sum + hold;
      }, 0) / totalTrades
    : 0;

  const { maxDrawdown, maxDrawdownPercent } = calculateMaxDrawdown(closedTrades, initialEquity);

  const equityCurve = generateEquityCurve(closedTrades, initialEquity);
  const returns = calculateReturns(equityCurve);
  const sharpeRatio = calculateSharpe(returns);
  const sortinoRatio = calculateSortino(returns);
  const calmarRatio = maxDrawdown > 0 ? (netProfit / maxDrawdown) : 0;
  const recoveryFactor = maxDrawdown > 0 ? netProfit / maxDrawdown : 0;

  const totalReturn = netProfit;
  const totalReturnPercent = initialEquity > 0 ? (totalReturn / initialEquity) * 100 : 0;
  const returnPerTrade = totalTrades > 0 ? totalReturn / totalTrades : 0;

  const dailyPnL = groupByDay(closedTrades);
  const bestDay = Math.max(...Object.values(dailyPnL), 0);
  const worstDay = Math.min(...Object.values(dailyPnL), 0);
  const avgDailyReturn = Object.values(dailyPnL).length > 0
    ? Object.values(dailyPnL).reduce((a, b) => a + b, 0) / Object.values(dailyPnL).length
    : 0;

  const volatility = returns.length > 1
    ? Math.sqrt(returns.reduce((sum, r) => sum + Math.pow(r - avgDailyReturn, 2), 0) / (returns.length - 1))
    : 0;

  const tradeDistribution = calculateTradeDistribution(closedTrades);
  const monthlyPnL = calculateMonthlyPnL(closedTrades);
  const symbolPerformance = calculateSymbolPerformance(closedTrades);
  const directionPerformance = calculateDirectionPerformance(closedTrades);
  const modePerformance = calculateModePerformance(closedTrades);

  return {
    totalTrades,
    openTrades: openTrades.length,
    closedTrades: totalTrades,
    wins: winCount,
    losses: lossCount,
    winRate,
    lossRate: 100 - winRate,
    profitFactor,
    grossProfit,
    grossLoss,
    netProfit,
    avgWin,
    avgLoss,
    avgTrade,
    maxWin,
    maxLoss,
    maxConsecutiveWins,
    maxConsecutiveLosses,
    expectancy,
    avgHoldTime,
    maxDrawdown,
    maxDrawdownPercent,
    sharpeRatio,
    calmarRatio,
    sortinoRatio,
    recoveryFactor,
    totalReturn,
    totalReturnPercent,
    returnPerTrade,
    bestDay,
    worstDay,
    avgDailyReturn,
    volatility,
    tradeDistribution,
    monthlyPnL,
    symbolPerformance,
    directionPerformance,
    modePerformance,
    equityCurve,
  };
}

function getEmptyStatistics(initialEquity: number): TradeStatistics {
  return {
    totalTrades: 0,
    openTrades: 0,
    closedTrades: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    lossRate: 0,
    profitFactor: 0,
    grossProfit: 0,
    grossLoss: 0,
    netProfit: 0,
    avgWin: 0,
    avgLoss: 0,
    avgTrade: 0,
    maxWin: 0,
    maxLoss: 0,
    maxConsecutiveWins: 0,
    maxConsecutiveLosses: 0,
    expectancy: 0,
    avgHoldTime: 0,
    maxDrawdown: 0,
    maxDrawdownPercent: 0,
    sharpeRatio: 0,
    calmarRatio: 0,
    sortinoRatio: 0,
    recoveryFactor: 0,
    totalReturn: 0,
    totalReturnPercent: 0,
    returnPerTrade: 0,
    bestDay: 0,
    worstDay: 0,
    avgDailyReturn: 0,
    volatility: 0,
    tradeDistribution: [],
    monthlyPnL: [],
    symbolPerformance: [],
    directionPerformance: [],
    modePerformance: [],
    equityCurve: [{ time: Date.now(), equity: initialEquity }],
  };
}

function calculateMaxConsecutive(trades: PaperTrade[], wins: boolean): number {
  let max = 0;
  let current = 0;
  for (const t of trades) {
    const isWin = (t.pnl ?? 0) > 0;
    if (isWin === wins) {
      current++;
      max = Math.max(max, current);
    } else {
      current = 0;
    }
  }
  return max;
}

function calculateMaxDrawdown(trades: PaperTrade[], initialEquity: number): { maxDrawdown: number; maxDrawdownPercent: number } {
  let peak = initialEquity;
  let maxDD = 0;
  let current = initialEquity;

  for (const t of trades) {
    if (t.status === "CLOSED" && t.pnl !== undefined) {
      current += t.pnl;
      if (current > peak) peak = current;
      const dd = peak - current;
      if (dd > maxDD) maxDD = dd;
    }
  }

  return {
    maxDrawdown: maxDD,
    maxDrawdownPercent: peak > 0 ? (maxDD / peak) * 100 : 0,
  };
}

function generateEquityCurve(trades: PaperTrade[], initialEquity: number): { time: number; equity: number }[] {
  const curve: { time: number; equity: number }[] = [{ time: Date.now() - 86400000 * 30, equity: initialEquity }];
  let equity = initialEquity;

  for (const t of trades) {
    if (t.status === "CLOSED" && t.pnl !== undefined) {
      equity += t.pnl;
      curve.push({ time: t.closeTime ?? t.openTime, equity });
    }
  }

  return curve;
}

function calculateReturns(equityCurve: { equity: number }[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < equityCurve.length; i++) {
    const prev = equityCurve[i - 1].equity;
    const curr = equityCurve[i].equity;
    if (prev > 0) {
      returns.push((curr - prev) / prev);
    }
  }
  return returns;
}

function calculateSharpe(returns: number[]): number {
  if (returns.length < 2) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / (returns.length - 1);
  const stdDev = Math.sqrt(variance);
  return stdDev > 0 ? (mean / stdDev) * Math.sqrt(252) : 0;
}

function calculateSortino(returns: number[]): number {
  if (returns.length < 2) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const downside = returns.filter((r) => r < 0);
  const downsideVariance = downside.length > 0
    ? downside.reduce((sum, r) => sum + Math.pow(r, 2), 0) / downside.length
    : 0;
  const downsideDev = Math.sqrt(downsideVariance);
  return downsideDev > 0 ? (mean / downsideDev) * Math.sqrt(252) : 0;
}

function groupByDay(trades: PaperTrade[]): Record<string, number> {
  const days: Record<string, number> = {};
  for (const t of trades) {
    const day = new Date(t.closeTime ?? t.openTime).toISOString().split("T")[0];
    days[day] = (days[day] ?? 0) + (t.pnl ?? 0);
  }
  return days;
}

function calculateTradeDistribution(trades: PaperTrade[]): { hour: number; count: number }[] {
  const hours: Record<number, number> = {};
  for (const t of trades) {
    const hour = new Date(t.openTime).getHours();
    hours[hour] = (hours[hour] ?? 0) + 1;
  }
  return Object.entries(hours).map(([hour, count]) => ({ hour: Number(hour), count }));
}

function calculateMonthlyPnL(trades: PaperTrade[]): { month: string; profit: number; loss: number }[] {
  const months: Record<string, { profit: number; loss: number }> = {};
  for (const t of trades) {
    const month = new Date(t.closeTime ?? t.openTime).toISOString().slice(0, 7);
    if (!months[month]) months[month] = { profit: 0, loss: 0 };
    const pnl = t.pnl ?? 0;
    if (pnl > 0) months[month].profit += pnl;
    else months[month].loss += Math.abs(pnl);
  }
  return Object.entries(months).map(([month, { profit, loss }]) => ({ month, profit, loss }));
}

function calculateSymbolPerformance(trades: PaperTrade[]): { symbol: string; trades: number; pnl: number; winRate: number }[] {
  const symbols: Record<string, { trades: number; pnl: number; wins: number }> = {};
  for (const t of trades) {
    if (!symbols[t.symbol]) symbols[t.symbol] = { trades: 0, pnl: 0, wins: 0 };
    symbols[t.symbol].trades++;
    symbols[t.symbol].pnl += t.pnl ?? 0;
    if ((t.pnl ?? 0) > 0) symbols[t.symbol].wins++;
  }
  return Object.entries(symbols).map(([symbol, { trades, pnl, wins }]) => ({
    symbol,
    trades,
    pnl,
    winRate: trades > 0 ? (wins / trades) * 100 : 0,
  }));
}

function calculateDirectionPerformance(trades: PaperTrade[]): { direction: "BUY" | "SELL"; trades: number; pnl: number; winRate: number }[] {
  const dirs: Record<string, { trades: number; pnl: number; wins: number }> = {};
  for (const t of trades) {
    const d = t.direction;
    if (!dirs[d]) dirs[d] = { trades: 0, pnl: 0, wins: 0 };
    dirs[d].trades++;
    dirs[d].pnl += t.pnl ?? 0;
    if ((t.pnl ?? 0) > 0) dirs[d].wins++;
  }
  return Object.entries(dirs).map(([direction, { trades, pnl, wins }]) => ({
    direction: direction as "BUY" | "SELL",
    trades,
    pnl,
    winRate: trades > 0 ? (wins / trades) * 100 : 0,
  }));
}

function calculateModePerformance(trades: PaperTrade[]): { mode: string; trades: number; pnl: number; winRate: number }[] {
  const modes: Record<string, { trades: number; pnl: number; wins: number }> = {};
  for (const t of trades) {
    const m = t.mode;
    if (!modes[m]) modes[m] = { trades: 0, pnl: 0, wins: 0 };
    modes[m].trades++;
    modes[m].pnl += t.pnl ?? 0;
    if ((t.pnl ?? 0) > 0) modes[m].wins++;
  }
  return Object.entries(modes).map(([mode, { trades, pnl, wins }]) => ({
    mode,
    trades,
    pnl,
    winRate: trades > 0 ? (wins / trades) * 100 : 0,
  }));
}

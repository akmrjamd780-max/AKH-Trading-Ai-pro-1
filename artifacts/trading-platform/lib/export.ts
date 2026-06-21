import { PaperTrade } from "./types";

export interface ExportData {
  version: string;
  timestamp: number;
  paperTrades: PaperTrade[];
  settings: Record<string, any>;
  watchlist: string[];
  alerts: any[];
}

export function exportTradesToCSV(trades: PaperTrade[]): string {
  const headers = [
    "ID",
    "Symbol",
    "Direction",
    "Entry",
    "SL",
    "TP1",
    "TP2",
    "TP3",
    "Size",
    "Status",
    "P&L",
    "P&L%",
    "ClosedReason",
    "OpenTime",
    "CloseTime",
    "Mode",
  ];
  const rows = trades.map((t) => [
    t.id,
    t.symbol,
    t.direction,
    t.entry,
    t.sl,
    t.tp1,
    t.tp2,
    t.tp3,
    t.size,
    t.status,
    t.pnl ?? 0,
    t.pnlPercent ?? 0,
    t.closedReason ?? "",
    new Date(t.openTime).toISOString(),
    t.closeTime ? new Date(t.closeTime).toISOString() : "",
    t.mode,
  ]);

  const escape = (v: any) => {
    const s = String(v ?? "");
    if (s.includes(",") || s.includes('"') || s.includes("\n")) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  return [headers.join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
}

export function exportAllData(
  trades: PaperTrade[],
  settings: Record<string, any>,
  watchlist: string[],
  alerts: any[]
): string {
  const data: ExportData = {
    version: "1.0",
    timestamp: Date.now(),
    paperTrades: trades,
    settings,
    watchlist,
    alerts,
  };
  return JSON.stringify(data, null, 2);
}

export function parseImportedCSV(csv: string): Partial<PaperTrade>[] {
  const lines = csv.trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s/g, "_"));
  const rows: Partial<PaperTrade>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",");
    const row: Record<string, any> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx]?.trim();
    });
    rows.push({
      symbol: row.symbol,
      direction: row.direction,
      entry: parseFloat(row.entry),
      sl: parseFloat(row.sl),
      tp1: parseFloat(row.tp1),
      tp2: parseFloat(row.tp2),
      tp3: parseFloat(row.tp3),
      size: parseFloat(row.size),
      status: row.status,
      pnl: parseFloat(row.pnl) || 0,
      mode: row.mode,
    });
  }
  return rows;
}

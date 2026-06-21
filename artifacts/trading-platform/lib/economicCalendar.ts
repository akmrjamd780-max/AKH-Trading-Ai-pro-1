import { MarketSymbol } from "./types";

export interface EconomicEvent {
  id: string;
  date: string;
  time: string;
  timezone: string;
  currency: string;
  event: string;
  impact: "high" | "medium" | "low";
  forecast?: string;
  previous?: string;
  actual?: string;
  affectedSymbols: MarketSymbol[];
}

// Deterministic seeded events based on week number
function getWeekNumber(d: Date): number {
  const oneJan = new Date(d.getFullYear(), 0, 1);
  const msPerDay = 86400000;
  return Math.ceil(((d.getTime() - oneJan.getTime()) / msPerDay + oneJan.getDay() + 1) / 7);
}

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const EVENT_TEMPLATES: { event: string; impact: "high" | "medium" | "low"; currencies: string[] }[] = [
  { event: "Non-Farm Payrolls", impact: "high", currencies: ["USD"] },
  { event: "Unemployment Rate", impact: "high", currencies: ["USD", "EUR", "GBP", "AUD"] },
  { event: "CPI (Inflation)", impact: "high", currencies: ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD"] },
  { event: "GDP Growth", impact: "high", currencies: ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD"] },
  { event: "Interest Rate Decision", impact: "high", currencies: ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD"] },
  { event: "FOMC Statement", impact: "high", currencies: ["USD"] },
  { event: "PMI Manufacturing", impact: "medium", currencies: ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD"] },
  { event: "PMI Services", impact: "medium", currencies: ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD"] },
  { event: "Retail Sales", impact: "medium", currencies: ["USD", "EUR", "GBP", "JPY", "AUD", "CAD"] },
  { event: "Industrial Production", impact: "medium", currencies: ["USD", "EUR", "GBP", "JPY", "AUD", "CAD"] },
  { event: "Trade Balance", impact: "low", currencies: ["USD", "EUR", "GBP", "JPY", "AUD", "CAD"] },
  { event: "Building Permits", impact: "low", currencies: ["USD", "AUD", "CAD"] },
  { event: "Consumer Confidence", impact: "medium", currencies: ["USD", "EUR", "JPY", "AUD"] },
  { event: "PPI (Producer Price Index)", impact: "medium", currencies: ["USD", "EUR", "GBP", "JPY", "AUD", "CAD"] },
  { event: "Housing Starts", impact: "low", currencies: ["USD", "AUD", "CAD"] },
  { event: "Durable Goods Orders", impact: "low", currencies: ["USD"] },
  { event: "Initial Jobless Claims", impact: "medium", currencies: ["USD"] },
  { event: "ECB Press Conference", impact: "high", currencies: ["EUR"] },
  { event: "BOE Gov Bailey Speech", impact: "medium", currencies: ["GBP"] },
  { event: "RBA Rate Statement", impact: "high", currencies: ["AUD"] },
  { event: "BoC Rate Statement", impact: "high", currencies: ["CAD"] },
  { event: "SNB Rate Statement", impact: "high", currencies: ["CHF"] },
  { event: "BoJ Policy Rate", impact: "high", currencies: ["JPY"] },
  { event: "Crude Oil Inventories", impact: "medium", currencies: ["USD"] },
  { event: "Natural Gas Storage", impact: "low", currencies: ["USD"] },
  { event: "Flash Manufacturing PMI", impact: "medium", currencies: ["EUR", "GBP", "USD", "JPY", "AUD", "CAD"] },
  { event: "Flash Services PMI", impact: "medium", currencies: ["EUR", "GBP", "USD", "JPY", "AUD", "CAD"] },
  { event: "ZEW Economic Sentiment", impact: "low", currencies: ["EUR", "CHF"] },
  { event: "GfK Consumer Confidence", impact: "low", currencies: ["EUR", "GBP"] },
  { event: "IFO Business Climate", impact: "medium", currencies: ["EUR"] },
];

const CURRENCY_SYMBOL_MAP: Record<string, MarketSymbol[]> = {
  USD: ["XAUUSD", "XAGUSD", "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "AUDUSD", "USDCAD", "BTCUSD", "ETHUSD", "SOLUSD", "US30", "NAS100", "SPX500", "USOIL"],
  EUR: ["EURUSD", "GBPUSD"],
  GBP: ["GBPUSD", "EURUSD"],
  JPY: ["USDJPY"],
  CHF: ["USDCHF", "EURUSD"],
  AUD: ["AUDUSD", "USDCAD", "EURUSD", "GBPUSD"],
  CAD: ["USDCAD", "USOIL"],
  CNY: ["USDCAD", "AUDUSD"],
};

function getAffectedSymbols(currency: string): MarketSymbol[] {
  return CURRENCY_SYMBOL_MAP[currency] || ["EURUSD"];
}

export function getEconomicEvents(days: number = 14): EconomicEvent[] {
  const now = new Date();
  const events: EconomicEvent[] = [];
  const weekNum = getWeekNumber(now);
  const rand = seededRandom(weekNum * 1000 + now.getFullYear());

  for (let d = 0; d < days; d++) {
    const date = new Date(now);
    date.setDate(date.getDate() + d);
    const dateStr = date.toISOString().split("T")[0];
    const dayOfWeek = date.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    const numEvents = Math.floor(rand() * 5) + 2;
    for (let i = 0; i < numEvents; i++) {
      const template = EVENT_TEMPLATES[Math.floor(rand() * EVENT_TEMPLATES.length)];
      const currency = template.currencies[Math.floor(rand() * template.currencies.length)];
      const hour = 8 + Math.floor(rand() * 10);
      const minute = Math.floor(rand() * 60);
      const timeStr = `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
      const forecast = template.impact === "high" ? (rand() > 0.5 ? "+0.2%" : "-0.1%") : undefined;
      const previous = template.impact === "high" ? (rand() > 0.5 ? "+0.1%" : "+0.3%") : undefined;

      events.push({
        id: `${dateStr}-${i}-${template.event.replace(/\s+/g, "-")}`,
        date: dateStr,
        time: timeStr,
        timezone: "UTC",
        currency,
        event: template.event,
        impact: template.impact,
        forecast,
        previous,
        affectedSymbols: getAffectedSymbols(currency),
      });
    }
  }

  return events.sort((a, b) => {
    const da = new Date(`${a.date}T${a.time}`).getTime();
    const db = new Date(`${b.date}T${b.time}`).getTime();
    return da - db;
  });
}

export function getUpcomingHighImpact(events: EconomicEvent[], hoursAhead: number = 24): EconomicEvent[] {
  const now = new Date().getTime();
  const cutoff = now + hoursAhead * 3600000;
  return events.filter((e) => {
    const et = new Date(`${e.date}T${e.time}`).getTime();
    return e.impact === "high" && et >= now && et <= cutoff;
  });
}

export function getEventsForSymbol(events: EconomicEvent[], symbol: MarketSymbol): EconomicEvent[] {
  return events.filter((e) => e.affectedSymbols.includes(symbol));
}

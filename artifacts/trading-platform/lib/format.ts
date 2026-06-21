import { MarketSymbol } from "./types";
import { symbolMeta } from "./symbols";

// Overloaded formatPrice: supports both (symbol, value) and (value, decimals) call styles
export function formatPrice(symbolOrValue: MarketSymbol | number, valueOrDecimals?: number): string {
  let value: number;
  let decimals: number;

  if (typeof symbolOrValue === "string") {
    // Old signature: formatPrice(symbol, value)
    const m = symbolMeta(symbolOrValue as MarketSymbol);
    value = valueOrDecimals ?? 0;
    decimals = m.decimals;
  } else {
    // New signature: formatPrice(value, decimals?)
    value = symbolOrValue ?? 0;
    decimals = valueOrDecimals ?? 5;
  }

  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatNumber(value: number, decimals: number = 2): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(value: number, decimals: number = 2): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatMoney(value: number, decimals: number = 2): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatTime(time: number, withDate: boolean = false): string {
  const d = new Date(time);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (!withDate) return `${hh}:${mm}`;
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mo} ${hh}:${mm}`;
}

export function formatRelative(time: number, lang: "en" | "ar" = "en"): string {
  const diff = Date.now() - time;
  const sec = Math.floor(diff / 1000);
  const min = Math.floor(sec / 60);
  const hr = Math.floor(min / 60);
  const day = Math.floor(hr / 24);
  if (lang === "ar") {
    if (sec < 60) return "الآن";
    if (min < 60) return `قبل ${min} د`;
    if (hr < 24) return `قبل ${hr} س`;
    return `قبل ${day} ي`;
  }
  if (sec < 60) return "now";
  if (min < 60) return `${min}m ago`;
  if (hr < 24) return `${hr}h ago`;
  return `${day}d ago`;
}

export function formatPips(symbol: MarketSymbol, priceDelta: number): string {
  const m = symbolMeta(symbol);
  const pips = priceDelta / m.pipSize;
  return `${pips >= 0 ? "+" : ""}${pips.toFixed(1)}`;
}

import { useCallback, useEffect, useRef, useState } from "react";
import { MarketSymbol, Timeframe } from "./types";
import { fetchAnalysis, AnalysisPayload, EngineSignal } from "./analyticsApi";

export type AnalyticsState = {
  data: AnalysisPayload | null;
  busy: boolean;
  error: string | null;
  lastUpdate: number | null;
};

export function useAnalytics(
  symbol: MarketSymbol,
  tf: Timeframe,
  mode: "scalp" | "swing" = "scalp",
  autoRefresh: boolean = true,
  intervalMs: number = 30_000,
) {
  const [state, setState] = useState<AnalyticsState>({
    data: null,
    busy: false,
    error: null,
    lastUpdate: null,
  });

  const reqId = useRef(0);
  const mounted = useRef(false);

  const refresh = useCallback(async () => {
    const id = ++reqId.current;
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      const data = await fetchAnalysis(symbol, tf, mode);
      if (id !== reqId.current) return;
      if (!data) {
        setState((s) => ({ ...s, busy: false, error: "No data" }));
        return;
      }
      setState({ data, busy: false, error: null, lastUpdate: Date.now() });
    } catch (e: any) {
      if (id !== reqId.current) return;
      setState((s) => ({ ...s, busy: false, error: e?.message ?? "Error" }));
    }
  }, [symbol, tf, mode]);

  useEffect(() => {
    refresh();
    mounted.current = true;
  }, [symbol, tf, mode]);

  useEffect(() => {
    if (!autoRefresh) return;
    const h = setInterval(refresh, intervalMs);
    return () => clearInterval(h);
  }, [autoRefresh, intervalMs, refresh]);

  return { ...state, refresh };
}

// Helper to get active signals from analysis
export function getActiveSignals(analysis: AnalysisPayload | null): EngineSignal[] {
  if (!analysis) return [];
  const modeData = analysis.trade_mode === "scalp" ? analysis.engines.scalp : analysis.engines.swing;
  if (!modeData.enabled) return [];
  return modeData.signals.filter((s) => s.active && s.confidence > 0);
}

export function getTopSignal(analysis: AnalysisPayload | null): EngineSignal | null {
  const active = getActiveSignals(analysis);
  if (active.length === 0) return null;
  return active.sort((a, b) => b.confidence - a.confidence)[0];
}

export function getRegimeLabel(name: string, lang: "en" | "ar"): string {
  const map: Record<string, { en: string; ar: string }> = {
    trending_up: { en: "Uptrend", ar: "اتجاه صاعد" },
    trending_down: { en: "Downtrend", ar: "اتجاه هابط" },
    range_balance: { en: "Range", ar: "مدى" },
    compression: { en: "Compression", ar: "انضغاط" },
    expansion: { en: "Expansion", ar: "توسع" },
    liquidity_hunt: { en: "Liquidity Hunt", ar: "صيد السيولة" },
    news_driven: { en: "News Driven", ar: "مدفوع بالأخبار" },
    mean_reversion: { en: "Mean Reversion", ar: "انعكاس المتوسط" },
  };
  return map[name]?.[lang] ?? name;
}

export function getQualityLabel(quality: string, lang: "en" | "ar"): string {
  const map: Record<string, { en: string; ar: string }> = {
    excellent: { en: "Excellent", ar: "ممتاز" },
    good: { en: "Good", ar: "جيد" },
    fair: { en: "Fair", ar: "مقبول" },
    poor: { en: "Poor", ar: "ضعيف" },
    invalid: { en: "Invalid", ar: "غير صالح" },
  };
  return map[quality]?.[lang] ?? quality;
}

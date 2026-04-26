# Sahm — Bilingual Trading & Analysis Platform

## Overview
Premium mobile trading & market analysis app built with Expo (React Native). Bilingual (Arabic RTL / English LTR), seven trading modes (Scalp Fast, Balanced, Institutional, Swing, Day, Medium, Long), multi-timeframe (M1–W1), TradingView-style charting, signals engine with factor scoring, AI-style explanation, risk/position sizing, backtest lab, paper trading journal, and price/structure alerts. Frontend-only (no backend), data persists via AsyncStorage.

## Project Structure (`artifacts/trading-platform/`)

### Routing (`app/`)
- `_layout.tsx` — Root: providers (Theme → Language → Settings → Mode → Watchlist → Journal → Alerts), Stack
- `(tabs)/_layout.tsx` — 7 tabs: Markets, Chart, Signals, Lab, Portfolio, Alerts, Settings (NativeTabs on iOS, Tabs fallback)
- `(tabs)/index.tsx` — Markets dashboard: hero top signal, sessions strip, top signals carousel, top movers, filtered watchlist
- `(tabs)/chart.tsx` — Full chart screen with symbol picker, timeframe bar, mode switcher, indicator toggle, signal preview
- `(tabs)/signals.tsx` — Signals feed with TF/mode/direction/confidence filters
- `(tabs)/backtest.tsx` — Lab: configure symbol/TF/mode, run backtest, view metrics + equity curve + trade log
- `(tabs)/portfolio.tsx` — Equity card, open positions (live P&L), closed trades, position-size calculator
- `(tabs)/alerts.tsx` — Alerts list + new-alert modal (price above/below, signal buy/sell, structure break)
- `(tabs)/settings.tsx` — Language, theme, default mode, account size, risk %, data management, about
- `signal/[id].tsx` — Modal: signal detail with chart, levels, sizing, factor grid, reasons, paper-trade CTA

### Contexts (`contexts/`)
- `ThemeContext` — `theme` (system/light/dark/medium), `resolved`, `useColors()` palette
- `LanguageContext` — `language` (en/ar), `isRTL`, `t(TranslationKey)`
- `SettingsContext` — accountSize, riskPercent, defaultMode + setters (persisted)
- `TradingModeContext` — current mode + setter (persisted)
- `WatchlistContext` — symbols list (persisted)
- `JournalContext` — savedSignals, paperTrades, openPaperTrade, closePaperTrade, saveSignal
- `AlertsContext` — alerts CRUD (persisted)

### Components (`components/`)
- `CandleChart` — TradingView-style: grid, right price axis, bottom time axis, crosshair (PanResponder), drag-scroll, EMA/BB/VWAP overlays, FVG zones, S/R labels, BOS/CHOCH markers, entry/SL/TP setup lines, volume + RSI subplots, OHLC tooltip
- `Card`, `Section`, `Sparkline`, `ConfidenceRing`, `SignalBadge`, `FactorGrid`
- `ModeSwitcher`, `TimeframeBar`, `SymbolPicker` (modal), `IndicatorPanel` (modal)
- `WatchlistItem` (row with sparkline + change %)
- `ErrorBoundary`, `ErrorFallback`

### Lib (`lib/`)
- `types.ts` — All shared TS types (Signal, Analysis, Alert, PaperTrade, FactorScore, etc.)
- `symbols.ts` — 15 symbols + SYMBOL_META (display, category, decimals, contractSize, basePrice, volatility)
- `i18n.ts` — Bilingual translation table + `TranslationKey` type
- `format.ts` — formatPrice/Number/Percent/Money/Time/Relative/Pips (Western digits)
- `mockData.ts` — Deterministic seeded candle generator (regime-based)
- `indicators.ts` — EMA, RSI, ATR, ADX, MACD, BB, VWAP, swings, FVG, structure (BOS/CHOCH), S/R, liquidity
- `modes.ts` — 7 mode presets (ATR multipliers, ADX thresholds, min RR, MTF flags)
- `strategy.ts` — `analyze()` and `generateSignal()` with multi-factor scoring + `generateSignalsFor()` batch
- `risk.ts` — `calculateSize()` for position sizing, trailing stop, break-even helpers
- `explain.ts` — `explainSignal()` returns localized reason strings
- `backtest.ts` — `runBacktest()` returns trades, equityCurve, metrics

## Conventions
- All colors via `useColors()` hook (no hardcoded hex)
- Icons: `expo-symbols` SymbolView with Feather fallback for non-iOS
- No emojis in UI
- Western digits even in Arabic
- Expo Go compatible (no native modules outside Expo SDK, no webview)
- RTL handled via `isRTL` flag toggling `flexDirection: "row-reverse"`

## Available Workflows
- `artifacts/api-server: API Server` — backend skeleton (Fastify on :8080)
- `artifacts/mockup-sandbox: Component Preview Server` — Vite preview (:8081)
- `artifacts/trading-platform: expo` — main mobile app

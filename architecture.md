# Sahm Architecture

## Top-level layout

```
artifacts/
  api-server/                Express + Zod, port 8080, mounted at /api
    src/
      routes/
        chat.ts              POST /api/chat -> Anthropic claude-sonnet-4-6
        marketdata.ts        GET /api/candles, /api/quote, /api/symbols
        index.ts             route registration
  trading-platform/          Expo Router app (Expo Go compatible)
    app/(tabs)/              Markets, Chart, Signals, Chat, Lab, Portfolio, Alerts, Settings
    components/              CandleChart (SVG), SetupTable, IndicatorVerdictTable, LiquidityPanel, Dropdown, ...
    contexts/                Theme, Language, TradingMode, Settings, Watchlist, Journal, Alerts
    lib/                     analysisEngine, indicators(_advanced), dataProviders, chatClient,
                             modeSettings, customRegistry, modes, types, i18n, ...
lib/
  integrations-anthropic-ai/ Replit Anthropic proxy SDK (TS lib)
```

## Data flow (chart screen)

```
User -> chart.tsx
  fetchCandles(symbol, tf)     ─── HTTPS ──>  api-server /api/candles
                                                ├── Yahoo (FX/metals/index/crypto)
                                                └── Binance (crypto, blocked from Replit IP -> Yahoo fallback)
  analyzeDeep(symbol, tf, mode, candles)
    ├── buildIndicators        (EMA, SMA, ATR, RSI, MACD, ADX, BB, VWAP)
    ├── advanced               (WMA, HMA, Stoch, CCI, MFI, Williams%R, Ichimoku, OBV, Fib, Pivots)
    ├── detectCandlePatterns
    ├── indicatorReadings      -> IndicatorReading[]   (per-indicator verdict + weight)
    └── aggregateConfidence    -> { direction, confidence, reversalProb }
  buildSignalFromDeep
    └── merges with mode preset (slAtrMul, tpAtrMul, minRR, adxThreshold)
        -> Signal { state, entry, sl, tp1..3, rr, reasons, factorScores }
  Render:
    CandleChart (SVG, pinch-zoom + pan, Fib overlay, S/R, structure, FVG, setup lines)
    SetupTable (Entry / SL / TP1-3 + per-leg R)
    Signal summary card (state pill, confidence, reliability, reversal prob, patterns)
    IndicatorVerdictTable (BUY/SELL/NEUTRAL pill + weight per reading)
    LiquidityPanel (top buy-side / sell-side pools)
```

Continuous mode polls `analyzeDeep` every 15 s via `setInterval`; manual
"Analyze" button cancels in-flight requests via a `reqId` ref.

## Data flow (chat screen)

```
chat.tsx
  fetchCandles + analyzeDeep + buildSignalFromDeep   (same as chart)
    -> snapshot { symbol, tf, mode, source, price, signal, readings, zones, patterns, reliability, reversalProb }
  user message -> chat([..., {role:user,content}], snapshot, lang)
    POST /api/chat                                    -> claude-sonnet-4-6
      System prompt: "SAHM trading copilot. Western digits only. No emojis. Reply in <lang>."
      User message: "<context JSON>\n\n<conversation>"
  assistant reply -> appended to FlatList
```

## Mode presets

`lib/modes.ts` exposes `MODE_PRESETS: Record<TradingMode, ModePreset>`. Each
preset bundles RSI period, EMA(RSI) period, ADX threshold, swing length, ATR
multipliers (SL/TP1-3) and minimum R:R. `lib/modeSettings.ts` reads optional
per-mode overrides from AsyncStorage and exposes `getModePreset(mode)` which
merges base + overrides — every analysis path (engine, strategy, signal builder)
calls `getModePreset` so a user can tune a mode and see results immediately.

## Custom registry

`lib/customRegistry.ts` provides typed CRUD over two AsyncStorage keys:
- `sahm_custom_indicators` -> `CustomIndicator[]`
- `sahm_custom_strategies` -> `CustomStrategy[]`

Strategies are described declaratively (buy/sell rule strings) and can be
attached to the analysis pipeline in a future iteration.

## Bilingual + theming

- `LanguageContext` stores `en` / `ar` and exposes `t(key, fallback?)`. All new
  surfaces (chart subheader, dropdowns, setup table, verdict table, liquidity
  panel, chat) consume `t` and check `isRTL` for layout direction.
- `ThemeContext` resolves `system | light | dark | medium` and provides a
  palette including `bullish`, `bearish`, `success`, `danger`, `primary`,
  `accent`, `card`, `muted`, `mutedForeground`, etc.

## Networking & env

- Mobile uses `process.env.EXPO_PUBLIC_DOMAIN` (the Replit dev domain) +
  `process.env.EXPO_PUBLIC_API_BASE` (defaults to `/api`) to target the
  api-server through the shared proxy.
- The API server reads `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` and
  `AI_INTEGRATIONS_ANTHROPIC_API_KEY` for Anthropic access.

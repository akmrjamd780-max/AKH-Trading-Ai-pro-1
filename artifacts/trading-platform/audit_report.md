# Sahm Platform — Audit Report
Generated: 2026-05-29

## 1. What Exists

### Backend (api-server)
- Express 5 server, Pino logging, CORS
- `GET /api/candles` — multi-source OHLCV with cache (Binance → InstaForex → Yahoo)
- `GET /api/quote` — real-time price from Binance / InstaForex / Yahoo
- `GET /api/stream` — SSE endpoint broadcasting prices every 3s
- `POST /api/chat` — Claude AI copilot with structured market context
- `GET /api/health` — basic health check

### Frontend (Expo/React Native)
- 9-tab navigation: Markets, Chart, Signals, Intel, AI Chat, Lab, Portfolio, Alerts, Settings
- `CandleChart` — SVG canvas with pan/zoom, crosshair, OBs, FVGs, S/R, Fibonacci, Kill Zones, Premium/Discount
- `analysisEngine.ts` — SMC (BOS/CHoCH, Order Blocks, Liquidity, FVG) + Ichimoku, CCI, MFI, Williams %R
- `strategy.ts` — 7 trading modes with multi-factor scoring
- Intelligence tab — 23 strategies, consensus bar
- AI Chat tab — context-aware copilot with market snapshot
- Bilingual EN/AR with RTL support
- Theme: system/light/dark/medium

## 2. What Is Missing

### Critical
- **InstaForex is NOT Priority 1** — Binance runs first; InstaForex is only fallback for forex/metals
- **No WebSocket** — only SSE (doesn't work reliably in React Native native mode)
- **Portfolio live P&L uses mock data** — `generateCandles()` instead of real quotes
- **Chat model string wrong** — `claude-sonnet-4-6` may fail; needs validation
- **No SOAP wrapper** — InstaForex Client Cabinet API not integrated

### High
- **No multi-timeframe confluence heatmap** — Intel tab lacks MTF grid
- **No AI provider selection** — hardcoded Anthropic only
- **No Calendar API integration** — economic calendar not connected
- **No streaming reconnect** — SSE drops silently on native

### Medium
- **No settings for InstaForex credentials** — for authenticated endpoints
- **No drawing tools** — trendlines, boxes, arrows on chart
- **No replay mode** — no historical playback
- **No health monitoring dashboard** — no visible connection status

### Low
- No unit tests
- No QA reports
- No Docker/deployment config
- No Dockerfile

## 3. What Works
- Data fetching with fallback chain
- Full analysis engine (SMC + classical indicators)
- AI Chat with market context
- All 9 tabs rendering correctly
- Bilingual (EN/AR) with RTL
- Theme switching
- AsyncStorage persistence
- Paper trading journal

## 4. What Is Broken
- Portfolio live P&L: uses `generateCandles()` mock data
- Chat: model name needs verification
- SSE: not supported natively in React Native (falls back to polling)
- InstaForex candle API response format varies — partial normalization only

## 5. Performance Issues
- Full candle analysis runs on every tab focus
- No virtualization for long signal lists
- Intelligence tab runs 23 strategies sequentially on load

## 6. Stability Issues
- SSE connection silently drops on mobile with no reconnect
- No exponential backoff on API failures
- Memory leak potential in CandleChart PanResponder (depends on frequently-changing visible.start)

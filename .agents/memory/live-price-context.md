---
name: LivePriceContext Pattern
description: All screens share a single global price store; never add per-screen polling for quotes.
---

`contexts/LivePriceContext.tsx` is the single source of truth for live prices across all screens.

**Rule:** Every screen that needs a price should call `useLivePrice(symbol)` or `useLivePrices()`. Never import `fetchQuote`, `fetchQuotes`, or `subscribeLivePrice` directly in a screen component.

**Why:** Before this pattern, each screen independently polled every 4-12s, causing N×M network requests (N screens × M symbols), inconsistent prices between tabs, and battery drain.

**How to apply:**
- `useLivePrice(sym)` → returns `QuotePayload | undefined` for one symbol
- `useLivePrices()` → returns `{ quotes: Map<MarketSymbol, QuotePayload>, getQuote, isLoaded, lastUpdated }`
- `LivePriceProvider` is wrapped inside `AlertsProvider` in `_layout.tsx`
- Context polls `/api/quotes` (all symbols) every 5s + WebSocket subscriptions per symbol

Screens that have been updated: index.tsx, signals.tsx, chart.tsx, portfolio.tsx, alerts.tsx, intelligence.tsx.

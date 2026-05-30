---
name: InstaForex API Reality
description: InstaForex public endpoints return 404 HTML pages — Yahoo Finance is the working fallback.
---

Both `https://www.instaforex.com/app/api/chart_data.php` and `https://quotes.instaforex.com/api/v1/quotes` return a 404 HTML page (login wall / no public API). The Replit sandbox environment cannot authenticate with InstaForex.

**Why:** InstaForex does not expose a public REST API for candles or quotes without a broker account session.

**How to apply:** Do NOT waste time trying InstaForex endpoints. Yahoo Finance (`GC=F` for gold, `EURUSD=X` for forex, `^NDX` for NAS100, etc.) is the actual working data source. Binance works for crypto. Keep InstaForex map entries in the code for future authenticated use if needed, but expect fallthrough to Yahoo on every request.

The `fetchInstaForexQuote` function correctly falls back to `null` so the quote handler moves to Yahoo. The `fetchInstaForexCandles` function similarly fails and falls back.

---
name: formatPrice Signature
description: formatPrice takes symbol FIRST then price — never (price, decimals).
---

**Correct:** `formatPrice(symbol: MarketSymbol, price: number): string`

**Wrong:** `formatPrice(price, decimals)` — this was the bug in chart.tsx that showed garbled price text.

**Why:** The function uses the symbol to determine decimal precision internally. Passing price as the first arg causes it to be treated as the symbol string (NaN behavior).

**How to apply:** Always pass the MarketSymbol first: `formatPrice("XAUUSD", 2336.50)` → `"2,336.50"`.

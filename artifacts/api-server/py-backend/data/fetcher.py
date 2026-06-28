"""Data fetcher — Yahoo Finance + InstaForex + Binance proxy."""
import asyncio
import aiohttp
import json
from typing import List, Dict, Any

YAHOO_MAP = {
    "EURUSD": "EURUSD=X", "GBPUSD": "GBPUSD=X", "USDJPY": "USDJPY=X",
    "USDCHF": "USDCHF=X", "AUDUSD": "AUDUSD=X", "NZDUSD": "NZDUSD=X",
    "USDCAD": "USDCAD=X", "EURJPY": "EURJPY=X", "GBPJPY": "GBPJPY=X",
    "EURGBP": "EURGBP=X", "XAUUSD": "GC=F", "XAGUSD": "SI=F",
    "WTI": "CL=F", "USOIL": "CL=F", "BRENT": "BZ=F",
    "NAS100": "^NDX", "US30": "^DJI", "SPX500": "^GSPC",
    "GER40": "^GDAXI", "UK100": "^FTSE", "JPN225": "^N225",
    "BTCUSD": "BTC-USD", "ETHUSD": "ETH-USD", "SOLUSD": "SOL-USD",
}

BINANCE_MAP = {"BTCUSD": "BTCUSDT", "ETHUSD": "ETHUSDT", "SOLUSD": "SOLUSDT", "BNBUSD": "BNBUSDT", "ADAUSD": "ADAUSDT", "XRPUSD": "XRPUSDT"}

TF_MAP = {"M1": ("1m", "5d"), "M5": ("5m", "5d"), "M15": ("15m", "5d"), "M30": ("30m", "1mo"),
          "H1": ("60m", "3mo"), "H4": ("60m", "6mo"), "D1": ("1d", "2y"), "W1": ("1wk", "5y")}

async def fetch_yahoo_candles(symbol: str, tf: str) -> List[Dict[str, Any]]:
    ysym = YAHOO_MAP.get(symbol)
    if not ysym:
        raise ValueError(f"yahoo:unmapped:{symbol}")
    interval, range_ = TF_MAP.get(tf, ("60m", "3mo"))
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ysym}?interval={interval}&range={range_}"
    async with aiohttp.ClientSession() as session:
        async with session.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=aiohttp.ClientTimeout(total=10)) as resp:
            if resp.status != 200:
                raise ValueError(f"yahoo:http:{resp.status}")
            data = await resp.json()
    result = data.get("chart", {}).get("result", [None])[0]
    if not result:
        raise ValueError("yahoo:no_result")
    ts = result.get("timestamp", [])
    q = result.get("indicators", {}).get("quote", [{}])[0]
    candles = []
    for i in range(len(ts)):
        o, h, l, c, v = q.get("open", [None]*len(ts))[i], q.get("high", [None]*len(ts))[i], q.get("low", [None]*len(ts))[i], q.get("close", [None]*len(ts))[i], q.get("volume", [0]*len(ts))[i]
        if o is None or h is None or l is None or c is None:
            continue
        candles.append({"time": int(ts[i]) * 1000, "open": float(o), "high": float(h), "low": float(l), "close": float(c), "volume": float(v or 0)})
    return candles

async def fetch_binance_candles(symbol: str, tf: str) -> List[Dict[str, Any]]:
    bsym = BINANCE_MAP.get(symbol)
    if not bsym:
        raise ValueError(f"binance:unmapped:{symbol}")
    mapping = {"M1": "1m", "M5": "5m", "M15": "15m", "M30": "30m", "H1": "1h", "H4": "4h", "D1": "1d", "W1": "1w"}
    interval = mapping.get(tf, "1h")
    url = f"https://api.binance.com/api/v3/klines?symbol={bsym}&interval={interval}&limit=500"
    async with aiohttp.ClientSession() as session:
        async with session.get(url, timeout=aiohttp.ClientTimeout(total=10)) as resp:
            if resp.status != 200:
                raise ValueError(f"binance:http:{resp.status}")
            arr = await resp.json()
    return [{"time": int(k[0]), "open": float(k[1]), "high": float(k[2]), "low": float(k[3]), "close": float(k[4]), "volume": float(k[5])} for k in arr]

async def fetch_candles(symbol: str, tf: str, count: int = 300) -> List[Dict[str, Any]]:
    errors = []
    # Try Binance for crypto
    if symbol in BINANCE_MAP:
        try:
            return await fetch_binance_candles(symbol, tf)
        except Exception as e:
            errors.append(str(e))
    # Try Yahoo for everything
    try:
        return await fetch_yahoo_candles(symbol, tf)
    except Exception as e:
        errors.append(str(e))
    raise ValueError(f"fetch_candles_failed: {errors}")

async def fetch_quote(symbol: str) -> Dict[str, Any]:
    # Use Yahoo M1 chart for live quote
    try:
        ysym = YAHOO_MAP.get(symbol)
        if ysym:
            url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ysym}?interval=1m&range=1d"
            async with aiohttp.ClientSession() as session:
                async with session.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=aiohttp.ClientTimeout(total=6)) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        meta = data.get("chart", {}).get("result", [{}])[0].get("meta", {})
                        price = meta.get("regularMarketPrice", meta.get("previousClose", 0))
                        change = meta.get("regularMarketChange", 0)
                        change_pct = meta.get("regularMarketChangePercent", 0)
                        return {"price": price, "bid": price * 0.9999, "ask": price * 1.0001,
                                "change": change, "changePct": change_pct,
                                "high": meta.get("regularMarketDayHigh"), "low": meta.get("regularMarketDayLow"), "source": "yahoo"}
    except:
        pass
    # Fallback: use last candle close
    try:
        candles = await fetch_candles(symbol, "M1")
        if candles:
            last = candles[-1]
            return {"price": last["close"], "bid": last["close"] * 0.9999, "ask": last["close"] * 1.0001,
                    "change": 0, "changePct": 0, "source": "candle_fallback"}
    except:
        pass
    return {"price": 0, "bid": 0, "ask": 0, "change": 0, "changePct": 0, "source": "unavailable"}

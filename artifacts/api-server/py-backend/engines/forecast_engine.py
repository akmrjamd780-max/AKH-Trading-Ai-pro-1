"""Price forecast engine — linear regression + ATR-based projection."""
import numpy as np
import pandas as pd
from typing import Dict, List, Any
from data.fetcher import fetch_candles
import asyncio

async def run_forecast(symbol: str, tf: str, horizon: int = 24) -> Dict[str, Any]:
    try:
        candles = await fetch_candles(symbol, tf, count=200)
    except:
        return {"error": "fetch_failed", "symbol": symbol}
    df = pd.DataFrame(candles)
    if len(df) < 50:
        return {"error": "too_few_candles", "count": len(df)}
    closes = df["close"].values
    # Simple linear regression on log prices
    x = np.arange(len(closes))
    log_prices = np.log(closes)
    slope, intercept = np.polyfit(x, log_prices, 1)
    # ATR-based confidence bands
    atr = pd.DataFrame(df).assign(
        tr=lambda d: np.maximum(d["high"] - d["low"], np.maximum(abs(d["high"] - d["close"].shift()), abs(d["low"] - d["close"].shift())))
    )["tr"].rolling(14).mean().iloc[-1]
    if pd.isna(atr): atr = df["high"].iloc[-1] - df["low"].iloc[-1]
    last_price = closes[-1]
    # Project forward
    future_x = np.arange(len(closes), len(closes) + horizon)
    log_proj = slope * future_x + intercept
    proj = np.exp(log_proj)
    # Confidence bands widen with ATR
    upper = proj + np.linspace(atr, atr * 3, horizon)
    lower = proj - np.linspace(atr, atr * 3, horizon)
    # Direction
    trend = "UP" if slope > 0 else "DOWN"
    confidence = min(90, 50 + abs(slope) * 10000)
    return {
        "symbol": symbol, "tf": tf, "direction": trend,
        "confidence": round(confidence, 1),
        "current": round(last_price, 4),
        "projections": [
            {"time": i+1, "price": round(float(proj[i]), 4), "upper": round(float(upper[i]), 4), "lower": round(float(lower[i]), 4)}
            for i in range(min(horizon, 12))
        ],
        "slope": round(float(slope), 6),
        "atr": round(float(atr), 4),
    }

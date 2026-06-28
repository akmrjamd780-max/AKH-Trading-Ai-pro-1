"""Market sentiment engine — derived from technical indicators."""
import numpy as np
import pandas as pd
from typing import Dict, Any
from data.fetcher import fetch_candles
import asyncio

async def run_sentiment(symbol: str, tf: str) -> Dict[str, Any]:
    try:
        candles = await fetch_candles(symbol, tf, count=100)
    except:
        return {"error": "fetch_failed", "symbol": symbol}
    df = pd.DataFrame(candles)
    if len(df) < 30:
        return {"error": "too_few_candles"}
    closes = df["close"]
    # RSI
    delta = closes.diff()
    gain = delta.where(delta > 0, 0).rolling(14).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(14).mean()
    rsi = 100 - (100 / (1 + gain / loss))
    rsi_val = rsi.iloc[-1] if not pd.isna(rsi.iloc[-1]) else 50
    # MACD
    ema12 = closes.ewm(span=12).mean()
    ema26 = closes.ewm(span=26).mean()
    macd = (ema12 - ema26).iloc[-1]
    # EMA trend
    ema20 = closes.ewm(span=20).mean().iloc[-1]
    ema50 = closes.ewm(span=50).mean().iloc[-1]
    trend_score = 1 if ema20 > ema50 else -1
    # Momentum
    mom = (closes.iloc[-1] - closes.iloc[-10]) / closes.iloc[-10] * 100
    # Composite sentiment: map to 0-100
    rsi_norm = (rsi_val - 50) * 1.2  # -60 to +60
    macd_norm = np.sign(macd) * min(abs(macd) / closes.iloc[-1] * 1000, 30)
    mom_norm = np.sign(mom) * min(abs(mom) * 2, 25)
    total = rsi_norm + macd_norm + mom_norm + trend_score * 15
    bull = max(0, min(100, 50 + total))
    bear = max(0, min(100, 50 - total))
    neutral = max(0, 100 - bull - bear)
    # Adjust so sum = 100
    scale = 100 / (bull + bear + neutral) if (bull + bear + neutral) > 0 else 1
    return {
        "symbol": symbol, "tf": tf,
        "bullish": round(bull * scale, 1),
        "bearish": round(bear * scale, 1),
        "neutral": round(neutral * scale, 1),
        "components": {
            "rsi": round(float(rsi_val), 1),
            "macd": round(float(macd), 4),
            "momentum_10": round(float(mom), 2),
            "ema_trend": "UP" if trend_score > 0 else "DOWN",
        },
    }

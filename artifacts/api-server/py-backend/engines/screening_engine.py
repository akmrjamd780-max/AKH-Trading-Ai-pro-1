"""Market screening engine — multi-criteria screener using pandas."""
import numpy as np
import pandas as pd
from typing import Dict, List, Any
from data.fetcher import fetch_candles
import asyncio

def calc_rsi(prices: pd.Series, period: int = 14) -> float:
    delta = prices.diff()
    gain = delta.where(delta > 0, 0).rolling(period).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
    rs = gain / loss
    rsi = 100 - (100 / (1 + rs))
    return rsi.iloc[-1] if not pd.isna(rsi.iloc[-1]) else 50

def calc_macd(prices: pd.Series) -> Dict[str, float]:
    ema12 = prices.ewm(span=12).mean()
    ema26 = prices.ewm(span=26).mean()
    macd = ema12 - ema26
    signal = macd.ewm(span=9).mean()
    return {"macd": macd.iloc[-1], "signal": signal.iloc[-1], "hist": (macd - signal).iloc[-1]}

def calc_ema_trend(prices: pd.Series) -> str:
    ema20 = prices.ewm(span=20).mean().iloc[-1]
    ema50 = prices.ewm(span=50).mean().iloc[-1]
    return "UP" if ema20 > ema50 else "DOWN"

async def run_screening(symbols: List[str], tf: str, criteria: List[str]) -> Dict[str, Any]:
    results = []
    for symbol in symbols:
        try:
            candles = await fetch_candles(symbol, tf, count=100)
            df = pd.DataFrame(candles)
            if len(df) < 30:
                continue
            closes = df["close"]
            score = 0
            checks = {}
            if "rsi" in criteria:
                rsi = calc_rsi(closes)
                checks["rsi"] = float(round(rsi, 1))
                if rsi < 30: score += 25  # oversold
                elif rsi > 70: score -= 15  # overbought
                else: score += 10
            if "macd" in criteria:
                macd = calc_macd(closes)
                checks["macd"] = float(round(macd["hist"], 4))
                if macd["hist"] > 0: score += 20
                else: score -= 10
            if "trend" in criteria:
                trend = calc_ema_trend(closes)
                checks["trend"] = trend
                if trend == "UP": score += 15
                else: score -= 5
            # Bollinger position
            bb_upper = closes.rolling(20).mean().iloc[-1] + closes.rolling(20).std().iloc[-1] * 2
            bb_lower = closes.rolling(20).mean().iloc[-1] - closes.rolling(20).std().iloc[-1] * 2
            last = closes.iloc[-1]
            if last < bb_lower: score += 20
            elif last > bb_upper: score -= 10
            checks["bb_position"] = float(round((last - bb_lower) / (bb_upper - bb_lower), 3))
            direction = "BUY" if score > 40 else "SELL" if score < -20 else "NEUTRAL"
            results.append({"symbol": symbol, "score": max(0, min(100, score + 50)), "direction": direction, "checks": checks})
        except Exception as e:
            results.append({"symbol": symbol, "score": 0, "direction": "ERROR", "error": str(e)})
    results.sort(key=lambda x: x["score"], reverse=True)
    return {"results": results, "count": len(results), "criteria": criteria}

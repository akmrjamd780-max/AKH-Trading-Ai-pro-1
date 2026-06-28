"""Smart Money Concepts engine — real SMC analysis using pandas."""
import numpy as np
import pandas as pd
from typing import Dict, List, Any
from data.fetcher import fetch_candles
import asyncio

def find_swing_points(df: pd.DataFrame, period: int = 5) -> Dict[str, List[int]]:
    highs = df["high"].rolling(window=period*2+1, center=True).max()
    lows = df["low"].rolling(window=period*2+1, center=True).min()
    swing_highs = (df["high"] == highs) & (df["high"].shift(period) < df["high"]) & (df["high"].shift(-period) < df["high"])
    swing_lows = (df["low"] == lows) & (df["low"].shift(period) > df["low"]) & (df["low"].shift(-period) > df["low"])
    return {"highs": df.index[swing_highs].tolist(), "lows": df.index[swing_lows].tolist()}

def detect_liquidity_sweeps(df: pd.DataFrame, swing_points: Dict[str, List[int]]) -> List[Dict[str, Any]]:
    sweeps = []
    highs = swing_points["highs"]
    lows = swing_points["lows"]
    for i in range(1, len(highs)):
        prev_high = df.loc[highs[i-1], "high"]
        curr_high = df.loc[highs[i], "high"]
        if curr_high > prev_high * 1.001:
            sweeps.append({"type": "liquidity_sweep_high", "price": round(curr_high, 4), "time": int(highs[i])})
    for i in range(1, len(lows)):
        prev_low = df.loc[lows[i-1], "low"]
        curr_low = df.loc[lows[i], "low"]
        if curr_low < prev_low * 0.999:
            sweeps.append({"type": "liquidity_sweep_low", "price": round(curr_low, 4), "time": int(lows[i])})
    return sweeps

def find_order_blocks(df: pd.DataFrame, swing_points: Dict[str, List[int]], direction: str) -> List[Dict[str, Any]]:
    """Find bullish/bearish order blocks (last opposing candle before a strong move)."""
    blocks = []
    if direction == "bullish":
        for sl in swing_points["lows"]:
            idx = df.index.get_loc(sl)
            if idx < 2: continue
            # Look for last bearish candle before the swing low
            for j in range(idx-1, max(0, idx-5), -1):
                candle = df.iloc[j]
                next_candle = df.iloc[j+1]
                if candle["close"] < candle["open"] and next_candle["close"] > next_candle["open"] * 1.005:
                    blocks.append({"type": "bullish_ob", "top": round(candle["high"], 4), "bottom": round(candle["low"], 4), "time": int(df.index[j])})
                    break
    else:
        for sh in swing_points["highs"]:
            idx = df.index.get_loc(sh)
            if idx < 2: continue
            for j in range(idx-1, max(0, idx-5), -1):
                candle = df.iloc[j]
                next_candle = df.iloc[j+1]
                if candle["close"] > candle["open"] and next_candle["close"] < next_candle["open"] * 0.995:
                    blocks.append({"type": "bearish_ob", "top": round(candle["high"], 4), "bottom": round(candle["low"], 4), "time": int(df.index[j])})
                    break
    return blocks

async def analyze_smc(symbol: str, tf: str) -> Dict[str, Any]:
    try:
        candles = await fetch_candles(symbol, tf)
    except:
        return {"error": "fetch_failed", "symbol": symbol, "tf": tf}
    df = pd.DataFrame(candles)
    if len(df) < 50:
        return {"error": "too_few_candles", "count": len(df)}
    swings = find_swing_points(df)
    sweeps = detect_liquidity_sweeps(df, swings)
    bullish_obs = find_order_blocks(df, swings, "bullish")
    bearish_obs = find_order_blocks(df, swings, "bearish")
    last = df.iloc[-1]
    price = last["close"]
    # Determine bias
    ema20 = df["close"].ewm(span=20).mean().iloc[-1]
    ema50 = df["close"].ewm(span=50).mean().iloc[-1]
    trend = "BULLISH" if ema20 > ema50 else "BEARISH"
    # Recent sweep bias
    recent_sweeps = [s for s in sweeps if s["time"] > df.index[-20]]
    if recent_sweeps:
        last_sweep = recent_sweeps[-1]
        if last_sweep["type"] == "liquidity_sweep_low":
            direction = "BUY"
            entry = round(price, 4)
            sl = round(df["low"].iloc[-20:].min() * 0.998, 4)
            tp1 = round(price + (price - sl) * 1.5, 4)
            tp2 = round(price + (price - sl) * 2.5, 4)
            tp3 = round(price + (price - sl) * 3.5, 4)
        else:
            direction = "SELL"
            entry = round(price, 4)
            sl = round(df["high"].iloc[-20:].max() * 1.002, 4)
            tp1 = round(price - (sl - price) * 1.5, 4)
            tp2 = round(price - (sl - price) * 2.5, 4)
            tp3 = round(price - (sl - price) * 3.5, 4)
    else:
        direction = "NEUTRAL"
        entry = sl = tp1 = tp2 = tp3 = round(price, 4)
    rr = round(abs((tp1 - entry) / (entry - sl)), 2) if entry != sl else 0
    confidence = min(85, 40 + len(sweeps) * 5 + len(bullish_obs + bearish_obs) * 3)
    return {
        "symbol": symbol, "tf": tf, "direction": direction,
        "confidence": confidence, "entry": entry, "sl": sl,
        "tp1": tp1, "tp2": tp2, "tp3": tp3, "rr": rr,
        "reasons": [
            f"Swing highs: {len(swings['highs'])}, Swing lows: {len(swings['lows'])}",
            f"Liquidity sweeps: {len(sweeps)}",
            f"Order blocks: Bullish {len(bullish_obs)}, Bearish {len(bearish_obs)}",
            f"EMA trend: {trend}",
        ],
        "details": {"swings": swings, "sweeps": sweeps[-5:], "bullish_obs": bullish_obs[-3:], "bearish_obs": bearish_obs[-3:]},
    }

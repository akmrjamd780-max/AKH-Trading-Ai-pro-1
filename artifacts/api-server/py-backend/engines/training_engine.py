"""Training engine — technical indicator classification model simulation."""
import numpy as np
import pandas as pd
from typing import Dict, Any, List
from data.fetcher import fetch_candles
import asyncio

def build_features(df: pd.DataFrame) -> pd.DataFrame:
    """Build technical features for classification."""
    f = pd.DataFrame(index=df.index)
    closes = df["close"]
    # Returns
    f["r1"] = closes.pct_change(1)
    f["r5"] = closes.pct_change(5)
    f["r10"] = closes.pct_change(10)
    # EMA distances
    ema10 = closes.ewm(span=10).mean()
    ema20 = closes.ewm(span=20).mean()
    ema50 = closes.ewm(span=50).mean()
    f["dist_ema10"] = (closes - ema10) / ema10
    f["dist_ema20"] = (closes - ema20) / ema20
    f["dist_ema50"] = (closes - ema50) / ema50
    # RSI
    delta = closes.diff()
    gain = delta.where(delta > 0, 0).rolling(14).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(14).mean()
    f["rsi"] = 100 - (100 / (1 + gain / loss))
    # ATR ratio
    tr = pd.concat([
        df["high"] - df["low"],
        abs(df["high"] - closes.shift()),
        abs(df["low"] - closes.shift())
    ], axis=1).max(axis=1)
    atr = tr.rolling(14).mean()
    f["atr_ratio"] = atr / closes
    # Volume ratio
    f["vol_ratio"] = df["volume"] / df["volume"].rolling(20).mean()
    return f.dropna()

async def run_training(symbol: str, tf: str) -> Dict[str, Any]:
    try:
        candles = await fetch_candles(symbol, tf, count=300)
    except:
        return {"error": "fetch_failed", "symbol": symbol}
    df = pd.DataFrame(candles)
    if len(df) < 100:
        return {"error": "too_few_candles", "count": len(df)}
    features = build_features(df)
    closes = df["close"]
    # Labels: 1 if next 5 candles up, -1 if down, 0 if neutral
    future_return = closes.shift(-5) / closes - 1
    labels = pd.Series(0, index=features.index)
    labels[future_return > 0.005] = 1
    labels[future_return < -0.005] = -1
    # Simple rule-based classifier (simulating model training)
    predictions = []
    correct = 0
    total = 0
    for i in range(50, len(features)):
        row = features.iloc[i]
        # Classification rule
        pred = 0
        if row["dist_ema10"] > 0 and row["rsi"] < 70 and row["r5"] > -0.02:
            pred = 1
        elif row["dist_ema10"] < 0 and row["rsi"] > 30 and row["r5"] < 0.02:
            pred = -1
        actual = labels.iloc[i]
        if actual != 0:
            predictions.append({"idx": i, "pred": pred, "actual": actual, "correct": pred == actual})
            if pred == actual:
                correct += 1
            total += 1
    accuracy = correct / total if total > 0 else 0
    return {
        "symbol": symbol, "tf": tf,
        "samples": len(features), "train_size": total,
        "accuracy": round(accuracy, 3),
        "model": "rule_based_classifier",
        "features": ["r1", "r5", "r10", "dist_ema10", "dist_ema20", "dist_ema50", "rsi", "atr_ratio", "vol_ratio"],
        "last_predictions": predictions[-10:],
        "status": "trained",
    }

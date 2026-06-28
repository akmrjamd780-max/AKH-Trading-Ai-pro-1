"""
Sahm Python Backend — Real Quant Engines
FastAPI server hosting Backtrader, FinRL-style, Freqtrade-style engines.
"""
import asyncio
import json
import os
from contextlib import asynccontextmanager
from typing import Any, List, Dict
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from engines.backtrader_engine import run_backtest
from engines.smc_engine import analyze_smc
from engines.screening_engine import run_screening
from engines.forecast_engine import run_forecast
from engines.sentiment_engine import run_sentiment
from engines.training_engine import run_training
from data.fetcher import fetch_candles, fetch_quote

# ── Config ───────────────────────────────────────────────────────────────────
PORT = int(os.environ.get("PY_PORT", "8082"))

# ── Models ────────────────────────────────────────────────────────────────────
class Candle(BaseModel):
    time: int
    open: float
    high: float
    low: float
    close: float
    volume: float

class BacktestRequest(BaseModel):
    symbol: str
    tf: str = "H1"
    mode: str = "scalp"
    strategy: str = "smc"

class BacktestResult(BaseModel):
    trades: List[Dict[str, Any]]
    equity_curve: List[Dict[str, float]]
    metrics: Dict[str, Any]

class EngineSignal(BaseModel):
    symbol: str
    tf: str
    direction: str
    confidence: float
    entry: float
    sl: float
    tp1: float
    tp2: float
    tp3: float
    reasons: List[str]

class ScreeningRequest(BaseModel):
    symbols: List[str]
    tf: str = "H1"
    criteria: List[str] = ["rsi", "macd", "trend"]

class ForecastRequest(BaseModel):
    symbol: str
    tf: str = "H1"
    horizon: int = 24  # candles ahead

# ── App ───────────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Sahm Python Backend starting...")
    yield
    print("Sahm Python Backend shutting down...")

app = FastAPI(title="Sahm Quant Backend", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Health ──────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"ok": True, "service": "sahm-py-backend"}

# ── Candles (proxy + enrichment) ──────────────────────────────────────────────
@app.get("/candles")
async def get_candles(symbol: str = Query(...), tf: str = Query("H1"), count: int = Query(300)):
    try:
        candles = await fetch_candles(symbol, tf, count)
        return {"symbol": symbol, "tf": tf, "source": "python-backend", "candles": candles}
    except Exception as e:
        return {"error": str(e)}

# ── Quote ─────────────────────────────────────────────────────────────────────
@app.get("/quote")
async def get_quote(symbol: str = Query(...)):
    try:
        q = await fetch_quote(symbol)
        return {"symbol": symbol, "source": "python-backend", **q}
    except Exception as e:
        return {"error": str(e)}

# ── Backtest ────────────────────────────────────────────────────────────────
@app.post("/backtest", response_model=BacktestResult)
async def backtest(req: BacktestRequest):
    result = await run_backtest(req.symbol, req.tf, req.mode, req.strategy)
    return result

# ── Engines (SMC, Harmonic, Wyckoff, ICT, FinRL, Freqtrade, ORB) ────────────
@app.get("/engines/{engine_id}")
async def get_engine(engine_id: str, symbol: str = Query(...), tf: str = Query("H1")):
    if engine_id == "smc":
        return await analyze_smc(symbol, tf)
    elif engine_id == "forecast":
        return await run_forecast(symbol, tf)
    elif engine_id == "sentiment":
        return await run_sentiment(symbol, tf)
    elif engine_id == "training":
        return await run_training(symbol, tf)
    return {"error": "unknown_engine", "id": engine_id}

@app.get("/engines")
async def list_engines(symbol: str = Query("XAUUSD"), tf: str = Query("H1")):
    engines = [
        {"id": "smc", "name": "Smart Money Concepts", "signal": await analyze_smc(symbol, tf)},
        {"id": "forecast", "name": "Price Forecast", "signal": await run_forecast(symbol, tf)},
        {"id": "sentiment", "name": "Market Sentiment", "signal": await run_sentiment(symbol, tf)},
    ]
    return {"symbol": symbol, "tf": tf, "engines": engines}

# ── Screening ───────────────────────────────────────────────────────────────
@app.post("/screening")
async def screening(req: ScreeningRequest):
    result = await run_screening(req.symbols, req.tf, req.criteria)
    return result

# ── Batch quotes ────────────────────────────────────────────────────────────
@app.get("/quotes")
async def batch_quotes(symbols: str = Query(...)):
    syms = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    results = {}
    for sym in syms:
        try:
            results[sym] = await fetch_quote(sym)
        except Exception as e:
            results[sym] = {"error": str(e)}
    return results

# ── Run ─────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=PORT, reload=False)

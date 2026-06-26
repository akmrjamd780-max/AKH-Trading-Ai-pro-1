import { Router, type IRouter, type Request, type Response } from "express";
import { AnalysisOrchestrator } from "../analytics/orchestrator";
import type { Candle } from "../analytics/orchestrator";

const router: IRouter = Router();

// POST /api/analyze
// Body: { symbol: string, tf: string, mode: "scalp" | "swing", candles: Candle[] }
router.post("/analyze", async (req: Request, res: Response) => {
  const body = req.body as {
    symbol?: string;
    tf?: string;
    mode?: "scalp" | "swing";
    candles?: Candle[];
  };

  const symbol = String(body.symbol ?? "XAUUSD").toUpperCase().trim();
  const tf = String(body.tf ?? "H1").toUpperCase().trim();
  const mode = body.mode === "swing" ? "swing" : "scalp";
  const candles = Array.isArray(body.candles) ? body.candles : [];

  if (candles.length < 20) {
    res.status(400).json({ error: "insufficient_candles", message: "Need at least 20 candles" });
    return;
  }

  try {
    const orchestrator = new AnalysisOrchestrator(symbol, tf, mode, candles);
    const result = await orchestrator.run();
    res.json(result);
  } catch (e) {
    req.log.error({ err: e }, "analyze_error");
    res.status(500).json({ error: "analysis_failed", message: String(e) });
  }
});

// GET /api/analyze?symbol=XAUUSD&tf=H1&mode=scalp
// Fetches candles from marketdata then runs analysis
router.get("/analyze", async (req: Request, res: Response) => {
  const symbol = String(req.query["symbol"] ?? "XAUUSD").toUpperCase().trim();
  const tf = String(req.query["tf"] ?? "H1").toUpperCase().trim();
  const mode = req.query["mode"] === "swing" ? "swing" : "scalp";

  // Fetch candles from internal marketdata
  try {
    const baseUrl = `http://localhost:${process.env.PORT ?? 8080}`;
    const r = await fetch(`${baseUrl}/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(tf)}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) {
      res.status(502).json({ error: "candles_fetch_failed", status: r.status });
      return;
    }
    const data = await r.json() as { candles: Candle[] };
    if (!data.candles || data.candles.length < 20) {
      res.status(400).json({ error: "insufficient_candles", count: data.candles?.length });
      return;
    }
    const orchestrator = new AnalysisOrchestrator(symbol, tf, mode, data.candles);
    const result = await orchestrator.run();
    res.json(result);
  } catch (e) {
    req.log.error({ err: e }, "analyze_get_error");
    res.status(500).json({ error: "analysis_failed", message: String(e) });
  }
});

export default router;

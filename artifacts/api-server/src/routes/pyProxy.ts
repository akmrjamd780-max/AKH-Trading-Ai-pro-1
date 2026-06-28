/**
 * ── PYTHON PROXY ROUTE ──
 * Forwards /api/py/* requests to the Python backend running on localhost:8082.
 * This bridges the Node.js API gateway to the Python quant engines.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import http from "http";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const PYTHON_PORT = 8082;
const PYTHON_HOST = "localhost";

async function proxyToPython(req: Request, res: Response) {
  const targetPath = req.path.replace(/^\/api\/py/, "");
  const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const options = {
    hostname: PYTHON_HOST,
    port: PYTHON_PORT,
    path: targetPath + query,
    method: req.method,
    headers: {
      ...req.headers,
      host: `${PYTHON_HOST}:${PYTHON_PORT}`,
    },
    timeout: 30000,
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.status(proxyRes.statusCode ?? 500);
    for (const [key, val] of Object.entries(proxyRes.headers)) {
      if (val) res.setHeader(key, val);
    }
    proxyRes.pipe(res);
  });

  proxyReq.on("error", (err) => {
    logger.error({ err }, "python_proxy_error");
    res.status(502).json({ error: "python_backend_unavailable", detail: String(err) });
  });

  proxyReq.on("timeout", () => {
    proxyReq.destroy();
    res.status(504).json({ error: "python_timeout" });
  });

  if (req.body && Object.keys(req.body).length > 0) {
    proxyReq.write(JSON.stringify(req.body));
  }
  proxyReq.end();
}

router.use("/py", (req: Request, res: Response) => {
  proxyToPython(req, res).catch((err) => {
    logger.error({ err }, "python_proxy_unhandled");
    res.status(502).json({ error: "proxy_failed", detail: String(err) });
  });
});

export default router;

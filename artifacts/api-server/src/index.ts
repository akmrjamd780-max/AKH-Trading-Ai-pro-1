import { createServer } from "http";
import app from "./app";
import { attachWebSocket, getClientCount } from "./ws/priceStream";
import { logger } from "./lib/logger";
import { startPythonBackend } from "./pyLauncher";

// ── Start Python quant backend (port 8082) ──
startPythonBackend();

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Create HTTP server from Express app, then attach WebSocket on same port
const server = createServer(app);
attachWebSocket(server);

server.listen(port, () => {
  logger.info({ port, wsClients: getClientCount() }, "Server listening");
});

server.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});

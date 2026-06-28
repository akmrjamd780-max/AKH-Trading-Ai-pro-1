/**
 * ── PYTHON BACKEND LAUNCHER ──
 * Spawns the Python FastAPI backend as a child process.
 * Used in development to auto-start the Python quant engines.
 */

import { spawn, type ChildProcess } from "child_process";
import { logger } from "./lib/logger";

let pyProcess: ChildProcess | null = null;

export function startPythonBackend(): ChildProcess | null {
  if (pyProcess) return pyProcess;

  logger.info("Starting Python backend on port 8082...");

  const pythonPath = "/home/runner/workspace/.pythonlibs/bin/python3";
  const backendDir = "/home/runner/workspace/artifacts/api-server/py-backend";
  pyProcess = spawn(
    pythonPath,
    ["-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8082", "--reload"],
    {
      cwd: backendDir,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PYTHONUNBUFFERED: "1",
        PYTHONPATH: `${process.env.PYTHONPATH ?? ""}:${backendDir}`.replace(/^:/, ""),
      },
    }
  );

  pyProcess.stdout?.on("data", (data) => {
    logger.info({ msg: data.toString().trim() }, "py_stdout");
  });

  pyProcess.stderr?.on("data", (data) => {
    logger.warn({ msg: data.toString().trim() }, "py_stderr");
  });

  pyProcess.on("exit", (code) => {
    logger.info({ code }, "py_backend_exited");
    pyProcess = null;
  });

  pyProcess.on("error", (err) => {
    logger.error({ err }, "py_backend_spawn_error");
    pyProcess = null;
  });

  return pyProcess;
}

export function stopPythonBackend(): void {
  if (pyProcess) {
    pyProcess.kill("SIGTERM");
    pyProcess = null;
  }
}

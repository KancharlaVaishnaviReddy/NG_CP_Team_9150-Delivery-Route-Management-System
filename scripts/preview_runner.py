#!/usr/bin/env python3
"""Run the Spring Boot API and Vite frontend together for local preview."""
from __future__ import annotations

import os
import signal
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
ENV = os.environ.copy()
ENV.setdefault("APP_DATABASE_URL", "jdbc:sqlite:/tmp/routely-preview.db")
ENV.setdefault("JWT_SECRET", "routely-local-preview-only-change-before-deployment-2026")
ENV.setdefault("COOKIE_SECURE", "true")
ENV.setdefault("COOKIE_SAMESITE", "none")
ENV.setdefault("CORS_ORIGINS", "http://localhost:3000")
ENV.setdefault("SEED_ADMIN_EMAIL", "admin@routely.local")
ENV.setdefault("SEED_ADMIN_PASSWORD", "RoutelyPreview-ChangeMe-2026")
ENV.setdefault("SEED_DEMO_DATA", "true")
ENV.setdefault("SERVER_PORT", "8000")

processes: list[subprocess.Popen] = []


def stop(_signum: int, _frame: object) -> None:
    for process in processes:
        if process.poll() is None:
            process.terminate()
    deadline = time.monotonic() + 10
    for process in processes:
        if process.poll() is None:
            try:
                process.wait(timeout=max(0.1, deadline - time.monotonic()))
            except subprocess.TimeoutExpired:
                process.kill()
    raise SystemExit(0)


signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)

api = subprocess.Popen([str(BACKEND / "mvnw"), "-q", "spring-boot:run"], cwd=BACKEND, env=ENV)
processes.append(api)
web = subprocess.Popen(
    ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "3000", "--strictPort"],
    cwd=ROOT / "frontend",
    env=ENV,
)
processes.append(web)
print("Routely Preview services started (Spring Boot :8000, Vite :3000).", flush=True)
while True:
    for process in processes:
        code = process.poll()
        if code is not None:
            print(f"Preview child process exited with code {code}; stopping the other service.", flush=True)
            stop(signal.SIGTERM, None)
    time.sleep(1)

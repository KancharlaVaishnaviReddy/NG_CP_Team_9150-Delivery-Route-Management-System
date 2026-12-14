#!/usr/bin/env python3
"""Create a clean source ZIP without credentials, data, or build caches."""
from __future__ import annotations

import os
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT.parent / "routely-delivery-route-management-system.zip"
OUT = Path(sys.argv[1]).expanduser().resolve() if len(sys.argv) > 1 else DEFAULT_OUT.resolve()

EXCLUDED_DIRS = {
    ".git", ".venv", "venv", "node_modules", "dist", "build", "__pycache__",
    ".pytest_cache", ".mypy_cache", ".ruff_cache", "coverage", "htmlcov", "storage",
    "uploads", "target", ".next", ".vite", ".turbo",
}
EXCLUDED_NAMES = {".env", ".DS_Store", ".coverage"}
EXCLUDED_SUFFIXES = {".pyc", ".pyo", ".log", ".sqlite", ".sqlite3", ".db", ".zip"}

OUT.parent.mkdir(parents=True, exist_ok=True)
if OUT == ROOT or ROOT in OUT.parents:
    raise SystemExit("Output ZIP must be outside the project directory.")

with zipfile.ZipFile(OUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=8) as archive:
    for current, dirs, files in os.walk(ROOT):
        current_path = Path(current)
        dirs[:] = sorted(name for name in dirs if name not in EXCLUDED_DIRS and not name.startswith(".cache"))
        for name in sorted(files):
            path = current_path / name
            if name in EXCLUDED_NAMES or name.endswith(tuple(EXCLUDED_SUFFIXES)):
                continue
            if name.startswith(".env.") and name != ".env.example":
                continue
            if path.resolve() == OUT:
                continue
            archive.write(path, path.relative_to(ROOT.parent))

print(f"Created {OUT} ({OUT.stat().st_size:,} bytes)")

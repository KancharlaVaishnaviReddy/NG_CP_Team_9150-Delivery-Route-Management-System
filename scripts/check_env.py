#!/usr/bin/env python3
"""Fail early when local Compose credentials are still example values."""
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
env_path = root / ".env"
if not env_path.exists():
    print("Missing .env. Copy .env.example to .env first.", file=sys.stderr)
    raise SystemExit(1)

values: dict[str, str] = {}
for raw_line in env_path.read_text().splitlines():
    line = raw_line.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    key, value = line.split("=", 1)
    values[key.strip()] = value.strip().strip('"\'')

errors = []
for key in ("POSTGRES_PASSWORD", "JWT_SECRET", "SEED_ADMIN_PASSWORD"):
    value = values.get(key, "")
    if not value or value.lower().startswith(("changeme", "replace", "example", "your-")):
        errors.append(f"{key} must be changed from the example value")
if len(values.get("JWT_SECRET", "")) < 32:
    errors.append("JWT_SECRET must contain at least 32 characters")
if len(values.get("SEED_ADMIN_PASSWORD", "")) < 12:
    errors.append("SEED_ADMIN_PASSWORD must contain at least 12 characters")
if errors:
    print("Unsafe or incomplete local configuration:", file=sys.stderr)
    for error in errors:
        print(f"- {error}", file=sys.stderr)
    raise SystemExit(1)
print("Required local secrets are configured.")

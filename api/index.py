"""Unified Vercel Python entrypoint serving static assets and backend REST API."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend import db  # noqa: E402
from backend.server import WeatherAppHandler  # noqa: E402

_DB_READY = False


def _ensure_db() -> None:
    global _DB_READY
    if not _DB_READY:
        db.init_db()
        _DB_READY = True


class handler(WeatherAppHandler):
    """Vercel HTTP handler delegating to WeatherAppHandler."""

    def do_GET(self) -> None:  # noqa: N802
        if self.path.startswith("/api/"):
            _ensure_db()
        super().do_GET()

    def do_POST(self) -> None:  # noqa: N802
        _ensure_db()
        super().do_POST()

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

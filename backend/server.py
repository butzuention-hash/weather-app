"""Threaded HTTP server providing REST API endpoints and static frontend hosting."""

from __future__ import annotations

import json
import os
import sys
import urllib.parse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

# Ensure package root is importable when run as `python backend/server.py`
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend import db, ingest  # noqa: E402

BLOCKED_PREFIXES = ("/backend/", "/.git/", "/__pycache__/")


class WeatherAppHandler(SimpleHTTPRequestHandler):
    """Serve frontend static assets and JSON backend API endpoints."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        print(f"[HTTP] {self.address_string()} - {format % args}")

    def _send_json(self, payload: Any, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw.strip() else {}

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if any(path.startswith(prefix) for prefix in BLOCKED_PREFIXES) or path.endswith(".db"):
            self._send_json({"error": "Access denied"}, status=HTTPStatus.FORBIDDEN)
            return

        if path == "/api/health":
            self._send_json({"status": "ok", "db_stats": db.get_db_stats()})
            return

        if path == "/api/dashboard":
            self._handle_dashboard(query)
            return

        if path == "/api/locations":
            self._send_json({"locations": db.list_locations_with_latest()})
            return

        if path == "/api/logs":
            self._send_json(
                {
                    "logs": db.get_recent_logs(20),
                    "db_stats": db.get_db_stats(),
                }
            )
            return

        if path == "/api/search":
            q = (query.get("q") or [""])[0].strip()
            if not q:
                self._send_json({"results": []})
                return
            try:
                results = ingest.search_cities(q)
                self._send_json({"results": results})
            except Exception as exc:
                self._send_json(
                    {"error": f"도시 검색 실패: {exc}"},
                    status=HTTPStatus.BAD_GATEWAY,
                )
            return

        if path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/api/ingest":
            self._send_json({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)
            return

        try:
            body = self._read_json_body()
            if "lat" in body and "lon" in body:
                lat = float(body["lat"])
                lon = float(body["lon"])
                payload = ingest.ingest_location(
                    lat,
                    lon,
                    trigger_type="manual_refresh",
                    overrides={
                        "name": body.get("name"),
                        "meta": body.get("meta"),
                        "source": body.get("source"),
                    },
                )
                ingest.export_static_snapshot()
                self._send_json(payload)
            else:
                stats = ingest.refresh_all_tracked(trigger_type="manual_batch")
                self._send_json(
                    {
                        "status": "ok",
                        "db_stats": stats,
                        "locations": db.list_locations_with_latest(),
                        "recent_logs": db.get_recent_logs(12),
                    }
                )
        except Exception as exc:
            self._send_json(
                {"error": f"데이터 적재 실패: {exc}"},
                status=HTTPStatus.INTERNAL_SERVER_ERROR,
            )

    def _handle_dashboard(self, query: dict[str, list[str]]) -> None:
        try:
            lat = float((query.get("lat") or ["37.5665"])[0])
            lon = float((query.get("lon") or ["126.9780"])[0])
        except ValueError:
            self._send_json(
                {"error": "유효하지 않은 위도/경도 파라미터입니다."},
                status=HTTPStatus.BAD_REQUEST,
            )
            return

        force_refresh = (query.get("refresh") or ["0"])[0] == "1"
        overrides: dict[str, Any] = {}
        for key in ("name", "meta", "source", "country_code"):
            val = (query.get(key) or [""])[0].strip()
            if val:
                overrides[key] = val

        try:
            payload = ingest.get_or_ingest_dashboard(
                lat, lon, force_refresh=force_refresh, overrides=overrides or None
            )
            if not payload["cache_hit"]:
                ingest.export_static_snapshot()
            self._send_json(payload)
        except Exception as exc:
            self._send_json(
                {"error": f"대시보드 데이터 조회 실패: {exc}"},
                status=HTTPStatus.INTERNAL_SERVER_ERROR,
            )


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    db.init_db()
    print("[Backend] SQLite initialized. Checking seed data...")
    ingest.seed_default_locations()
    ingest.start_background_scheduler()
    server = ThreadingHTTPServer(("127.0.0.1", port), WeatherAppHandler)
    print(f"[Backend] SkyPulse server running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[Backend] Shutting down...")
        server.server_close()


if __name__ == "__main__":
    main()

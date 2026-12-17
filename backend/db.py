"""SQLite persistence layer for weather, air quality, and official briefing data."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
IS_VERCEL = bool(os.environ.get("VERCEL"))
DB_PATH = Path("/tmp/weather_hub.db") if IS_VERCEL else (DATA_DIR / "weather_hub.db")

_DB_LOCK = threading.RLock()


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def make_coord_key(lat: float, lon: float) -> str:
    """Normalize coordinates to 2 decimals (~1.1 km) to deduplicate GPS jitter."""
    return f"{round(float(lat), 2):.2f},{round(float(lon), 2):.2f}"


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    """Create database tables and indexes if they do not exist."""
    with _DB_LOCK, _connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                coord_key TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                meta TEXT NOT NULL DEFAULT '',
                country_code TEXT NOT NULL DEFAULT 'KR',
                lat REAL NOT NULL,
                lon REAL NOT NULL,
                source TEXT NOT NULL DEFAULT 'GPS',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS weather_snapshots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                location_id INTEGER NOT NULL,
                fetched_at TEXT NOT NULL,
                temp_c REAL,
                apparent_c REAL,
                humidity REAL,
                wind_speed REAL,
                wind_dir REAL,
                pressure REAL,
                cloud_cover REAL,
                precipitation REAL,
                weather_code INTEGER,
                is_day INTEGER,
                pm10 REAL,
                pm2_5 REAL,
                us_aqi INTEGER,
                european_aqi INTEGER,
                ozone REAL,
                payload_json TEXT NOT NULL,
                FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_snapshots_loc_time
                ON weather_snapshots(location_id, fetched_at DESC);

            CREATE TABLE IF NOT EXISTS global_briefings (
                briefing_key TEXT PRIMARY KEY,
                fetched_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS location_earthquakes (
                location_id INTEGER PRIMARY KEY,
                fetched_at TEXT NOT NULL,
                radius_km INTEGER NOT NULL,
                payload_json TEXT NOT NULL,
                FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS ingestion_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                run_at TEXT NOT NULL,
                trigger_type TEXT NOT NULL,
                source_name TEXT NOT NULL,
                status TEXT NOT NULL,
                records_saved INTEGER NOT NULL DEFAULT 0,
                detail TEXT NOT NULL DEFAULT ''
            );
            """
        )


def upsert_location(
    lat: float,
    lon: float,
    name: str,
    meta: str,
    country_code: str,
    source: str,
) -> dict[str, Any]:
    """Insert or update a tracked location and return its row dictionary."""
    now = utc_now_iso()
    coord_key = make_coord_key(lat, lon)
    with _DB_LOCK, _connect() as conn:
        existing = conn.execute(
            "SELECT * FROM locations WHERE coord_key = ?", (coord_key,)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE locations
                SET name = ?, meta = ?, country_code = ?, lat = ?, lon = ?, source = ?, updated_at = ?
                WHERE id = ?
                """,
                (name, meta, country_code, lat, lon, source, now, existing["id"]),
            )
            row = conn.execute(
                "SELECT * FROM locations WHERE id = ?", (existing["id"],)
            ).fetchone()
        else:
            cur = conn.execute(
                """
                INSERT INTO locations (coord_key, name, meta, country_code, lat, lon, source, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (coord_key, name, meta, country_code, lat, lon, source, now, now),
            )
            row = conn.execute(
                "SELECT * FROM locations WHERE id = ?", (cur.lastrowid,)
            ).fetchone()
        return dict(row)


def find_location_by_coords(lat: float, lon: float) -> dict[str, Any] | None:
    """Return a stored location matching normalized coordinates, if present."""
    coord_key = make_coord_key(lat, lon)
    with _DB_LOCK, _connect() as conn:
        row = conn.execute(
            "SELECT * FROM locations WHERE coord_key = ?", (coord_key,)
        ).fetchone()
        return dict(row) if row else None


def save_snapshot(
    location_id: int, weather: dict[str, Any], air_quality: dict[str, Any]
) -> int:
    """Persist a combined weather + air-quality snapshot to SQLite."""
    now = utc_now_iso()
    cur_w = weather.get("current", {})
    cur_a = air_quality.get("current", {})
    payload = json.dumps(
        {"weather": weather, "air_quality": air_quality}, ensure_ascii=False
    )
    with _DB_LOCK, _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO weather_snapshots (
                location_id, fetched_at, temp_c, apparent_c, humidity,
                wind_speed, wind_dir, pressure, cloud_cover, precipitation,
                weather_code, is_day, pm10, pm2_5, us_aqi, european_aqi, ozone, payload_json
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                location_id,
                now,
                cur_w.get("temperature_2m"),
                cur_w.get("apparent_temperature"),
                cur_w.get("relative_humidity_2m"),
                cur_w.get("wind_speed_10m"),
                cur_w.get("wind_direction_10m"),
                cur_w.get("surface_pressure"),
                cur_w.get("cloud_cover"),
                cur_w.get("precipitation"),
                cur_w.get("weather_code"),
                cur_w.get("is_day"),
                cur_a.get("pm10"),
                cur_a.get("pm2_5"),
                cur_a.get("us_aqi"),
                cur_a.get("european_aqi"),
                cur_a.get("ozone"),
                payload,
            ),
        )
        return int(cur.lastrowid)


def get_latest_snapshot(location_id: int) -> dict[str, Any] | None:
    """Fetch the most recent snapshot for a location."""
    with _DB_LOCK, _connect() as conn:
        row = conn.execute(
            """
            SELECT * FROM weather_snapshots
            WHERE location_id = ?
            ORDER BY id DESC
            LIMIT 1
            """,
            (location_id,),
        ).fetchone()
        if not row:
            return None
        data = dict(row)
        data["payload"] = json.loads(data.pop("payload_json"))
        return data


def get_location_history(location_id: int, limit: int = 12) -> list[dict[str, Any]]:
    """Return recent stored snapshot summaries for trend/history display."""
    with _DB_LOCK, _connect() as conn:
        rows = conn.execute(
            """
            SELECT id, fetched_at, temp_c, apparent_c, humidity, wind_speed,
                   weather_code, pm10, pm2_5, us_aqi
            FROM weather_snapshots
            WHERE location_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (location_id, limit),
        ).fetchall()
        return [dict(r) for r in rows]


def list_locations_with_latest() -> list[dict[str, Any]]:
    """List all tracked locations along with their latest stored metrics."""
    with _DB_LOCK, _connect() as conn:
        rows = conn.execute(
            """
            SELECT
                l.id, l.name, l.meta, l.country_code, l.lat, l.lon, l.source, l.updated_at,
                s.temp_c, s.weather_code, s.is_day, s.pm2_5, s.us_aqi, s.fetched_at AS last_snapshot_at,
                (SELECT COUNT(*) FROM weather_snapshots ws WHERE ws.location_id = l.id) AS snapshot_count
            FROM locations l
            LEFT JOIN weather_snapshots s
                ON s.id = (
                    SELECT id FROM weather_snapshots
                    WHERE location_id = l.id
                    ORDER BY id DESC
                    LIMIT 1
                )
            ORDER BY l.updated_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def save_briefing(briefing_key: str, payload: Any) -> None:
    """Upsert a global official briefing dataset."""
    now = utc_now_iso()
    raw = json.dumps(payload, ensure_ascii=False)
    with _DB_LOCK, _connect() as conn:
        conn.execute(
            """
            INSERT INTO global_briefings (briefing_key, fetched_at, payload_json)
            VALUES (?, ?, ?)
            ON CONFLICT(briefing_key) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                payload_json = excluded.payload_json
            """,
            (briefing_key, now, raw),
        )


def get_briefing(briefing_key: str) -> dict[str, Any] | None:
    """Read a global briefing entry from SQLite."""
    with _DB_LOCK, _connect() as conn:
        row = conn.execute(
            "SELECT * FROM global_briefings WHERE briefing_key = ?",
            (briefing_key,),
        ).fetchone()
        if not row:
            return None
        return {
            "briefing_key": row["briefing_key"],
            "fetched_at": row["fetched_at"],
            "data": json.loads(row["payload_json"]),
        }


def save_location_quakes(location_id: int, radius_km: int, payload: Any) -> None:
    """Store nearby USGS earthquake feed for a location."""
    now = utc_now_iso()
    raw = json.dumps(payload, ensure_ascii=False)
    with _DB_LOCK, _connect() as conn:
        conn.execute(
            """
            INSERT INTO location_earthquakes (location_id, fetched_at, radius_km, payload_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(location_id) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                radius_km = excluded.radius_km,
                payload_json = excluded.payload_json
            """,
            (location_id, now, radius_km, raw),
        )


def get_location_quakes(location_id: int) -> dict[str, Any] | None:
    """Retrieve stored nearby earthquake records for a location."""
    with _DB_LOCK, _connect() as conn:
        row = conn.execute(
            "SELECT * FROM location_earthquakes WHERE location_id = ?",
            (location_id,),
        ).fetchone()
        if not row:
            return None
        return {
            "fetched_at": row["fetched_at"],
            "radius_km": row["radius_km"],
            "events": json.loads(row["payload_json"]),
        }


def log_ingestion(
    trigger_type: str,
    source_name: str,
    status: str,
    records_saved: int,
    detail: str = "",
) -> None:
    """Append an ingestion audit log entry."""
    now = utc_now_iso()
    with _DB_LOCK, _connect() as conn:
        conn.execute(
            """
            INSERT INTO ingestion_logs (run_at, trigger_type, source_name, status, records_saved, detail)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (now, trigger_type, source_name, status, records_saved, detail),
        )


def get_recent_logs(limit: int = 15) -> list[dict[str, Any]]:
    """Return recent ingestion audit logs."""
    with _DB_LOCK, _connect() as conn:
        rows = conn.execute(
            """
            SELECT id, run_at, trigger_type, source_name, status, records_saved, detail
            FROM ingestion_logs
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_db_stats() -> dict[str, Any]:
    """Summarize stored database counts and last ingestion timestamp."""
    with _DB_LOCK, _connect() as conn:
        loc_count = conn.execute("SELECT COUNT(*) FROM locations").fetchone()[0]
        snap_count = conn.execute("SELECT COUNT(*) FROM weather_snapshots").fetchone()[0]
        brief_count = conn.execute("SELECT COUNT(*) FROM global_briefings").fetchone()[0]
        log_count = conn.execute("SELECT COUNT(*) FROM ingestion_logs").fetchone()[0]
        last_log = conn.execute(
            "SELECT run_at, source_name, status FROM ingestion_logs ORDER BY id DESC LIMIT 1"
        ).fetchone()
        return {
            "db_file": DB_PATH.name,
            "locations": loc_count,
            "snapshots": snap_count,
            "briefings": brief_count,
            "logs": log_count,
            "last_ingestion": dict(last_log) if last_log else None,
        }

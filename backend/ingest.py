"""Keyless official/open API ingestion service that populates SQLite storage."""

from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend import db

SNAPSHOT_TTL_SECONDS = 600  # 10 minutes
BRIEFING_TTL_SECONDS = 1800  # 30 minutes
SCHEDULER_INTERVAL_SECONDS = 600

DEFAULT_CITIES = [
    {"name": "서울", "meta": "대한민국 · 서울특별시", "country_code": "KR", "lat": 37.5665, "lon": 126.9780, "source": "기본 거점"},
    {"name": "부산", "meta": "대한민국 · 부산광역시", "country_code": "KR", "lat": 35.1796, "lon": 129.0756, "source": "기본 거점"},
    {"name": "제주", "meta": "대한민국 · 제주특별자치도", "country_code": "KR", "lat": 33.4996, "lon": 126.5312, "source": "기본 거점"},
]

STATIC_SNAPSHOT_PATH = db.DATA_DIR / "static-snapshot.json"
USER_AGENT = "SkyPulse-WeatherHub/2.0 (Educational Local Backend)"


def fetch_json(url: str, timeout: float = 10.0) -> Any:
    """Fetch and decode JSON from an external HTTP endpoint."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _is_fresh(iso_timestamp: str | None, ttl_seconds: int) -> bool:
    if not iso_timestamp:
        return False
    try:
        ts = datetime.fromisoformat(iso_timestamp.replace("Z", "+00:00"))
        age = (datetime.now(timezone.utc) - ts).total_seconds()
        return age < ttl_seconds
    except ValueError:
        return False


def fetch_reverse_geocode(lat: float, lon: float) -> dict[str, str]:
    """Resolve coordinates into Korean locality and ISO country code."""
    try:
        params = urllib.parse.urlencode(
            {"latitude": lat, "longitude": lon, "localityLanguage": "ko"}
        )
        data = fetch_json(
            f"https://api.bigdatacloud.net/data/reverse-geocode-client?{params}"
        )
        parts: list[str] = []
        for candidate in (data.get("city") or data.get("principalSubdivision"), data.get("locality")):
            if candidate and candidate not in parts:
                parts.append(candidate)
        primary = " ".join(parts) if parts else (data.get("countryName") or "현재 위치")
        meta_parts: list[str] = []
        for m in (data.get("countryName"), data.get("principalSubdivision")):
            if m and m not in meta_parts and m not in primary:
                meta_parts.append(m)
        return {
            "name": primary,
            "meta": " · ".join(meta_parts) or "GPS 역지오코딩",
            "country_code": (data.get("countryCode") or "KR").upper(),
        }
    except Exception:
        return {"name": "현재 위치", "meta": "브라우저 좌표", "country_code": "KR"}


def fetch_weather(lat: float, lon: float) -> dict[str, Any]:
    """Fetch weather forecast from Open-Meteo (keyless)."""
    params = urllib.parse.urlencode(
        {
            "latitude": lat,
            "longitude": lon,
            "current": ",".join(
                [
                    "temperature_2m",
                    "relative_humidity_2m",
                    "apparent_temperature",
                    "is_day",
                    "precipitation",
                    "weather_code",
                    "cloud_cover",
                    "surface_pressure",
                    "wind_speed_10m",
                    "wind_direction_10m",
                ]
            ),
            "hourly": "temperature_2m,precipitation_probability,weather_code,is_day",
            "daily": ",".join(
                [
                    "weather_code",
                    "temperature_2m_max",
                    "temperature_2m_min",
                    "sunrise",
                    "sunset",
                    "uv_index_max",
                    "precipitation_probability_max",
                ]
            ),
            "wind_speed_unit": "ms",
            "timezone": "auto",
            "forecast_days": 7,
        }
    )
    return fetch_json(f"https://api.open-meteo.com/v1/forecast?{params}")


def fetch_air_quality(lat: float, lon: float) -> dict[str, Any]:
    """Fetch particulate matter & AQI from Open-Meteo Air Quality API (keyless)."""
    params = urllib.parse.urlencode(
        {
            "latitude": lat,
            "longitude": lon,
            "current": "pm10,pm2_5,us_aqi,european_aqi,ozone,nitrogen_dioxide",
            "timezone": "auto",
        }
    )
    return fetch_json(f"https://air-quality-api.open-meteo.com/v1/air-quality?{params}")


def _parse_usgs_features(features: list[dict[str, Any]]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or [None, None, None]
        time_ms = props.get("time")
        events.append(
            {
                "id": feat.get("id"),
                "mag": props.get("mag"),
                "place": props.get("place") or "위치 미상",
                "time_iso": (
                    datetime.fromtimestamp(time_ms / 1000, tz=timezone.utc)
                    .replace(microsecond=0)
                    .isoformat()
                    if time_ms
                    else None
                ),
                "depth_km": coords[2],
                "url": props.get("url"),
            }
        )
    return events


def fetch_nearby_earthquakes(lat: float, lon: float, radius_km: int = 500) -> list[dict[str, Any]]:
    """Fetch recent earthquakes within radius from USGS official API (keyless)."""
    params = urllib.parse.urlencode(
        {
            "format": "geojson",
            "latitude": lat,
            "longitude": lon,
            "maxradiuskm": radius_km,
            "limit": 5,
            "orderby": "time",
        }
    )
    data = fetch_json(f"https://earthquake.usgs.gov/fdsnws/event/1/query?{params}")
    return _parse_usgs_features(data.get("features") or [])


def fetch_global_earthquakes() -> list[dict[str, Any]]:
    """Fetch recent M4.5+ global earthquakes from USGS official GeoJSON feed."""
    data = fetch_json(
        "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson"
    )
    return _parse_usgs_features((data.get("features") or [])[:5])


def fetch_fx_rates() -> dict[str, Any]:
    """Fetch ECB official reference exchange rates via Frankfurter (keyless)."""
    return fetch_json("https://api.frankfurter.app/latest?from=USD&to=KRW,JPY,EUR")


def fetch_public_holidays(country_code: str = "KR") -> list[dict[str, Any]]:
    """Fetch upcoming official public holidays via Nager.Date (keyless)."""
    cc = (country_code or "KR").upper()
    items = fetch_json(f"https://date.nager.at/api/v3/NextPublicHolidays/{cc}")
    return items[:4] if isinstance(items, list) else []


def search_cities(query: str) -> list[dict[str, Any]]:
    """Search cities using Open-Meteo Geocoding API."""
    params = urllib.parse.urlencode(
        {"name": query, "count": 6, "language": "ko", "format": "json"}
    )
    data = fetch_json(f"https://geocoding-api.open-meteo.com/v1/search?{params}")
    return data.get("results") or []


def ingest_briefings(
    country_code: str = "KR",
    trigger_type: str = "scheduled",
    force: bool = False,
) -> dict[str, Any]:
    """Fetch and persist official global briefings (FX, holidays, global quakes)."""
    cc = (country_code or "KR").upper()
    results: dict[str, Any] = {}

    tasks = [
        ("fx_rates", "ECB Frankfurter 환율", fetch_fx_rates),
        ("usgs_quakes_global", "USGS 글로벌 지진(M4.5+)", fetch_global_earthquakes),
        (f"holidays_{cc}", f"Nager.Date 공휴일({cc})", lambda: fetch_public_holidays(cc)),
    ]

    for key, label, fetcher in tasks:
        existing = db.get_briefing(key)
        if not force and existing and _is_fresh(existing["fetched_at"], BRIEFING_TTL_SECONDS):
            results[key] = existing
            continue
        try:
            payload = fetcher()
            db.save_briefing(key, payload)
            db.log_ingestion(trigger_type, label, "ok", 1, f"key={key}")
            results[key] = db.get_briefing(key)
        except Exception as exc:
            db.log_ingestion(trigger_type, label, "error", 0, str(exc)[:200])
            if existing:
                results[key] = existing

    return results


def ingest_location(
    lat: float,
    lon: float,
    trigger_type: str = "on_demand",
    overrides: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Fetch weather, air quality, and nearby quakes for coordinates and store in SQLite."""
    overrides = overrides or {}
    existing_loc = db.find_location_by_coords(lat, lon)

    with ThreadPoolExecutor(max_workers=4) as pool:
        fut_weather = pool.submit(fetch_weather, lat, lon)
        fut_air = pool.submit(fetch_air_quality, lat, lon)
        fut_quakes = pool.submit(fetch_nearby_earthquakes, lat, lon, 500)
        if overrides.get("name") and overrides.get("country_code"):
            geo = {
                "name": overrides["name"],
                "meta": overrides.get("meta") or "사용자 지정",
                "country_code": overrides["country_code"],
            }
            fut_geo = None
        elif existing_loc and not overrides.get("force_geocode"):
            geo = {
                "name": overrides.get("name") or existing_loc["name"],
                "meta": overrides.get("meta") or existing_loc["meta"],
                "country_code": existing_loc["country_code"],
            }
            fut_geo = None
        else:
            fut_geo = pool.submit(fetch_reverse_geocode, lat, lon)
            geo = None

        weather = fut_weather.result()
        try:
            air_quality = fut_air.result()
        except Exception as exc:
            air_quality = {"current": {}}
            db.log_ingestion(trigger_type, "Open-Meteo 대기질", "error", 0, str(exc)[:200])

        if fut_geo is not None:
            geo = fut_geo.result()

        loc = db.upsert_location(
            lat=lat,
            lon=lon,
            name=overrides.get("name") or geo["name"],
            meta=overrides.get("meta") or geo["meta"],
            country_code=geo.get("country_code", "KR"),
            source=overrides.get("source") or (existing_loc["source"] if existing_loc else "브라우저 GPS"),
        )
        snapshot_id = db.save_snapshot(loc["id"], weather, air_quality)
        db.log_ingestion(
            trigger_type,
            f"Open-Meteo 날씨·대기질 ({loc['name']})",
            "ok",
            1,
            f"snapshot_id={snapshot_id}",
        )

        try:
            nearby_quakes = fut_quakes.result()
            db.save_location_quakes(loc["id"], 500, nearby_quakes)
            db.log_ingestion(
                trigger_type,
                f"USGS 주변 지진 ({loc['name']})",
                "ok",
                len(nearby_quakes),
                "radius=500km",
            )
        except Exception as exc:
            db.log_ingestion(
                trigger_type,
                f"USGS 주변 지진 ({loc['name']})",
                "error",
                0,
                str(exc)[:200],
            )

    briefings = ingest_briefings(loc["country_code"], trigger_type=trigger_type)
    return build_dashboard_payload(loc, briefings=briefings, cache_hit=False)


def build_dashboard_payload(
    loc: dict[str, Any],
    briefings: dict[str, Any] | None = None,
    cache_hit: bool = True,
) -> dict[str, Any]:
    """Assemble full frontend dashboard response purely from SQLite records."""
    snapshot = db.get_latest_snapshot(loc["id"])
    if not snapshot:
        raise RuntimeError("No stored snapshot available for location")

    cc = loc.get("country_code") or "KR"
    if briefings is None:
        briefings = {
            "fx_rates": db.get_briefing("fx_rates"),
            "usgs_quakes_global": db.get_briefing("usgs_quakes_global"),
            f"holidays_{cc}": db.get_briefing(f"holidays_{cc}") or db.get_briefing("holidays_KR"),
        }

    nearby_quakes = db.get_location_quakes(loc["id"])
    history = db.get_location_history(loc["id"], limit=12)

    return {
        "backend_mode": "sqlite",
        "cache_hit": cache_hit,
        "location": loc,
        "snapshot_meta": {
            "id": snapshot["id"],
            "fetched_at": snapshot["fetched_at"],
        },
        "weather": snapshot["payload"]["weather"],
        "air_quality": snapshot["payload"]["air_quality"],
        "history": history,
        "earthquakes": {
            "nearby": nearby_quakes,
            "global": briefings.get("usgs_quakes_global"),
        },
        "briefings": {
            "fx_rates": briefings.get("fx_rates"),
            "holidays": briefings.get(f"holidays_{cc}") or briefings.get("holidays_KR"),
        },
        "locations": db.list_locations_with_latest(),
        "recent_logs": db.get_recent_logs(12),
        "db_stats": db.get_db_stats(),
    }


def get_or_ingest_dashboard(
    lat: float,
    lon: float,
    force_refresh: bool = False,
    overrides: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Serve dashboard from SQLite when fresh; otherwise ingest and persist new data."""
    loc = db.find_location_by_coords(lat, lon)
    if loc and not force_refresh:
        snap = db.get_latest_snapshot(loc["id"])
        if snap and _is_fresh(snap["fetched_at"], SNAPSHOT_TTL_SECONDS):
            if overrides and overrides.get("source"):
                loc = db.upsert_location(
                    lat=lat,
                    lon=lon,
                    name=overrides.get("name") or loc["name"],
                    meta=overrides.get("meta") or loc["meta"],
                    country_code=loc["country_code"],
                    source=overrides["source"],
                )
            briefings = ingest_briefings(loc["country_code"], trigger_type="cache_check")
            return build_dashboard_payload(loc, briefings=briefings, cache_hit=True)

    return ingest_location(lat, lon, trigger_type="on_demand", overrides=overrides)


def export_static_snapshot(out_path: Path = STATIC_SNAPSHOT_PATH) -> Path | None:
    """Export primary stored dashboard snapshot to JSON for static/GitHub Pages fallback."""
    if db.IS_VERCEL:
        return None
    locations = db.list_locations_with_latest()
    if not locations:
        return None
    primary = next((l for l in locations if l["name"] == "서울"), locations[0])
    payload = build_dashboard_payload(primary, cache_hit=True)
    payload["backend_mode"] = "static-snapshot"
    try:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return out_path
    except OSError:
        return None


def seed_default_locations(force: bool = False) -> None:
    """Populate SQLite with initial hub cities if empty or forced."""
    existing = db.list_locations_with_latest()
    if existing and not force:
        ingest_briefings("KR", trigger_type="startup")
        export_static_snapshot()
        return

    for city in DEFAULT_CITIES:
        try:
            ingest_location(
                city["lat"],
                city["lon"],
                trigger_type="startup_seed" if not force else "manual_batch",
                overrides=city,
            )
        except Exception as exc:
            db.log_ingestion("startup_seed", city["name"], "error", 0, str(exc)[:200])

    export_static_snapshot()


def refresh_all_tracked(trigger_type: str = "scheduled") -> dict[str, Any]:
    """Re-ingest every tracked location and global briefing into SQLite."""
    locations = db.list_locations_with_latest()
    if not locations:
        seed_default_locations(force=True)
        return db.get_db_stats()

    for loc in locations:
        try:
            ingest_location(
                loc["lat"],
                loc["lon"],
                trigger_type=trigger_type,
                overrides={
                    "name": loc["name"],
                    "meta": loc["meta"],
                    "country_code": loc["country_code"],
                    "source": loc["source"],
                },
            )
        except Exception as exc:
            db.log_ingestion(trigger_type, loc["name"], "error", 0, str(exc)[:200])

    export_static_snapshot()
    return db.get_db_stats()


def start_background_scheduler(interval_seconds: int = SCHEDULER_INTERVAL_SECONDS) -> threading.Thread:
    """Run periodic data ingestion on a background daemon thread."""
    def _worker() -> None:
        while True:
            time.sleep(interval_seconds)
            try:
                refresh_all_tracked(trigger_type="scheduled")
            except Exception as exc:
                db.log_ingestion("scheduled", "scheduler", "error", 0, str(exc)[:200])

    thread = threading.Thread(target=_worker, name="IngestionScheduler", daemon=True)
    thread.start()
    return thread


if __name__ == "__main__":
    db.init_db()
    stats = refresh_all_tracked(trigger_type="cli_batch")
    print(json.dumps(stats, ensure_ascii=False, indent=2))

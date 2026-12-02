"""
Weather forecast from Open-Meteo, the first analysis (TM05-44).

Source, verified live 2026-10-02 (HTTP 200, ~0.8 s, no key):

    GET https://api.open-meteo.com/v1/forecast
        ?latitude=44.175&longitude=-73.975
        &current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,
                 wind_direction_10m,wind_gusts_10m,weather_code,is_day
        &hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,
                weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day
        &daily=temperature_2m_min,temperature_2m_max,precipitation_sum,
               precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max
        &forecast_days=3&timezone=auto

Response shape (recorded in tests/fixtures/open_meteo_forecast.json):

    {"latitude": 44.182407, "longitude": -73.969986, "elevation": 803.0,
     "timezone": "America/New_York", "generationtime_ms": 2.6,
     "current_units": {...}, "current": {"time": "2026-10-02T16:15", "interval": 900,
         "temperature_2m": 12.3, "precipitation": 0.1, "wind_speed_10m": 13.4,
         "wind_gusts_10m": 32.8, "weather_code": 51},
     "daily_units": {...}, "daily": {"time": ["2026-10-02", ...],
         "temperature_2m_min": [...], "temperature_2m_max": [...],
         "precipitation_sum": [...], "precipitation_probability_max": [...],
         "wind_speed_10m_max": [...], "wind_gusts_10m_max": [...]}}

Version 2 (the map's weather strip) added feels-like temperature, wind direction and
`is_day` to `current`, and an `hourly` block (verified live 2026-11-18). Open-Meteo returns
hourly rows from local midnight; the answer keeps the HOURLY_KEPT hours from the current one.
The fixture's hourly block is that 2026-11-18 response, relabelled to the fixture's dates.

Units: °C, mm, km/h, %, degrees (wind direction, the bearing it blows *from*).

The API answers for its own model grid cell (the returned latitude/longitude), not the
exact point -- 44.175,-73.975 and 44.18,-73.95 both came back as 44.1824,-73.9700 -- which
is why requests are snapped to a 0.05° grid before keying.

Cached for one hour: Open-Meteo refreshes its models hourly, and a forecast older than
that is stale. Expired rows are purged, so this is a short cache, not a weather archive.
"""

from __future__ import annotations

from datetime import datetime, timedelta

import requests
from django.contrib.gis.geos import GEOSGeometry

from analysis.base import Analysis, AnalysisError, Computed, Window
from pipeline.retry import call_with_backoff

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
CURRENT = [
    "temperature_2m",
    "apparent_temperature",
    "precipitation",
    "wind_speed_10m",
    "wind_direction_10m",
    "wind_gusts_10m",
    "weather_code",
    "is_day",
]
HOURLY = [
    "temperature_2m",
    "apparent_temperature",
    "precipitation_probability",
    "precipitation",
    "weather_code",
    "wind_speed_10m",
    "wind_direction_10m",
    "wind_gusts_10m",
    "is_day",
]
#: Hours kept from the current one on: the strip shows 12, its expanded view 24.
HOURLY_KEPT = 24
DAILY = [
    "temperature_2m_min",
    "temperature_2m_max",
    "precipitation_sum",
    "precipitation_probability_max",
    "wind_speed_10m_max",
    "wind_gusts_10m_max",
]
TIMEOUT_SECONDS = 5


def fetch_json(url: str, params: dict) -> dict:
    """One GET, one quick retry. Weather is on the scoring path, so failing fast and
    letting the factor report not_available beats making a user wait through backoff."""

    def attempt():
        response = requests.get(url, params=params, timeout=TIMEOUT_SECONDS)
        response.raise_for_status()
        return response.json()

    return call_with_backoff(
        attempt,
        retry_on=(requests.RequestException, ValueError),
        on_exhausted=lambda error: AnalysisError(f"Open-Meteo request failed: {error}"),
        max_attempts=2,
        backoff_seconds=0.5,
        describe="Open-Meteo forecast",
    )


class WeatherForecast(Analysis):
    name = "weather"
    # 2: current feels-like, wind direction and is_day, plus the hourly block.
    version = "2"
    ttl = timedelta(hours=1)
    grid_degrees = 0.05

    def window_for(self, now: datetime, params: dict) -> Window:
        """The forecast as issued for this hour, covering `days` days from it."""
        start = now.replace(minute=0, second=0, microsecond=0)
        return Window(start, start + timedelta(days=params.get("days", 3)))

    def compute(self, geom: GEOSGeometry, window: Window | None, params: dict) -> Computed:
        days = params.get("days", 3)
        request = {
            "latitude": geom.y,
            "longitude": geom.x,
            "current": ",".join(CURRENT),
            "hourly": ",".join(HOURLY),
            "daily": ",".join(DAILY),
            "forecast_days": days,
            "timezone": "auto",
        }
        payload = fetch_json(OPEN_METEO_URL, request)
        value = parse_forecast(payload)
        provenance = {
            "source": "open-meteo",
            "url": OPEN_METEO_URL,
            "request": request,
            "response_grid": value["grid"],
            "generationtime_ms": payload.get("generationtime_ms"),
            "current_time": value["current"]["time"],
        }
        return Computed(value, provenance)


def parse_forecast(payload: dict) -> dict:
    """Reduce an Open-Meteo response to the answer we keep. Raises AnalysisError if the
    shape is not what was verified, rather than caching something half-understood."""
    try:
        current = payload["current"]
        daily = payload["daily"]
        dates = daily["time"]
        rows = [
            {
                "date": date,
                "temperature_min_c": daily["temperature_2m_min"][i],
                "temperature_max_c": daily["temperature_2m_max"][i],
                "precipitation_mm": daily["precipitation_sum"][i],
                "precipitation_probability_pct": daily["precipitation_probability_max"][i],
                "wind_max_kmh": daily["wind_speed_10m_max"][i],
                "gust_max_kmh": daily["wind_gusts_10m_max"][i],
            }
            for i, date in enumerate(dates)
        ]
        return {
            "grid": {
                "lat": payload["latitude"],
                "lon": payload["longitude"],
                "elevation_m": payload.get("elevation"),
            },
            "timezone": payload.get("timezone"),
            "current": {
                "time": current["time"],
                "temperature_c": current["temperature_2m"],
                "precipitation_mm": current["precipitation"],
                "wind_kmh": current["wind_speed_10m"],
                "gust_kmh": current["wind_gusts_10m"],
                "weather_code": current["weather_code"],
                "apparent_temperature_c": current["apparent_temperature"],
                "wind_direction_deg": current["wind_direction_10m"],
                "is_day": bool(current["is_day"]),
            },
            "hourly": parse_hourly(payload["hourly"], current["time"]),
            "daily": rows,
        }
    except (KeyError, IndexError, TypeError) as error:
        raise AnalysisError(f"unexpected Open-Meteo response shape: {error!r}") from error


def parse_hourly(hourly: dict, current_time: str) -> list[dict]:
    """The HOURLY_KEPT hourly rows from the one holding `current_time` on. Times are the
    forecast's local wall clock ("2026-10-02T16:00"), the same as `current_time`, so
    comparing the hour prefix is enough. Raises KeyError/IndexError on a bad shape, which
    parse_forecast turns into an AnalysisError."""
    times = hourly["time"]
    hour = current_time[:13]
    start = next((i for i, time in enumerate(times) if time[:13] >= hour), len(times))
    return [
        {
            "time": times[i],
            "temperature_c": hourly["temperature_2m"][i],
            "apparent_temperature_c": hourly["apparent_temperature"][i],
            "precipitation_probability_pct": hourly["precipitation_probability"][i],
            "precipitation_mm": hourly["precipitation"][i],
            "weather_code": hourly["weather_code"][i],
            "wind_kmh": hourly["wind_speed_10m"][i],
            "wind_direction_deg": hourly["wind_direction_10m"][i],
            "gust_kmh": hourly["wind_gusts_10m"][i],
            "is_day": bool(hourly["is_day"][i]),
        }
        for i in range(start, min(start + HOURLY_KEPT, len(times)))
    ]

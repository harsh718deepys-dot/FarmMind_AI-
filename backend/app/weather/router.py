from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
import httpx

router = APIRouter(prefix="/api/v1/weather", tags=["weather"])


@router.get("/forecast")
async def get_weather_forecast(
    lat: float | None = Query(default=None),
    lng: float | None = Query(default=None),
    location: str = Query(default="Baramati"),
):
    resolved_name = location
    async with httpx.AsyncClient(timeout=8.0) as client:
        if lat is None or lng is None:
            geo_res = await client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": location, "count": 1, "language": "en", "format": "json"},
            )
            geo_json = geo_res.json() if geo_res.status_code == 200 else {}
            hits = geo_json.get("results") or []
            if not hits:
                raise HTTPException(status_code=404, detail=f"Location '{location}' not found")
            lat = float(hits[0]["latitude"])
            lng = float(hits[0]["longitude"])
            resolved_name = hits[0].get("name", location)

        fc_res = await client.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lng,
                "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
                "timezone": "auto",
                "forecast_days": 5,
            },
        )
        if fc_res.status_code != 200:
            raise HTTPException(status_code=502, detail="Upstream Open-Meteo API failed")
        fc = fc_res.json()

    current = fc.get("current", {})
    daily = fc.get("daily", {})
    rain_prob = daily.get("precipitation_probability_max", [0])[0] or 0
    wind_max = daily.get("wind_speed_10m_max", [0])[0] or 0

    spray_ok = rain_prob <= 40 and wind_max <= 15
    return {
        "location": resolved_name,
        "latitude": lat,
        "longitude": lng,
        "current": {
            "temp": round(current.get("temperature_2m", 0)),
            "humidity": round(current.get("relative_humidity_2m", 0)),
            "precipitation": round(current.get("precipitation", 0), 1),
            "wind": round(current.get("wind_speed_10m", 0)),
        },
        "sprayAdvisory": "Safe spraying window (low rain/wind)" if spray_ok else "Delay foliar spraying (high rain/wind risk)",
        "source": "Open-Meteo Live API (Backend)",
    }

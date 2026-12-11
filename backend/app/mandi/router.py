from __future__ import annotations

import os
import time
from fastapi import APIRouter, HTTPException, Query
import httpx

router = APIRouter(prefix="/api/v1/mandi", tags=["mandi"])

DEFAULT_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"
AGMARKNET_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
}

CROP_TO_AGMARKNET: dict[str, list[str]] = {
    "Rice": ["Paddy(Common)", "Paddy(Dhan)(Common)", "Rice"],
    "Soybean": ["Soyabean"],
    "Cotton": ["Cotton"],
    "Onion": ["Onion"],
    "Wheat": ["Wheat"],
    "Maize": ["Maize"],
    "Sugarcane": ["Sugarcane"],
    "Tomato": ["Tomato"],
    "Banana": ["Banana"],
    "Groundnut": ["Groundnut"],
    "Pomegranate": ["Pomegranate"],
    "Grapes": ["Grapes"],
    "Mango": ["Mango(Raw-Ripe)", "Mango"],
    "Watermelon": ["Water Melon"],
    "Potato": ["Potato"],
    "Garlic": ["Garlic"],
    "Ginger": ["Ginger(Green)"],
    "Green Chilli": ["Green Chilli"],
    "Bhindi (Okra)": ["Bhindi(Ladies Finger)"],
    "Bajra (Pearl Millet)": ["Bajra(Pearl Millet/Cumbu)"],
    "Chana (Bengal Gram)": ["Bengal Gram(Gram)(Whole)"],
    "Moong (Green Gram)": ["Green Gram(Moong)(Whole)"],
    "Urad (Black Gram)": ["Black Gram(Urd Beans)(Whole)"],
    "Tur (Arhar)": ["Red gram/Arhar/Tur(whole)"],
    "Sesame (Til)": ["Sesamum(Sesame,Gingelly,Til)"],
    "Cumin (Jeera)": ["Cummin Seed(Jeera)"],
}

REFERENCE_MANDI = {
    "Cotton": {"min": 6800, "max": 7420, "modal": 7120},
    "Maize": {"min": 2050, "max": 2340, "modal": 2210},
    "Rice": {"min": 2800, "max": 3290, "modal": 3060},
    "Onion": {"min": 1400, "max": 2250, "modal": 1850},
    "Soybean": {"min": 4200, "max": 4850, "modal": 4520},
    "Wheat": {"min": 2275, "max": 2680, "modal": 2480},
}

REGIONAL_BASIS_OFFSET = {
    "nashik": 80,
    "pune": 110,
    "baramati": 95,
    "malegaon": 65,
    "nagpur": 130,
    "akola": 120,
    "amravati": 115,
    "jalgaon": 90,
}

_MANDI_CACHE: dict[tuple[str, str, str, str, int], tuple[float, dict]] = {}
CACHE_TTL_SECONDS = 600


def convert_quintal_price(modal_price_quintal: float | int, unit: str) -> float | None:
    if modal_price_quintal is None or modal_price_quintal <= 0:
        return None
    val = float(modal_price_quintal)
    if unit == "kg":
        return round(val / 100.0, 2)
    if unit == "quintal":
        return round(val, 2)
    if unit == "tonne":
        return round(val * 10.0, 2)
    return None


DISTRICT_ALIASES: dict[str, list[str]] = {
    "amravati": ["Amravati", "Amarawati"],
    "ahilyanagar": ["Ahmednagar", "Ahmadnagar", "Ahilyanagar"],
    "ahmednagar": ["Ahmednagar", "Ahmadnagar"],
    "ahmadnagar": ["Ahmadnagar", "Ahmednagar"],
    "chhatrapati sambhajinagar": ["Aurangabad", "Chhatrapati Sambhajinagar"],
    "dharashiv": ["Osmanabad", "Dharashiv"],
    "beed": ["Beed", "Bir"],
}


def _normalize_record(r: dict) -> dict:
    return {
        "state": str(r.get("state") or "").strip(),
        "district": str(r.get("district") or "").strip(),
        "market": str(r.get("market") or "").strip(),
        "commodity": str(r.get("commodity") or "").strip(),
        "variety": str(r.get("variety") or "").strip(),
        "grade": str(r.get("grade") or "").strip(),
        "arrival_date": str(r.get("arrival_date") or "").strip(),
        "min_price": int(round(float(r.get("min_price") or 0))),
        "max_price": int(round(float(r.get("max_price") or 0))),
        "modal_price": int(round(float(r.get("modal_price") or 0))),
    }


def _district_variants(district: str) -> list[str]:
    cleaned = district.strip()
    if not cleaned:
        return [""]
    return DISTRICT_ALIASES.get(cleaned.lower(), [cleaned])


async def _query_agmarknet(
    client: httpx.AsyncClient,
    api_key: str,
    resource_id: str,
    commodity: str = "",
    state: str = "",
    district: str = "",
    limit: int = 30,
) -> list[dict]:
    params = {
        "api-key": api_key,
        "format": "json",
        "limit": str(min(max(1, int(limit)), 100)),
    }
    if commodity:
        params["filters[commodity]"] = commodity
    if state:
        params["filters[state.keyword]"] = state.strip()
    if district:
        params["filters[district]"] = district.strip()

    url = f"https://api.data.gov.in/resource/{resource_id}"
    res = await client.get(url, params=params, headers=AGMARKNET_HEADERS)
    if res.status_code != 200:
        return []
    raw_records = res.json().get("records") or []
    return [_normalize_record(r) for r in raw_records if float(r.get("modal_price") or 0) > 0]


@router.get("/commodities")
def list_supported_commodities():
    return {"commodities": list(CROP_TO_AGMARKNET.keys())}


async def _compute_mandi_prices(
    crop: str = "Cotton",
    state: str = "Maharashtra",
    district: str = "",
    taluka: str = "",
    unit: str = "quintal",
    limit: int = 30,
) -> dict:
    crop_key = crop.strip() or "Cotton"
    unit_key = unit if unit in ("quintal", "kg", "tonne") else "quintal"
    cache_key = (crop_key.lower(), state.strip().lower(), district.strip().lower(), taluka.strip().lower(), limit)

    cached_entry = _MANDI_CACHE.get(cache_key)
    if cached_entry and (time.monotonic() - cached_entry[0]) < CACHE_TTL_SECONDS:
        payload = {**cached_entry[1]}
        payload["unit"] = unit_key
        payload["convertedModal"] = convert_quintal_price(payload["modal"], unit_key)
        return payload

    api_key = (os.getenv("DATA_GOV_API_KEY") or os.getenv("VITE_DATA_GOV_API_KEY") or "").strip()
    resource_id = (os.getenv("DATA_GOV_RESOURCE_ID") or DEFAULT_RESOURCE_ID).strip()

    if api_key and api_key != "your_data_gov_in_api_key_here":
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                commodities_to_try = CROP_TO_AGMARKNET.get(crop_key, [crop_key])
                collected: list[dict] = []
                seen_keys: set[tuple[str, str, str, str]] = set()

                def _merge(rows: list[dict]):
                    for rec in rows:
                        dedupe = (rec["state"], rec["district"], rec["market"], rec["variety"])
                        if dedupe not in seen_keys:
                            seen_keys.add(dedupe)
                            collected.append(rec)

                # 1. Exact district + state first (when district is given), trying AGMARKNET spelling variants
                dist_variants = _district_variants(district)
                exact_district_hits = 0
                if state and district:
                    for dv in dist_variants:
                        for comm in commodities_to_try:
                            rows = await _query_agmarknet(client, api_key, resource_id, comm, state, dv, limit)
                            exact_district_hits += len(rows)
                            _merge(rows)

                # 2. State-level APMC mandis so the table shows rich state comparisons
                if state and len(collected) < limit:
                    for comm in commodities_to_try:
                        _merge(await _query_agmarknet(client, api_key, resource_id, comm, state, "", limit))
                        if len(collected) >= limit:
                            break

                # 3. All-India fallback if no records in selected state
                if not collected:
                    for comm in commodities_to_try:
                        _merge(await _query_agmarknet(client, api_key, resource_id, comm, "", "", limit))
                        if collected:
                            break

                # 4. Also fetch active commodities/markets inside the selected district so farmers see live local yards
                district_active_records: list[dict] = []
                district_markets: list[str] = []
                if state and district:
                    seen_dist: set[tuple[str, str, str]] = set()
                    for dv in dist_variants:
                        d_rows = await _query_agmarknet(client, api_key, resource_id, "", state, dv, 80)
                        for rec in d_rows:
                            key = (rec["market"], rec["commodity"], rec["variety"])
                            if key not in seen_dist:
                                seen_dist.add(key)
                                district_active_records.append(rec)
                            if rec["market"] and rec["market"] not in district_markets:
                                district_markets.append(rec["market"])

                if collected:
                    tal_low = taluka.strip().lower()
                    dist_lows = [dv.lower() for dv in dist_variants if dv]
                    collected.sort(
                        key=lambda r: (
                            tal_low in r["market"].lower() if tal_low else False,
                            any(dl in r["district"].lower() for dl in dist_lows) if dist_lows else False,
                            r["modal_price"],
                        ),
                        reverse=True,
                    )
                    taluka_matched = bool(tal_low and any(tal_low in r["market"].lower() for r in collected))
                    if district_active_records and tal_low:
                        district_active_records.sort(
                            key=lambda r: (tal_low in r["market"].lower(), r["modal_price"]),
                            reverse=True,
                        )
                    top = collected[0]
                    top_arrival = top["arrival_date"] or next(
                        (r["arrival_date"] for r in collected if r.get("arrival_date")), "Reported Today"
                    )
                    live_payload = {
                        "configured": True,
                        "crop": crop_key,
                        "market": f"{top['market']} ({top['district']}, {top['state']})",
                        "min": top["min_price"],
                        "max": top["max_price"],
                        "modal": top["modal_price"],
                        "unit": unit_key,
                        "convertedModal": convert_quintal_price(top["modal_price"], unit_key),
                        "trend": [
                            {"d": r["market"][:16], "p": r["modal_price"], "min": r["min_price"], "max": r["max_price"]}
                            for r in collected[:8]
                        ],
                        "records": collected[:limit],
                        "total": len(collected),
                        "districtMatched": exact_district_hits > 0,
                        "talukaMatched": taluka_matched,
                        "districtActiveRecords": district_active_records[:30],
                        "districtMarkets": sorted(district_markets),
                        "source": f"Agmarknet Live API (data.gov.in • {top_arrival})",
                        "isLive": True,
                        "arrivalDate": top_arrival,
                    }
                    _MANDI_CACHE[cache_key] = (time.monotonic(), live_payload)
                    return live_payload
        except Exception:
            pass

    base = REFERENCE_MANDI.get(crop_key, REFERENCE_MANDI["Cotton"])
    offset = REGIONAL_BASIS_OFFSET.get((taluka or district).strip().lower(), 0)
    min_p = base["min"] + offset
    max_p = base["max"] + offset
    modal_p = base["modal"] + offset
    market_name = ", ".join(p for p in [taluka or district, state] if p) or "Regional APMC"
    fallback_rows = [
        {
            "state": state or "Maharashtra",
            "district": district or "Pune",
            "market": f"{market_name} APMC",
            "commodity": crop_key,
            "variety": "FAQ Reference",
            "grade": "FAQ",
            "arrival_date": "Reference",
            "min_price": min_p,
            "max_price": max_p,
            "modal_price": modal_p,
        }
    ]
    return {
        "configured": bool(api_key),
        "crop": crop_key,
        "market": f"{market_name} APMC",
        "min": min_p,
        "max": max_p,
        "modal": modal_p,
        "unit": unit_key,
        "convertedModal": convert_quintal_price(modal_p, unit_key),
        "trend": [
            {"d": "W1", "p": modal_p - 120},
            {"d": "W2", "p": modal_p - 65},
            {"d": "W3", "p": modal_p - 25},
            {"d": "W4", "p": modal_p},
        ],
        "records": fallback_rows,
        "total": len(fallback_rows),
        "source": (
            f"No live Agmarknet arrivals reported right now for {crop_key}; showing cached regional reference"
            if api_key
            else "Cached Regional APMC Reference (add DATA_GOV_API_KEY in .env for live Agmarknet feed)"
        ),
        "isLive": False,
    }


@router.get("/prices")
async def get_mandi_prices(
    crop: str = Query(default="Cotton"),
    state: str = Query(default="Maharashtra"),
    district: str = Query(default=""),
    taluka: str = Query(default=""),
    unit: str = Query(default="quintal"),
    limit: int = Query(default=30, le=100),
):
    return await _compute_mandi_prices(
        crop=crop,
        state=state,
        district=district,
        taluka=taluka,
        unit=unit,
        limit=limit,
    )


@router.get("/latest")
async def get_latest_mandi_price(
    crop_name: str = Query(...),
    state: str = Query(default=""),
    unit: str = Query(default="quintal"),
):
    if not crop_name.strip():
        raise HTTPException(status_code=400, detail="crop_name is required.")
    res = await _compute_mandi_prices(crop=crop_name, state=state, district="", taluka="", unit=unit, limit=10)
    records = res.get("records") or []
    best = records[0] if res.get("isLive") and records else None
    return {
        "success": True,
        "configured": res.get("configured", False),
        "match": {
            **best,
            "unit": unit,
            "price_per_unit": convert_quintal_price(best["modal_price"], unit),
        } if best else None,
        "message": None if best else res.get("source"),
    }

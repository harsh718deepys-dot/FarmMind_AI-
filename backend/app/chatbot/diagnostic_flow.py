from __future__ import annotations

import base64
import io
import os
from typing import Any
from urllib.parse import quote_plus
import httpx
from PIL import Image, ImageOps


DISEASE_DIAGNOSTIC_META: dict[str, dict[str, Any]] = {
    "Cotton___Aphids": {
        "reason": (
            "Caused by cotton aphids (Aphis gossypii) colonizing tender growing shoots and leaf undersides. "
            "Triggered by warm dry spells after rain, dense lush foliage from excess Nitrogen (Urea), and nearby weed hosts."
        ),
        "questions": [
            "Are sticky honeydew droplets or black ants visible on tender shoot tips?",
            "How much of the plot is affected (few border plants vs spread across field)?",
            "Did you apply Urea or spray any insecticide in the last 7 days?",
        ],
    },
    "Cotton___Army_worm": {
        "reason": (
            "Caused by Spodoptera caterpillar larvae chewing leaves from the underside during evening/night hours. "
            "Favored by overcast cloudy weather, soft succulent vegetative growth, and unweeded field bunds."
        ),
        "questions": [
            "Have you spotted green/brown caterpillars or egg masses on leaf undersides?",
            "Are flower buds or bolls also damaged, or mainly leaves?",
            "Was heavy Nitrogen fertilizer applied recently?",
        ],
    },
    "Cotton___Bacterial_Blight": {
        "reason": (
            "Caused by the bacterium Xanthomonas citri pv. malvacearum entering through stomata and tiny wounds. "
            "Spreads rapidly during warm rains, heavy dew, wind-driven rain splash, overhead irrigation, or walking through wet plants."
        ),
        "questions": [
            "Did your plot receive rain, sprinkler irrigation, or heavy morning dew in the last 5 days?",
            "Are spots only on older lower leaves or also spreading onto bolls/stems?",
            "Have you sprayed any Copper fungicide or Bactericide yet?",
        ],
    },
    "Cotton___Curl_Virus": {
        "reason": (
            "Caused by Begomovirus (Cotton Leaf Curl Virus) transmitted exclusively by piercing-sucking Whiteflies (Bemisia tabaci). "
            "High temperature + dry humidity + weed hosts near bunds accelerate whitefly buildup."
        ),
        "questions": [
            "Do you see tiny whiteflies flying when you shake the Cotton plants?",
            "Roughly how many plants show upward/downward cupping & thick green veins?",
            "Have you installed yellow sticky traps or sprayed whitefly control recently?",
        ],
    },
    "Cotton___Fusarium_Wilt": {
        "reason": (
            "Soil-borne fungus Fusarium oxysporum f. sp. vasinfectum blocks water-conducting xylem vessels inside roots/stems. "
            "Triggered by standing water/poor drainage, root injury during weeding, and continuous Cotton mono-cropping."
        ),
        "questions": [
            "Does splitting the lower stem lengthwise show brown/black streaks inside?",
            "Has water stagnated in that patch after rain or irrigation?",
            "Have wilted plants appeared in patches across the plot?",
        ],
    },
    "Cotton___Powdery_Mildew": {
        "reason": (
            "Fungal infection (Leveillula taurica) thriving under warm days and cool humid nights without heavy washing rain, "
            "especially in dense shaded Cotton canopies."
        ),
        "questions": [
            "Is white powdery dust visible mainly on lower shaded leaves or the upper canopy too?",
            "Are day temperatures currently above 35°C (important before applying Sulphur)?",
            "Is the crop at boll development or picking stage?",
        ],
    },
    "Cotton___Target_spot": {
        "reason": (
            "Caused by Corynespora cassiicola fungal spores germinating under prolonged leaf wetness (>12 hours), "
            "high humidity, dense canopy shading, and Potassium deficiency."
        ),
        "questions": [
            "Are lower shaded leaves starting to drop prematurely?",
            "Has humidity been high (>80%) or has canopy closed tightly?",
            "Have you applied any Potassium (MOP/0:0:50) recently?",
        ],
    },
    "Cotton___Healthy": {
        "reason": (
            "No active pathogen or pest lesions detected. Leaf chlorophyll, turgor, and margin integrity look healthy under current conditions."
        ),
        "questions": [
            "Which growth stage is your Cotton in right now (Vegetative, Squaring, Boll formation)?",
            "When was your last irrigation and fertilizer/Jeevamrut dose?",
        ],
    },
    "Maize___Common_Rust": {
        "reason": (
            "Caused by airborne Puccinia sorghi fungal spores carried by wind and thriving in cool-to-moderate temperatures (16–25°C) "
            "with high overnight humidity or heavy dew."
        ),
        "questions": [
            "Are cinnamon-brown powdery pustules bursting on both upper and lower leaf surfaces?",
            "Is the crop near tasseling/silking stage or still vegetative?",
            "Have cool misty mornings or rain occurred this week?",
        ],
    },
    "Maize___Gray_Leaf_Spot": {
        "reason": (
            "Caused by Cercospora zeae-maydis surviving on previous crop residue and splashing onto lower leaves during humid weather (>90% RH) and cloudy days."
        ),
        "questions": [
            "Are rectangular tan/grey lesions confined to lower leaves or already reaching the cob leaf?",
            "Was Maize also grown in this field during the previous season?",
            "Are you noticing prolonged fog, dew, or stagnant humidity?",
        ],
    },
    "Maize___Northern_Leaf_Blight": {
        "reason": (
            "Caused by Exserohilum turcicum fungus favoring wet weather (18–27°C) and frequent dew/rain splash onto maturing foliage."
        ),
        "questions": [
            "How large are the cigar-shaped greyish-green lesions and are they above the ear leaf?",
            "Have rains or frequent irrigations kept leaves wet overnight?",
            "Was a foliar fungicide sprayed in the last 10 days?",
        ],
    },
    "Maize___Healthy": {
        "reason": (
            "Maize leaf blade looks uniform and healthy with strong chlorophyll density and no fungal blight or rust pustules."
        ),
        "questions": [
            "What stage is your Maize crop at (Knee-high, Tasseling, Cob filling)?",
            "Would you like a basal/top-dress fertilizer or daily growth check reminder?",
        ],
    },
    "Rice___blast": {
        "reason": (
            "Caused by Magnaporthe oryzae fungus; strongly triggered by excess Nitrogen (heavy Urea), cool humid nights (>90% RH), "
            "prolonged leaf wetness, and periodic soil moisture stress."
        ),
        "questions": [
            "Have you applied Urea top-dressing in the last 10–14 days?",
            "Are spots only on leaves, or do you also see darkened panicle necks / nodes?",
            "Is standing water currently maintained or alternating wet/dry?",
        ],
    },
    "Rice___bacterial_leaf_blight": {
        "reason": (
            "Caused by Xanthomonas oryzae pv. oryzae entering leaf hydathodes/wounds during heavy rain, strong winds, flooded water overflow, and high Nitrogen fertility."
        ),
        "questions": [
            "Did strong winds or field-to-field water overflow happen recently?",
            "Are yellow-to-straw wavy streaks starting from leaf tips and margins?",
            "Was heavy Urea applied recently?",
        ],
    },
    "Rice___brown_spot": {
        "reason": (
            "Caused by Bipolaris oryzae; very often an indicator of soil nutrient stress — especially Potassium (K), Silicon, Zinc deficiency, or drought stress."
        ),
        "questions": [
            "Did the paddy field dry out recently or miss basal Potash/Zinc application?",
            "Are oval brown spots with grey centers appearing on many tillers?",
            "What soil type do you have (sandy loam vs heavy clay)?",
        ],
    },
    "Rice___dead_heart": {
        "reason": (
            "Caused by Yellow Stem Borer (Scirpophaga incertulas) larvae boring inside the rice tiller stem and cutting the central shoot nutrient flow."
        ),
        "questions": [
            "Does pulling the central brown shoot slide out easily with a foul odor at the base?",
            "Have you seen white-yellow moths on leaves in the evening?",
            "Is the field still in tillering stage or heading stage (whiteheads)?",
        ],
    },
    "Rice___hispa": {
        "reason": (
            "Caused by shiny blue-black Rice Hispa beetles (Dicladispa armigera) scraping green tissue and grubs mining inside leaf blades, often after excess Nitrogen and overgrown grassy bunds."
        ),
        "questions": [
            "Can you see small spiny black beetles on the upper leaves in morning hours?",
            "Are white papery streaks visible across the leaf tips?",
            "Are bund grasses high around the paddy plot?",
        ],
    },
    "Rice___tungro": {
        "reason": (
            "Viral complex transmitted by Green Leafhoppers (Nephotettix virescens), causing stunted tillers and yellow-orange leaves starting from tips."
        ),
        "questions": [
            "Do you notice green leafhoppers jumping when brushing through the nursery/plot?",
            "Are affected plants stunted compared to neighboring healthy hills?",
            "How many days since transplanting?",
        ],
    },
    "Rice___normal": {
        "reason": (
            "Healthy green paddy leaf with uniform venation and no blast, blight, brown spot, or stem-borer symptoms."
        ),
        "questions": [
            "Is your Rice currently at tillering, panicle initiation, or grain filling stage?",
            "Would you like fertilizer & water drain guidance for your current stage?",
        ],
    },
}


def get_diagnostic_meta(label: str, crop: str, disease_name: str, pathogen: str = "") -> dict[str, Any]:
    if label in DISEASE_DIAGNOSTIC_META:
        return DISEASE_DIAGNOSTIC_META[label]
    return {
        "reason": (
            f"{disease_name} on {crop} is associated with {pathogen or 'biotic/abiotic stress'} under favorable field moisture, canopy humidity, or vector pressure."
        ),
        "questions": [
            f"Approximately how much of your {crop} plot is showing {disease_name} symptoms?",
            "Has there been recent rain, high humidity, or waterlogging?",
            "What fertilizers or sprays did you apply in the past 10 days?",
        ],
    }


def make_thumbnail_data_url(image_bytes: bytes, max_dim: int = 420) -> str:
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            fixed = ImageOps.exif_transpose(img).convert("RGB")
            fixed.thumbnail((max_dim, max_dim))
            buf = io.BytesIO()
            fixed.save(buf, format="JPEG", quality=78, optimize=True)
            encoded = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/jpeg;base64,{encoded}"
    except Exception:
        return ""


async def fetch_nearby_stores(
    location_label: str = "",
    latitude: float | None = None,
    longitude: float | None = None,
    query_hint: str = "fertilizer pesticide agriculture krishi seva kendra shop",
) -> list[dict[str, Any]]:
    place = (location_label or "Maharashtra, India").strip()
    api_key = (
        os.getenv("VITE_GOOGLE_MAPS_API_KEY")
        or os.getenv("GOOGLE_MAPS_API_KEY")
        or ""
    ).strip()

    lat, lng = latitude, longitude

    async with httpx.AsyncClient(timeout=8.0) as client:
        if lat is None or lng is None:
            for candidate in [place.split(",")[0].strip(), place]:
                if not candidate:
                    continue
                try:
                    geo = await client.get(
                        "https://geocoding-api.open-meteo.com/v1/search",
                        params={"name": candidate, "count": 1, "language": "en", "format": "json"},
                    )
                    if geo.status_code == 200:
                        hits = geo.json().get("results") or []
                        if hits:
                            lat = float(hits[0]["latitude"])
                            lng = float(hits[0]["longitude"])
                            break
                except Exception:
                    pass

        if api_key:
            try:
                body: dict[str, Any] = {
                    "textQuery": f"{query_hint} in {place}".strip(),
                    "maxResultCount": 5,
                }
                if lat is not None and lng is not None:
                    body["locationBias"] = {
                        "circle": {"center": {"latitude": lat, "longitude": lng}, "radius": 20000.0}
                    }
                res = await client.post(
                    "https://places.googleapis.com/v1/places:searchText",
                    headers={
                        "Content-Type": "application/json",
                        "X-Goog-Api-Key": api_key,
                        "X-Goog-FieldMask": (
                            "places.id,places.displayName,places.formattedAddress,"
                            "places.location,places.rating,places.nationalPhoneNumber"
                        ),
                    },
                    json=body,
                )
                if res.status_code == 200:
                    places = res.json().get("places") or []
                    if places:
                        results = []
                        for p in places[:5]:
                            name = (p.get("displayName") or {}).get("text") or "Krishi Seva Kendra"
                            addr = p.get("formattedAddress") or place
                            p_loc = p.get("location") or {}
                            dest = (
                                f"{p_loc['latitude']},{p_loc['longitude']}"
                                if "latitude" in p_loc and "longitude" in p_loc
                                else f"{name} {addr}"
                            )
                            results.append({
                                "id": p.get("id") or name,
                                "name": name,
                                "address": addr,
                                "rating": f"{p['rating']} ★" if p.get("rating") else "Verified Dealer",
                                "phone": p.get("nationalPhoneNumber") or "",
                                "directionsUrl": f"https://www.google.com/maps/dir/?api=1&destination={quote_plus(dest)}",
                                "source": "Google Places Live",
                            })
                        return results
            except Exception:
                pass

    search_area = place or "nearby"
    q_fert = quote_plus(f"fertilizer and pesticide shop near {search_area}")
    q_kendra = quote_plus(f"Krishi Seva Kendra near {search_area}")
    q_agri = quote_plus(f"agro seed pesticide dealer near {search_area}")
    return [
        {
            "id": "maps-kendra",
            "name": f"Krishi Seva Kendra ({search_area.split(',')[0].strip()})",
            "address": f"Licensed Pesticide & Fertilizer Dealers • {search_area}",
            "rating": "Google Maps Search",
            "phone": "",
            "directionsUrl": f"https://www.google.com/maps/search/?api=1&query={q_kendra}",
            "source": "Maps Lookup",
        },
        {
            "id": "maps-fert",
            "name": f"Agro Fertilizer & Crop Care Stores ({search_area.split(',')[0].strip()})",
            "address": f"NPK, Micronutrients & Bio-Khaat Inputs • {search_area}",
            "rating": "Google Maps Search",
            "phone": "",
            "directionsUrl": f"https://www.google.com/maps/search/?api=1&query={q_fert}",
            "source": "Maps Lookup",
        },
        {
            "id": "maps-dealer",
            "name": f"Taluka Agro-Input Center ({search_area})",
            "address": "Tap Directions to view open local shops near your GPS",
            "rating": "Google Maps Search",
            "phone": "",
            "directionsUrl": f"https://www.google.com/maps/search/?api=1&query={q_agri}",
            "source": "Maps Lookup",
        },
    ]


def build_diagnosis_message_bundle(scan: dict[str, Any]) -> dict[str, Any]:
    crop = scan.get("crop") or "Crop"
    name = scan.get("name") or "Leaf Observation"
    label = scan.get("label") or ""
    scan_type = scan.get("type") or "Disease"
    pathogen = scan.get("pathogen") or ""
    confidence = float(scan.get("confidence") or 0)
    severity = float(scan.get("severity") or 0)
    severity_label = scan.get("severityLabel") or ("None" if severity == 0 else "Moderate")
    lesions = int(scan.get("lesionCount") or 0)

    meta = get_diagnostic_meta(label, crop, name, pathogen)
    questions: list[str] = meta["questions"]

    if scan_type == "Healthy":
        text = (
            f"**Scan Diagnosis: {crop} — {name}** ({confidence:.1f}% confidence)\n"
            f"Leaf Severity: **{severity:.1f}% ({severity_label})**\n\n"
            f"**Why your leaf looks this way:**\n{meta['reason']}\n\n"
            f"**Quick Check-In Questions before I tailor your daily care & fertilizer plan:**\n"
            + "\n".join(f"{idx}. {q}" for idx, q in enumerate(questions, 1))
        )
        quick_replies = [
            f"{crop} is in Vegetative stage, irrigated 4 days ago",
            f"{crop} is in Flowering/Fruiting stage, share fertilizer plan",
            "Please share organic Bio-Khaat & nearby agro stores",
        ]
    else:
        text = (
            f"**Scan Diagnosis: {crop} — {name}** ({scan_type} • {confidence:.1f}% confidence)\n"
            f"Leaf Damage Severity: **{severity:.1f}% ({severity_label})** • Lesions detected: **{lesions}**\n\n"
            f"**Why This Disease / Pest Happens:**\n{meta['reason']}\n\n"
            f"**Before I finalize your exact Pesticide, Fertilizer & Nearby Store list, please answer:**\n"
            + "\n".join(f"{idx}. {q}" for idx, q in enumerate(questions, 1))
        )
        quick_replies = [
            "Patches across field, humid/rainy weather, no spray yet",
            "Only a few border plants, dry soil, no Urea applied",
            "Severe spread, applied Urea last week, prefer Chemical + Organic",
        ]

    return {
        "text": text,
        "tag": f"Step 1–3 • {crop} Diagnosis",
        "message_type": "followup_question",
        "metadata": {
            "disease": name,
            "crop": crop,
            "type": scan_type,
            "pathogen": pathogen,
            "confidence": round(confidence, 1),
            "severity": round(severity, 1),
            "severityLabel": severity_label,
            "reason": meta["reason"],
            "questions": questions,
            "quickReplies": quick_replies,
        },
    }


def build_treatment_and_stores_bundle(
    scan: dict[str, Any],
    user_answer: str,
    stores: list[dict[str, Any]],
    location_label: str = "",
) -> dict[str, Any]:
    crop = scan.get("crop") or "Crop"
    name = scan.get("name") or "Condition"
    scan_type = scan.get("type") or "Disease"
    severity = float(scan.get("severity") or 0)
    ans_low = user_answer.lower()

    chemical = scan.get("chemical") or "Consult local Krishi Kendra for targeted molecule."
    organic = scan.get("organic") or "Neem Oil (1500 ppm) @ 4 ml/L + Jeevamrut."
    fertilizer = scan.get("fertilizer") or "Balanced NPK 19:19:19 foliar @ 5 gm/L."
    precautions = scan.get("precautions") or "Spray during calm morning/evening windows; avoid rain."

    field_notes: list[str] = []
    if any(w in ans_low for w in ("severe", "entire", "widespread", "patches", "many", "all", "spreading")):
        field_notes.append(
            "Because spread is beyond isolated plants, prioritize full-plot foliar coverage and repeat scouting in 3 days."
        )
    else:
        field_notes.append(
            "Since infection appears localized, spot-spray affected patches plus a 3-row buffer to save cost."
        )

    if any(w in ans_low for w in ("urea", "nitrogen")):
        field_notes.append(
            "Stop Urea/high-Nitrogen top-dressing immediately — excess soft tissue accelerates this condition."
        )
    if any(w in ans_low for w in ("rain", "humid", "wet", "waterlog", "dew", "water", "stagnant")):
        field_notes.append(
            "Ensure field drainage and add a non-ionic sticker/spreader (0.5 ml/L) if light dew persists; do not spray ahead of rain."
        )
    if severity >= 35 and scan_type != "Healthy":
        field_notes.append("High leaf severity (>=35%): choose the targeted Chemical dose first, then follow up with Organic/Bio-Khaat after 7 days.")

    pref_organic = "organic" in ans_low and "chemical" not in ans_low
    primary_rx = (
        f"**1. Recommended Organic / Bio-Treatment (Primary):**\n{organic}\n\n**2. Chemical Backup (if spread increases):**\n{chemical}"
        if pref_organic
        else f"**1. Recommended Pesticide / Treatment:**\n{chemical}\n\n**2. Organic / Bio-Khaat Option:**\n{organic}"
    )

    store_lines = "\n".join(
        f"• **{s['name']}** — {s['address']} ({s['rating']})" for s in stores[:3]
    )

    text = (
        f"**Tailored Treatment & Nutrient Plan — {crop} ({name})**\n\n"
        f"**Analysis of Your Field Update:**\n" + " ".join(field_notes) + "\n\n"
        f"{primary_rx}\n\n"
        f"**3. Fertilizer & Recovery Nutrition:**\n{fertilizer}\n\n"
        f"**4. Spray & Field Precautions:**\n{precautions}\n\n"
        f"**5. Nearby Pesticide & Fertilizer Stores ({location_label or 'Your Area'}):**\n"
        f"{store_lines}\n\n"
        f"**Daily Monitoring Tip:** After treating/fertilizing, tap the **Camera / Photo** button below in this same chat to upload a daily leaf photo so I can measure recovery vs. today's **{severity:.1f}%** baseline!"
    )

    return {
        "text": text,
        "tag": "Treatment & Nearby Stores",
        "message_type": "treatment_plan",
        "metadata": {
            "chemical": chemical,
            "organic": organic,
            "fertilizer": fertilizer,
            "precautions": precautions,
            "stores": stores,
            "quickReplies": [
                "How do I mix and spray safely?",
                "Show more fertilizer & Bio-Khaat tips",
                "Remind me to upload tomorrow's leaf photo",
            ],
        },
    }


def build_monitoring_comparison_bundle(
    prev_scan: dict[str, Any],
    new_scan: dict[str, Any],
    baseline_severity: float,
    stores: list[dict[str, Any]] | None = None,
    user_note: str = "",
) -> dict[str, Any]:
    crop = new_scan.get("crop") or prev_scan.get("crop") or "Crop"
    new_name = new_scan.get("name") or "Leaf Observation"
    new_type = new_scan.get("type") or "Disease"
    new_sev = float(new_scan.get("severity") or 0)
    prev_sev = float(prev_scan.get("severity") or 0)
    delta_prev = round(new_sev - prev_sev, 1)
    delta_base = round(new_sev - float(baseline_severity or 0), 1)
    new_conf = float(new_scan.get("confidence") or 0)

    if new_type == "Healthy" and prev_sev > 0:
        status_label = "Full Leaf Recovery Detected"
        advice = (
            "Great progress! Leaf symptoms cleared to healthy green tissue. "
            f"Maintain soil moisture and support vigor with {new_scan.get('organic') or 'Jeevamrut (200 L/acre)'}. "
            "Continue daily/weekly growth photo check-ins."
        )
    elif new_type == "Healthy":
        status_label = "Healthy Daily Growth Check"
        advice = (
            f"Canopy remains healthy (0% disease severity). Follow stage nutrition: {new_scan.get('fertilizer')}. "
            "Send your next daily leaf photo anytime to keep tracking growth."
        )
    elif delta_prev <= -3.0:
        status_label = f"Recovering ({delta_prev:+.1f}% severity vs last check)"
        advice = (
            f"Severity improved from **{prev_sev:.1f}% -> {new_sev:.1f}%** ({delta_base:+.1f}% vs baseline). "
            f"Continue recovery nutrition (**{new_scan.get('fertilizer')}**) and finish the scheduled gap before any second spray."
        )
    elif delta_prev < 3.0:
        status_label = f"Stable ({delta_prev:+.1f}% vs last check)"
        advice = (
            f"Disease severity is steady around **{new_sev:.1f}%** (no rapid spread). "
            f"Keep scouting leaf undersides daily; reinforce with **{new_scan.get('organic')}** and re-upload tomorrow."
        )
    else:
        status_label = f"Progression Alert ({delta_prev:+.1f}% vs last check)"
        advice = (
            f"Lesion severity rose from **{prev_sev:.1f}% -> {new_sev:.1f}%**. Check spray coverage on leaf undersides, "
            f"verify weather dry window, and apply/rotate treatment: **{new_scan.get('chemical')}** + **{new_scan.get('fertilizer')}**."
        )

    note_line = f"Your note: *\"{user_note}\"*\n" if user_note.strip() else ""
    text = (
        f"**Daily Monitoring Update — {status_label}**\n"
        f"{note_line}"
        f"• Current Scan: **{crop} — {new_name}** ({new_conf:.1f}% conf)\n"
        f"• Severity Change: **{prev_sev:.1f}% → {new_sev:.1f}%** (`{delta_prev:+.1f}%` vs last check, `{delta_base:+.1f}%` vs initial scan)\n\n"
        f"**AI Agronomist Guidance:**\n{advice}"
    )

    if stores:
        text += "\n\n**Nearby Agro-Input Stores for Restocking:**\n" + "\n".join(
            f"• **{s['name']}** — {s['address']}" for s in stores[:2]
        )

    return {
        "text": text,
        "tag": f"Growth & Recovery • {status_label}",
        "message_type": "monitoring_scan",
        "metadata": {
            "statusLabel": status_label,
            "previousSeverity": round(prev_sev, 1),
            "newSeverity": round(new_sev, 1),
            "deltaPrev": delta_prev,
            "deltaBaseline": delta_base,
            "disease": new_name,
            "confidence": round(new_conf, 1),
            "stores": stores or [],
            "quickReplies": [
                "Show nearby fertilizer & pesticide shops",
                "What fertilizer dose next for recovery?",
                "How often should I spray now?",
            ],
        },
    }

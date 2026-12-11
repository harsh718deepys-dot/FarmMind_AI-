"""
FarmMind AI - Agronomy Retrieval-Augmented Generation (RAG) Engine
Combines a structured ICAR + Crop Disease + Bio-Khaat + Harvest/Irrigation/Soil/Mandi corpus
with a trained TF-IDF (word + subword n-grams) + keyword-boosted vector retriever
and farm/crop-telemetry/weather/location-aware answer synthesis.
"""
from __future__ import annotations

from datetime import datetime
import json
import pickle
import re
import sys
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

RAG_DIR = Path(__file__).resolve().parent
AI_ENGINE_DIR = RAG_DIR.parent
CORPUS_PATH = RAG_DIR / "knowledge_corpus.json"
INDEX_PATH = RAG_DIR / "rag_index.pkl"

if str(AI_ENGINE_DIR / "disease_detection") not in sys.path:
    sys.path.insert(0, str(AI_ENGINE_DIR / "disease_detection"))

from inference import DISEASE_TREATMENTS  # noqa: E402


STATIC_AGRONOMY_DOCS = [
    {
        "id": "cotton-sowing-season",
        "category": "Sowing Season",
        "crop": "Cotton",
        "title": "Right Time for Cotton Sowing",
        "keywords": "cotton sow sowing planting time right correct month season kharif june july perni",
        "body": (
            "Cotton is a monsoon Kharif crop. The right time for sowing cotton in India is June to early July after good monsoon rain wets the soil. "
            "Sowing in winter months like December is not recommended because the soil is cold and dry, so seeds will not sprout well."
        ),
    },
    {
        "id": "maize-sowing-season",
        "category": "Sowing Season",
        "crop": "Maize",
        "title": "Right Time for Maize Sowing",
        "keywords": "maize corn sow sowing planting time right correct month season kharif rabi summer perni",
        "body": (
            "Maize can be grown in three seasons: Kharif in June to July with the rains, Rabi in October to November, and Summer in January to February where irrigation is available."
        ),
    },
    {
        "id": "rice-sowing-season",
        "category": "Sowing Season",
        "crop": "Rice",
        "title": "Right Time for Rice / Paddy Sowing",
        "keywords": "rice paddy sow sowing planting transplanting time right correct month season kharif perni lagwad",
        "body": (
            "Paddy nursery sowing starts in late May to June, and seedlings are transplanted in June to July once steady monsoon rains arrive. "
            "Winter December is generally too cold for new Kharif paddy sowing except in warm coastal or southern belt summer crops."
        ),
    },
    {
        "id": "cotton-harvest-guide",
        "category": "Crop Harvest & Yield",
        "crop": "Cotton",
        "title": "When Cotton is Ready to Pick",
        "keywords": "cotton harvest harvesting kapni kapus when ready pick open boll days duration yield kapasa",
        "body": (
            "Cotton usually takes 5 to 5 and a half months to mature. Start your first picking when half the bolls have burst open "
            "and look dry, white, and fluffy. Pick on dry mornings after the dew dries, avoid mixing dry leaves, "
            "and do 2 or 3 pickings every 15 to 20 days for the best mandi price."
        ),
    },
    {
        "id": "maize-harvest-guide",
        "category": "Crop Harvest & Yield",
        "crop": "Maize",
        "title": "When Maize is Ready to Harvest",
        "keywords": "maize corn harvest harvesting when ready cob husk black layer moisture days",
        "body": (
            "Maize takes about 3 to 4 months after sowing. It is ready when the outer cob covers turn dry yellow-brown "
            "and the base of each grain shows a small dark spot. Dry the cobs or grains well in the sun before storing or selling."
        ),
    },
    {
        "id": "rice-harvest-guide",
        "category": "Crop Harvest & Yield",
        "crop": "Rice",
        "title": "When Paddy is Ready to Cut",
        "keywords": "rice paddy harvest harvesting when ready golden panicle grain moisture drain days",
        "body": (
            "Paddy is ready to harvest in about 4 months, roughly one month after flowering. Drain standing water from the field "
            "10 to 12 days before cutting. Harvest once most of the grain heads turn golden yellow and the grains feel firm."
        ),
    },
    {
        "id": "biokhaat-jeevamrut",
        "category": "Bio-Khaat",
        "crop": "All",
        "title": "How to Make Jeevamrut at Home",
        "keywords": "jeevamrut bio khaat organic manure soil microbes cow dung urine jaggery besan",
        "body": (
            "In a 200-liter shaded drum of water, mix 10 kg fresh cow dung, 10 liters cow urine, 2 kg jaggery, 2 kg gram flour, "
            "and a handful of farm soil. Stir twice a day for 2 to 3 days. Give 200 liters per acre with your field water every 15 days "
            "to keep the soil healthy and alive."
        ),
    },
    {
        "id": "biokhaat-neemastra",
        "category": "Bio-Khaat",
        "crop": "Cotton,Rice,Maize",
        "title": "Neemastra Spray for Small Leaf Pests",
        "keywords": "neemastra aphids thrips whitefly jassids hispa sucking pest organic spray neem",
        "body": (
            "Crush 5 kg fresh neem leaves into a paste and mix with 100 liters water, 5 liters cow urine, and 1 kg cow dung. "
            "Keep in shade for 2 days, stir twice daily, strain through a cloth, and spray in the cool morning or evening "
            "to control aphids, whiteflies, and thrips naturally."
        ),
    },
    {
        "id": "biokhaat-agniastra",
        "category": "Bio-Khaat",
        "crop": "Cotton,Maize,Rice",
        "title": "Agniastra for Caterpillars and Worms",
        "keywords": "agniastra armyworm fall armyworm stem borer dead heart bollworm caterpillar larvae",
        "body": (
            "Boil 5 kg crushed neem leaves, half a kilo of tobacco, green chilli paste, and garlic paste in 20 liters cow urine four times. "
            "Let it cool for 2 days, strain it, and mix 30 ml in each liter of water to spray against bollworms, armyworms, and stem borers."
        ),
    },
    {
        "id": "biokhaat-dashparni",
        "category": "Bio-Khaat",
        "crop": "All",
        "title": "Dashparni Ark for Strong Pest Control",
        "keywords": "dashparni ark broad spectrum organic pest protection ten leaves",
        "body": (
            "Mix 200 liters water with 20 liters cow urine, 2 kg cow dung, half a kilo turmeric and ginger, 1 kg chilli, tobacco, garlic, "
            "and 2 kg each of 10 bitter leaves like neem and karanj. Soak for 30 days, strain, and spray 25 ml per liter of water."
        ),
    },
    {
        "id": "biokhaat-bijamrut",
        "category": "Bio-Khaat",
        "crop": "All",
        "title": "Bijamrut Seed Coating Before Sowing",
        "keywords": "bijamrut seed treatment germination damping off seedling rot sowing",
        "body": (
            "Soak 5 kg cow dung wrapped in a cloth in 20 liters water overnight, squeeze it well, then mix in 5 liters cow urine, "
            "50 grams lime, and a handful of soil. Coat your seeds lightly and dry in shade before sowing for strong sprouting."
        ),
    },
    {
        "id": "irrigation-rain-spray",
        "category": "Weather & Spraying",
        "crop": "All",
        "title": "Best Time to Spray Safely",
        "keywords": "irrigation rain wind spray window moisture fungicide humidity schedule when to spray",
        "body": (
            "Do not spray medicines if rain is likely soon or if strong winds are blowing, because the spray will wash away. "
            "The best time to spray is early morning between 6 and 9, or late afternoon after 4:30 when the sun is gentle."
        ),
    },
    {
        "id": "soil-ph-npk",
        "category": "Soil Care",
        "crop": "All",
        "title": "Keeping Farm Soil Healthy",
        "keywords": "soil ph alkaline acidic black cotton soil urea potash mop dap zinc gypsum lime fertilizer",
        "body": (
            "Crops grow best when soil is neither too sour nor too salty. Add well-rotted compost or gypsum if your soil feels hard or salty. "
            "If leaves already have fungal spots or blight, stop putting urea for now so the disease does not spread faster."
        ),
    },
    {
        "id": "cotton-calendar",
        "category": "Crop Care",
        "crop": "Cotton",
        "title": "Simple Cotton Care Guide",
        "keywords": "cotton sowing spacing squaring boll formation defoliation shedding nitrogen fertilizer npk schedule",
        "body": (
            "Keep wide spacing between cotton plants in black soil so air passes easily. In the first month check young leaves and use yellow sticky traps for whiteflies. "
            "During flowering and boll growth, make sure the soil does not dry out completely, and pick cotton when bolls open dry."
        ),
    },
    {
        "id": "maize-calendar",
        "category": "Crop Care",
        "crop": "Maize",
        "title": "Simple Maize Care Guide",
        "keywords": "maize corn knee high tasseling silking zinc fall armyworm cob filling fertilizer",
        "body": (
            "Drain extra rainwater out of maize fields because maize roots rot in standing water. When plants reach knee height, clear weeds "
            "and check inside the top whorl for armyworm holes. Give timely moisture during flowering and cob filling, and harvest when husks dry."
        ),
    },
    {
        "id": "rice-calendar",
        "category": "Crop Care",
        "crop": "Rice",
        "title": "Simple Paddy Care Guide",
        "keywords": "rice paddy nursery transplanting tillering panicle awd alternate wetting drying water level fertilizer",
        "body": (
            "Keep only shallow water of 2 to 3 centimeters in paddy fields instead of deep flooding. Let the field dry slightly mid-season "
            "for a few days to strengthen roots and prevent pests. Drain all water about 10 days before harvesting."
        ),
    },
    {
        "id": "rotation-soil-health",
        "category": "Crop Rotation",
        "crop": "All",
        "title": "Changing Crops Every Season",
        "keywords": "crop rotation chickpea soybean moong tur urad nitrogen fixation",
        "body": (
            "Growing pulses like soybean, moong, gram, or tur after cotton, maize, or rice adds natural nutrients back to your soil "
            "and breaks the cycle of old crop diseases."
        ),
    },
    {
        "id": "mandi-grading-storage",
        "category": "Mandi & Selling",
        "crop": "All",
        "title": "Getting a Better Mandi Price",
        "keywords": "mandi price apmc enam moisture grading cotton maize rice storage quintal rate market",
        "body": (
            "Check today's rates in the Market tab before loading your crop. Make sure paddy and maize grains are sun-dried properly "
            "and cotton is clean and dry so traders do not cut your rate."
        ),
    },
    {
        "id": "helpline-insurance-kvk",
        "category": "Farmer Support",
        "crop": "All",
        "title": "Emergency Helpline and Crop Insurance",
        "keywords": "helpline kvk pmfby insurance emergency loss expert toll free 1800",
        "body": (
            "For sudden weather damage or heavy pest outbreaks, inform your crop insurance helpline within 3 days or call the free Kisan Call Center at 1800 180 1551. "
            "Keep clear photos of the damaged field ready."
        ),
    },
]


def build_corpus() -> list[dict[str, str]]:
    docs: list[dict[str, str]] = list(STATIC_AGRONOMY_DOCS)

    for label, meta in DISEASE_TREATMENTS.items():
        crop, raw_cls = label.split("___", 1)
        clean_name = meta.get("name", raw_cls.replace("_", " ").title())
        crop_name = crop
        title = f"Managing {clean_name} in {crop_name}"
        chemical = str(meta.get("chemical", "")).strip().rstrip(".")
        organic = str(meta.get("organic", "")).strip().rstrip(".")
        symptoms = str(meta.get("symptoms", "")).strip()
        precautions = str(meta.get("precautions", "")).strip()
        if chemical.lower().startswith(("no ", "healthy", "medicine")):
            chem_sentence = f"{chemical}."
        elif chemical.lower().startswith(("mix ", "pour ", "broadcast ")):
            chem_sentence = f"For quick control: {chemical}."
        else:
            chem_sentence = f"For quick control, you can spray {chemical}."
        friendly_body = (
            f"You may notice {symptoms[0].lower() + symptoms[1:] if symptoms else 'leaf spots on your plants'} "
            f"{chem_sentence} "
            f"Organic option: {organic}. "
            f"{precautions}"
        ).strip()
        doc = {
            "id": f"disease-{label.lower()}",
            "category": f"{crop} {meta.get('type', 'Disease')}",
            "crop": crop,
            "title": title,
            "keywords": f"{crop} {clean_name} {raw_cls.replace('_', ' ')} {meta.get('pathogen', '')} {meta.get('type', '')}",
            "body": friendly_body,
        }
        docs.append(doc)

    CORPUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(CORPUS_PATH, "w", encoding="utf-8") as f:
        json.dump(docs, f, indent=2, ensure_ascii=False)
    return docs


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]{2,}", text.lower()))


def train_and_save_index() -> dict[str, Any]:
    docs = build_corpus()
    texts = [
        f"{d['title']} {d['category']} {d['crop']} {d['keywords']} {d['body']}"
        for d in docs
    ]

    word_vec = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", sublinear_tf=True)
    char_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)

    word_matrix = word_vec.fit_transform(texts)
    char_matrix = char_vec.fit_transform(texts)

    bundle = {
        "docs": docs,
        "word_vec": word_vec,
        "char_vec": char_vec,
        "word_matrix": word_matrix,
        "char_matrix": char_matrix,
    }
    with open(INDEX_PATH, "wb") as f:
        pickle.dump(bundle, f)

    return {
        "corpusSize": len(docs),
        "wordVocab": len(word_vec.vocabulary_),
        "charVocab": len(char_vec.vocabulary_),
        "indexPath": str(INDEX_PATH),
    }


_CACHED_BUNDLE: dict[str, Any] | None = None


def _get_bundle() -> dict[str, Any]:
    global _CACHED_BUNDLE
    if _CACHED_BUNDLE is not None:
        return _CACHED_BUNDLE
    if not INDEX_PATH.exists():
        train_and_save_index()
    with open(INDEX_PATH, "rb") as f:
        _CACHED_BUNDLE = pickle.load(f)
    return _CACHED_BUNDLE


def retrieve_passages(query: str, crop: str | None = None, top_k: int = 3) -> list[dict[str, Any]]:
    bundle = _get_bundle()
    docs = bundle["docs"]
    q_low = query.lower()
    wants_healthy = any(w in q_low for w in ("healthy", "normal leaf", "look like", "checkup"))

    clean_query = query.strip()
    q_word = bundle["word_vec"].transform([clean_query])
    q_char = bundle["char_vec"].transform([clean_query])

    word_scores = cosine_similarity(q_word, bundle["word_matrix"])[0]
    char_scores = cosine_similarity(q_char, bundle["char_matrix"])[0]
    q_tokens = _tokenize(query)

    ranked = []
    crop_lower = (crop or "").strip().lower()
    # Check if user explicitly mentions a crop name inside their question
    explicit_crop = next((c for c in ("cotton", "maize", "rice", "paddy") if c in q_low), None)
    effective_crop = "rice" if explicit_crop == "paddy" else (explicit_crop or crop_lower)

    for i, doc in enumerate(docs):
        doc_tokens = _tokenize(f"{doc['title']} {doc['keywords']}")
        overlap = len(q_tokens & doc_tokens) / max(1, len(q_tokens))
        base_score = 0.55 * word_scores[i] + 0.25 * char_scores[i] + 0.20 * overlap
        crop_match = effective_crop and effective_crop in doc["crop"].lower()
        # Only boost matching crop when the user's question actually matches farm topics
        crop_boost = 0.08 if (crop_match and base_score > 0.03) else 0.0

        # Suppress "Healthy Leaf" doc unless user explicitly asked about healthy leaves
        is_healthy_doc = "healthy leaf" in doc["title"].lower()
        healthy_penalty = -0.18 if (is_healthy_doc and not wants_healthy) else 0.0

        score = float(base_score + crop_boost + healthy_penalty)
        ranked.append((score, doc))

    ranked.sort(key=lambda pair: pair[0], reverse=True)
    return [{"score": round(s, 3), **d} for s, d in ranked[:top_k]]


GREETING_WORDS = {
    "hello", "hi", "hey", "hlo", "namaste", "namaskar", "namaskaar",
    "greeting", "greetings", "good", "morning", "afternoon", "evening",
    "night", "thanks", "thank", "ok", "okay", "bye", "test", "testing",
}


def _is_conversational_smalltalk(q_lower: str) -> str | None:
    tokens = re.findall(r"[a-z]+", q_lower)
    if not tokens:
        return None
    non_greeting = [t for t in tokens if t not in GREETING_WORDS and t not in ("farmmind", "ai", "bot", "sir", "ji", "please", "you")]
    if not non_greeting and len(tokens) <= 6:
        if any(w in tokens for w in ("thanks", "thank")):
            return "You are very welcome! Wishing you a healthy harvest. Ask anytime if you spot any issue on your crop."
        if "bye" in tokens:
            return "Take care, and happy farming! I am right here whenever you need help on your field."
        return (
            "Namaste! I am your FarmMind farming friend. "
            "Ask me in simple words about leaf spots, pests, when your crop will be ready to harvest, organic sprays, or market tips."
        )
    if any(p in q_lower for p in ("how are you", "who are you", "what can you do", "help me")):
        return (
            "I am doing great, thank you! I help farmers care for Cotton, Maize, and Rice. "
            "You can ask about any leaf disease, organic spray recipe, weather spraying safety, or harvest timing."
        )
    return None


def answer_query(
    query: str,
    crop: str | None = None,
    location: str | None = None,
    weather_summary: str | None = None,
    soil_ph: float | None = None,
    crop_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    q_lower = query.lower().strip()
    smalltalk_reply = _is_conversational_smalltalk(q_lower)
    if smalltalk_reply:
        crop_note = f" Right now we are looking at your {crop} crop." if crop else ""
        return {
            "answer": f"{smalltalk_reply}{crop_note}".strip(),
            "tag": "FarmMind Friend",
            "sources": [],
            "retrievedCount": 0,
        }

    passages = retrieve_passages(query, crop=crop, top_k=3)
    top = passages[0] if passages else None

    telemetry_header = []
    ctx = crop_context or {}
    is_sowing_season_q = any(w in q_lower for w in ("sow", "sowing", "plant", "planting", "perni", "buwai")) and any(
        w in q_lower for w in ("time", "correct", "right", "when", "month", "season", "good", "can i", "should i", "now", "today")
    )
    is_harvest_q = not is_sowing_season_q and any(w in q_lower for w in ("harvest", "pick", "maturity", "ready", "when will", "days left", "duration", "kapni"))
    is_stage_q = not is_sowing_season_q and any(w in q_lower for w in ("stage", "age", "health", "score"))

    if is_sowing_season_q:
        cur_month = datetime.now().strftime("%B")
        telemetry_header.append(f"Right now it is {cur_month}.")

    if (is_harvest_q or is_stage_q) and ctx.get("name"):
        stage_txt = ctx.get("stage") or "growing"
        if ctx.get("expectedHarvest") and ctx.get("daysLeft") is not None:
            telemetry_header.append(
                f"Your {ctx['name']} crop is currently in the {stage_txt} stage. "
                f"It should be ready to harvest around {ctx['expectedHarvest']}, which is in about {ctx['daysLeft']} days."
            )
        elif ctx.get("totalDays"):
            telemetry_header.append(
                f"Your {ctx['name']} crop normally takes about {ctx['totalDays']} days from sowing to harvest."
            )

    if not top or (top["score"] < 0.14 and not telemetry_header):
        answer = (
            "I did not quite catch your farming question. Could you tell me which crop you are asking about, "
            "or ask something like: why are leaves turning yellow, when to spray, or when cotton will be ready to pick?"
        )
        tag = "FarmMind Friend"
        sources = []
    else:
        lines = []
        if telemetry_header:
            lines.extend(telemetry_header)
        if top:
            lines.append(top["body"])

        if soil_ph is not None:
            if soil_ph > 7.8:
                lines.append("Since your soil is a bit salty, mixing compost or gypsum helps crops grow better.")
            elif soil_ph < 5.8:
                lines.append("Since your soil is slightly acidic, adding farm compost and agricultural lime helps.")
        if weather_summary and any(w in q_lower for w in ["spray", "rain", "water", "weather", "harvest"]):
            lines.append(f"Today's weather at your farm: {weather_summary}.")

        answer = " ".join(lines).strip()
        tag = f"FarmMind • {top['category']}" if top else "Crop Status"
        sources = [{"id": p["id"], "title": p["title"], "score": p["score"]} for p in passages if p["score"] >= 0.14]

    return {
        "answer": answer,
        "tag": tag,
        "sources": sources,
        "retrievedCount": len(sources),
    }


if __name__ == "__main__":
    stats = train_and_save_index()
    print("Trained RAG index:", json.dumps(stats, indent=2))
    for q, c in [
        ("When will cotton be harvested?", "Cotton"),
        ("Cotton curl virus wrinkled upward leaves whitefly", "Cotton"),
        ("How to treat rice blast and avoid nitrogen excess?", "Rice"),
    ]:
        r = answer_query(q, crop=c, crop_context={"name": "Cotton", "sowingDate": "2026-12-11", "elapsedDays": 0, "daysLeft": 160, "totalDays": 160, "expectedHarvest": "2027-05-20", "stage": "Germination"})
        print(f"\nQ: {q}\nTag: {r['tag']}\n{r['answer'][:220]}")

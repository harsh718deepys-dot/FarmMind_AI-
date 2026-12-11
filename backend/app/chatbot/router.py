from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import time
from typing import Any
import urllib.request
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import get_current_user
from backend.app.core.database import get_db
from backend.app.core.db_models import (
    AssistantMessageModel,
    AssistantThreadModel,
    ChatMessageModel,
    ChatThreadModel,
    CropModel,
    FarmModel,
    ScanRecordModel,
    UserModel,
)
from backend.app.chatbot.diagnostic_flow import (
    build_diagnosis_message_bundle,
    build_monitoring_comparison_bundle,
    build_treatment_and_stores_bundle,
    fetch_nearby_stores,
    make_thumbnail_data_url,
)

AI_ENGINE_DIR = Path(__file__).resolve().parents[3] / "ai-engine"
for sub in ("chatbot_rag", "disease_detection", "severity_estimation"):
    sub_str = str(AI_ENGINE_DIR / sub)
    if sub_str not in sys.path:
        sys.path.insert(0, sub_str)

from rag_engine import answer_query, retrieve_passages  # noqa: E402
from inference import DISEASE_TREATMENTS, predict_disease  # noqa: E402
from analyzer import estimate_leaf_severity, validate_leaf_image  # noqa: E402

router = APIRouter(prefix="/api/v1/chatbot", tags=["chatbot"])

LANG_CODE_MAP = {"en": "en-IN", "hi": "hi-IN", "mr": "mr-IN"}

# Offline Devanagari -> English agronomy fallback tokens when Sarvam API is offline
INDIC_FARM_LEXICON = {
    "कापूस": "cotton",
    "कापसाचे": "cotton",
    "कापसावर": "cotton",
    "कापुस": "cotton",
    "कपास": "cotton",
    "कापणी": "harvest",
    "काढणी": "harvest",
    "कटाई": "harvest",
    "कधी": "when",
    "कब": "when",
    "होईल": "will be",
    "पेरणी": "sowing",
    "बुवाई": "sowing",
    "मका": "maize",
    "मक्का": "maize",
    "भात": "rice",
    "तांदूळ": "rice",
    "धान": "rice",
    "रोग": "disease",
    "कीड": "pest",
    "कीटक": "pest",
    "मावा": "aphids",
    "बोंडअळी": "bollworm",
    "करपा": "blight",
    "तांबेरा": "rust",
    "मुर": "curl virus",
    "फवारणी": "spray",
    "छिड़काव": "spray",
    "सिंचन": "irrigation",
    "सिंचाई": "irrigation",
    "पाणी": "water irrigation",
    "खत": "fertilizer",
    "उर्वरक": "fertilizer",
    "जीवामृत": "jeevamrut",
    "निमास्त्र": "neemastra",
    "अग्निअस्त्र": "agniastra",
    "भाव": "mandi price",
    "बाजारभाव": "mandi price",
    "माती": "soil",
    "मिट्टी": "soil",
    "पाऊस": "rain",
    "बारिश": "rain",
    "नमस्ते": "namaste",
    "नमस्कार": "namaskar",
    "हॅलो": "hello",
    "हेलो": "hello",
}


class ChatAskRequest(BaseModel):
    query: str
    crop: str | None = None
    location: str | None = None
    weatherSummary: str | None = None
    soilPH: float | None = None
    lang: str = "en"
    cropContext: dict[str, Any] | None = None
    history: list[dict[str, str]] | None = None


def _detect_query_lang(text: str, preferred_lang: str) -> str:
    if not re.search(r"[\u0900-\u097F]", text):
        return preferred_lang if preferred_lang in ("en", "hi", "mr") else "en"
    # Distinguish Marathi vs Hindi cues cleanly
    if preferred_lang in ("hi", "mr"):
        marathi_cues = ("आहे", "कधी", "होईल", "कापूस", "कापसा", "कापणी", "भात", "मका", "फवारणी", "शेत", "पीक", "माझे", "काय")
        hindi_cues = ("कब", "होगी", "होगा", "कैसे", "मेरी", "फसल", "धान", "कपास", "मक्का", "छिड़काव", "क्या", "है")
        if any(w in text for w in marathi_cues):
            return "mr"
        if any(w in text for w in hindi_cues):
            return "hi"
        return preferred_lang
    hindi_cues = ("कब", "होगी", "होगा", "कैसे", "मेरी", "फसल", "धान", "कपास", "मक्का", "छिड़काव", "क्या", "है")
    if any(w in text for w in hindi_cues):
        return "hi"
    return "mr"


def _sarvam_translate(text: str, src_code: str, tgt_code: str) -> str | None:
    if not text or src_code == tgt_code:
        return text
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key:
        return None
    payload = json.dumps({
        "input": text[:1850],
        "source_language_code": src_code,
        "target_language_code": tgt_code,
        "model": "sarvam-translate:v1",
    }).encode("utf-8")
    try:
        req = urllib.request.Request(
            "https://api.sarvam.ai/translate",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "api-subscription-key": api_key,
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data.get("translated_text") or None
    except Exception:
        return None


def _translate_indic_query_to_english(query: str, detected_lang: str) -> str:
    if detected_lang == "en" or not re.search(r"[\u0900-\u097F]", query):
        return query
    translated = _sarvam_translate(query, LANG_CODE_MAP[detected_lang], "en-IN")
    if translated:
        return translated
    # Offline lexicon fallback if Sarvam API unreachable
    matched = [en for k, en in INDIC_FARM_LEXICON.items() if k in query]
    return " ".join(matched) if matched else query


def _sarvam_chat_rag(
    *,
    raw_query: str,
    english_query: str,
    reply_lang: str,
    passages: list[dict[str, Any]],
    req: ChatAskRequest,
) -> str | None:
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key:
        return None

    lang_name = {"en": "simple English", "hi": "simple everyday Hindi (Devanagari)", "mr": "simple everyday Marathi (Devanagari)"}.get(
        reply_lang, "simple English"
    )
    today_str = datetime.now().strftime("%d %B %Y")
    ctx = req.cropContext or {}
    ctx_parts = [f"Current Date: {today_str}"]
    if req.crop:
        ctx_parts.append(f"Selected Crop: {req.crop}")
    if ctx.get("sowingDate"):
        ctx_parts.append(f"Sowing Date: {ctx['sowingDate']} (Stage: {ctx.get('stage') or 'Active'}, Days Left: {ctx.get('daysLeft')})")
    if req.location:
        ctx_parts.append(f"Farmer Location: {req.location}")
    if req.soilPH is not None:
        ctx_parts.append(f"Soil pH: {req.soilPH}")
    if req.weatherSummary:
        ctx_parts.append(f"Live Weather: {req.weatherSummary}")

    rag_snippets = "\n".join(
        f"- [{p.get('category', 'Guide')}] {p.get('title', '')}: {p.get('body', '')}"
        for p in passages[:3]
        if p.get("score", 0) >= 0.08
    )

    system_prompt = (
        "You are FarmMind Helper, a friendly, practical farming assistant speaking directly to an Indian farmer. "
        f"Always reply ONLY in {lang_name}. "
        "Directly answer the farmer's exact question in 2 to 4 short, clear sentences using simple everyday words. "
        "Do NOT dump unrelated crop schedules when they just greet you or ask a specific question. "
        "Do NOT use markdown stars (**), bullet symbols, hashes, slashes like ml/L (write 'ml per liter'), or brackets. "
        "Make the reply sound warm and natural when read aloud by voice. "
        "Use the farmer's context (month, location, crop) accurately—for example, Kharif cotton is sown in June-July monsoon, not winter December."
    )

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for item in (req.history or [])[-4:]:
        role = "assistant" if item.get("sender") == "ai" else "user"
        txt = str(item.get("text") or "").strip()
        if txt:
            messages.append({"role": role, "content": txt[:400]})

    user_prompt = (
        "Farmer Context:\n"
        + " | ".join(ctx_parts)
        + (f"\n\nVerified Knowledge Snippets:\n{rag_snippets}" if rag_snippets else "")
        + f"\n\nFarmer Question: {raw_query.strip()}"
        + (f"\n(Meaning in English: {english_query.strip()})" if english_query.strip().lower() != raw_query.strip().lower() else "")
    )
    messages.append({"role": "user", "content": user_prompt})

    payload = json.dumps({
        "model": "sarvam-105b-conversations",
        "messages": messages,
        "temperature": 0.25,
        "max_tokens": 260,
    }).encode("utf-8")

    try:
        http_req = urllib.request.Request(
            "https://api.sarvam.ai/v1/chat/completions",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "api-subscription-key": api_key,
            },
            method="POST",
        )
        with urllib.request.urlopen(http_req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        content = (data.get("choices") or [{}])[0].get("message", {}).get("content") or ""
        cleaned = re.sub(r"[*#`]+", "", content).strip()
        return cleaned or None
    except Exception:
        return None


@router.post("/ask")
def ask_rag_assistant(req: ChatAskRequest):
    detected_in_lang = _detect_query_lang(req.query, req.lang)
    reply_lang = detected_in_lang if re.search(r"[\u0900-\u097F]", req.query) else (req.lang if req.lang in ("en", "hi", "mr") else "en")

    english_query = _translate_indic_query_to_english(req.query, detected_in_lang)
    passages = retrieve_passages(english_query, crop=req.crop, top_k=3)
    rag_res = answer_query(
        query=english_query,
        crop=req.crop,
        location=req.location,
        weather_summary=req.weatherSummary,
        soil_ph=req.soilPH,
        crop_context=req.cropContext,
    )

    llm_answer = _sarvam_chat_rag(
        raw_query=req.query,
        english_query=english_query,
        reply_lang=reply_lang,
        passages=passages,
        req=req,
    )

    if llm_answer:
        final_answer = llm_answer
        was_translated = reply_lang in ("hi", "mr")
        tag = f"FarmMind AI • {passages[0]['category']}" if passages and passages[0].get("score", 0) >= 0.14 else "FarmMind AI"
    else:
        final_answer = rag_res["answer"]
        was_translated = False
        if reply_lang in ("hi", "mr"):
            tr = _sarvam_translate(rag_res["answer"], "en-IN", LANG_CODE_MAP[reply_lang])
            if tr:
                final_answer = tr
                was_translated = True
        tag = rag_res["tag"]

    return {
        "answer": final_answer,
        "englishAnswer": llm_answer or rag_res["answer"],
        "englishQuery": english_query,
        "translated": was_translated,
        "lang": reply_lang,
        "tag": tag,
        "sources": rag_res["sources"],
    }


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_json_loads(raw: str, default: Any):
    try:
        return json.loads(raw) if raw else default
    except Exception:
        return default


def _translate_output(text: str, lang: str) -> str:
    if lang in ("hi", "mr") and text:
        tr = _sarvam_translate(text, "en-IN", LANG_CODE_MAP[lang])
        if tr:
            return tr
    return text


def _serialize_message(msg: ChatMessageModel) -> dict[str, Any]:
    return {
        "id": msg.id,
        "threadId": msg.thread_id,
        "sender": msg.sender,
        "messageType": msg.message_type,
        "text": msg.text,
        "tag": msg.tag,
        "imageDataUrl": msg.image_data_url or "",
        "metadata": _safe_json_loads(msg.metadata_json, {}),
        "createdAt": msg.created_at,
    }


def _serialize_thread(thread: ChatThreadModel, message_count: int | None = None) -> dict[str, Any]:
    return {
        "id": thread.id,
        "cropId": thread.crop_id,
        "cropName": thread.crop_name,
        "title": thread.title,
        "stage": thread.stage,
        "baselineDisease": thread.baseline_disease,
        "baselineSeverity": thread.baseline_severity,
        "latestDisease": thread.latest_disease,
        "latestLabel": thread.latest_label,
        "latestSeverity": thread.latest_severity,
        "latestConfidence": thread.latest_confidence,
        "scanCount": thread.scan_count,
        "locationLabel": thread.location_label,
        "followupAnswers": _safe_json_loads(thread.followup_answers_json, {}),
        "messageCount": message_count if message_count is not None else len(thread.messages or []),
        "createdAt": thread.created_at,
        "updatedAt": thread.updated_at,
    }


def _resolve_user_location(db: Session, user: UserModel, crop_id: str | None = None, explicit_location: str = "") -> tuple[str, float | None, float | None]:
    if crop_id:
        crop_row = db.get(CropModel, crop_id)
        if crop_row and crop_row.owner_id == user.id:
            farm_row = db.get(FarmModel, crop_row.farm_id)
            if farm_row:
                label = explicit_location or ", ".join(
                    p for p in (farm_row.village, farm_row.taluka, farm_row.district, farm_row.state) if p
                )
                return label or farm_row.formatted_location or "Maharashtra, India", farm_row.latitude, farm_row.longitude

    first_farm = db.scalars(
        select(FarmModel).where(FarmModel.owner_id == user.id).order_by(FarmModel.created_at.asc())
    ).first()
    if first_farm:
        label = explicit_location or ", ".join(
            p for p in (first_farm.village, first_farm.taluka, first_farm.district, first_farm.state) if p
        )
        if label:
            return label, first_farm.latitude, first_farm.longitude

    user_label = explicit_location or ", ".join(
        p for p in (user.village, user.taluka, user.district, user.state) if p
    )
    return user_label or user.formatted_location or "Maharashtra, India", user.latitude, user.longitude


class ThreadCreateRequest(BaseModel):
    cropId: str | None = None
    crop: str = "Cotton"
    name: str = "Leaf Observation"
    label: str = ""
    type: str = "Disease"
    pathogen: str = ""
    confidence: float = 0.0
    severity: float = 0.0
    severityLabel: str = "None"
    lesionCount: int = 0
    chemical: str = ""
    organic: str = ""
    fertilizer: str = ""
    precautions: str = ""
    symptoms: str = ""
    imageDataUrl: str = ""
    locationLabel: str = ""
    lang: str = "en"


class ThreadMessageRequest(BaseModel):
    text: str
    lang: str = "en"


def _scan_dict_from_thread(thread: ChatThreadModel) -> dict[str, Any]:
    tx = DISEASE_TREATMENTS.get(thread.latest_label, {})
    return {
        "crop": thread.crop_name,
        "name": thread.latest_disease or tx.get("name") or "Leaf Observation",
        "label": thread.latest_label,
        "type": tx.get("type") or ("Healthy" if "healthy" in (thread.latest_disease or "").lower() else "Disease"),
        "pathogen": tx.get("pathogen") or "",
        "confidence": thread.latest_confidence,
        "severity": thread.latest_severity,
        "chemical": tx.get("chemical") or "",
        "organic": tx.get("organic") or "",
        "fertilizer": tx.get("fertilizer") or "",
        "precautions": tx.get("precautions") or "",
        "symptoms": tx.get("symptoms") or "",
    }


@router.get("/threads")
def list_chat_threads(
    crop_id: str | None = Query(default=None),
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(ChatThreadModel).where(ChatThreadModel.owner_id == user.id)
    if crop_id:
        stmt = stmt.where(ChatThreadModel.crop_id == crop_id)
    rows = db.scalars(stmt.order_by(ChatThreadModel.updated_at.desc())).all()
    return {"threads": [_serialize_thread(t) for t in rows]}


@router.post("/threads")
def create_diagnostic_thread(
    req: ThreadCreateRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = _now_iso()
    thread_id = f"chat-{uuid.uuid4().hex[:12]}"
    loc_label, _lat, _lng = _resolve_user_location(db, user, req.cropId, req.locationLabel)

    tx = DISEASE_TREATMENTS.get(req.label, {})
    scan_payload = {
        "crop": req.crop or "Cotton",
        "name": req.name or tx.get("name") or "Leaf Observation",
        "label": req.label,
        "type": req.type or tx.get("type") or "Disease",
        "pathogen": req.pathogen or tx.get("pathogen") or "",
        "confidence": float(req.confidence or 0),
        "severity": float(req.severity or 0),
        "severityLabel": req.severityLabel or ("None" if float(req.severity or 0) == 0 else "Moderate"),
        "lesionCount": int(req.lesionCount or 0),
        "chemical": req.chemical or tx.get("chemical") or "",
        "organic": req.organic or tx.get("organic") or "",
        "fertilizer": req.fertilizer or tx.get("fertilizer") or "",
        "precautions": req.precautions or tx.get("precautions") or "",
        "symptoms": req.symptoms or tx.get("symptoms") or "",
    }

    thread = ChatThreadModel(
        id=thread_id,
        owner_id=user.id,
        crop_id=req.cropId,
        crop_name=scan_payload["crop"],
        title=f"{scan_payload['crop']} • {scan_payload['name']}",
        stage="awaiting_followup",
        baseline_disease=scan_payload["name"],
        baseline_severity=scan_payload["severity"],
        latest_disease=scan_payload["name"],
        latest_label=scan_payload["label"],
        latest_severity=scan_payload["severity"],
        latest_confidence=scan_payload["confidence"],
        scan_count=1,
        followup_answers_json=json.dumps({"initialScan": scan_payload}),
        location_label=loc_label,
        created_at=now,
        updated_at=now,
    )

    user_msg = ChatMessageModel(
        id=f"msg-{uuid.uuid4().hex[:12]}",
        thread_id=thread_id,
        sender="user",
        message_type="diagnosis",
        text=f"Scanned {scan_payload['crop']} leaf ({scan_payload['name']}, {scan_payload['severity']:.1f}% severity).",
        tag="Leaf Scan",
        image_data_url=(req.imageDataUrl or "")[:300000],
        metadata_json=json.dumps(
            {
                "disease": scan_payload["name"],
                "severity": scan_payload["severity"],
                "confidence": scan_payload["confidence"],
            }
        ),
        created_at=now,
    )

    ai_bundle = build_diagnosis_message_bundle(scan_payload)
    reply_lang = req.lang if req.lang in ("en", "hi", "mr") else (user.preferred_language or "en")
    ai_text = _translate_output(ai_bundle["text"], reply_lang)
    ai_msg = ChatMessageModel(
        id=f"msg-{uuid.uuid4().hex[:12]}",
        thread_id=thread_id,
        sender="ai",
        message_type=ai_bundle["message_type"],
        text=ai_text,
        tag=ai_bundle["tag"],
        image_data_url="",
        metadata_json=json.dumps(ai_bundle["metadata"]),
        created_at=_now_iso(),
    )

    db.add(thread)
    db.add(user_msg)
    db.add(ai_msg)
    db.commit()
    db.refresh(thread)
    return {
        "thread": _serialize_thread(thread, message_count=2),
        "messages": [_serialize_message(user_msg), _serialize_message(ai_msg)],
    }


@router.post("/threads/from-image")
async def create_thread_from_image(
    file: UploadFile = File(...),
    crop: str | None = Form(default=None),
    cropId: str | None = Form(default=None),
    lang: str = Form(default="en"),
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image upload")

    try:
        leaf_check = validate_leaf_image(image_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}") from exc
    if not leaf_check["isValid"]:
        raise HTTPException(status_code=422, detail=leaf_check["reason"])

    try:
        prediction = predict_disease(image_bytes, crop_hint=crop)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}") from exc

    severity_info = estimate_leaf_severity(image_bytes, condition_label=prediction["label"])
    severity = 0.0 if prediction["type"] == "Healthy" else float(severity_info["severityPct"])
    severity_label = "None" if prediction["type"] == "Healthy" else severity_info["severityLabel"]

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    scan_id = f"scan-{int(time.time() * 1000)}"
    db.add(
        ScanRecordModel(
            id=scan_id,
            owner_id=user.id,
            crop_id=cropId,
            crop_name=prediction["crop"],
            disease_name=prediction["name"],
            label=prediction["label"],
            scan_type=prediction["type"],
            confidence=prediction["confidence"],
            severity=severity,
            severity_label=severity_label,
            lesion_count=severity_info["lesionCount"],
            engine=prediction["engine"],
            treatment_logged=prediction["organic"] if prediction["type"] == "Healthy" else prediction["chemical"],
            date=today,
        )
    )
    if cropId:
        crop_row = db.get(CropModel, cropId)
        if crop_row and crop_row.owner_id == user.id:
            crop_row.health_score = max(25, min(98, 100 - round(severity * 0.85)))

    req = ThreadCreateRequest(
        cropId=cropId,
        crop=prediction["crop"],
        name=prediction["name"],
        label=prediction["label"],
        type=prediction["type"],
        pathogen=prediction["pathogen"],
        confidence=prediction["confidence"],
        severity=round(severity, 1),
        severityLabel=severity_label,
        lesionCount=severity_info["lesionCount"],
        chemical=prediction["chemical"],
        organic=prediction["organic"],
        fertilizer=prediction["fertilizer"],
        precautions=prediction["precautions"],
        symptoms=prediction["symptoms"],
        imageDataUrl=make_thumbnail_data_url(image_bytes),
        lang=lang,
    )
    return create_diagnostic_thread(req, user=user, db=db)


@router.get("/threads/{thread_id}")
def get_chat_thread(
    thread_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thread = db.get(ChatThreadModel, thread_id)
    if not thread or thread.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Chat thread not found")
    msgs = db.scalars(
        select(ChatMessageModel)
        .where(ChatMessageModel.thread_id == thread.id)
        .order_by(ChatMessageModel.created_at.asc())
    ).all()
    return {
        "thread": _serialize_thread(thread, message_count=len(msgs)),
        "messages": [_serialize_message(m) for m in msgs],
    }


@router.post("/threads/{thread_id}/message")
async def send_thread_message(
    thread_id: str,
    req: ThreadMessageRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thread = db.get(ChatThreadModel, thread_id)
    if not thread or thread.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Chat thread not found")

    clean_text = req.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    detected_lang = _detect_query_lang(clean_text, req.lang)
    reply_lang = (
        detected_lang
        if re.search(r"[\u0900-\u097F]", clean_text)
        else (req.lang if req.lang in ("en", "hi", "mr") else (user.preferred_language or "en"))
    )
    english_text = _translate_indic_query_to_english(clean_text, detected_lang)

    user_msg = ChatMessageModel(
        id=f"msg-{uuid.uuid4().hex[:12]}",
        thread_id=thread.id,
        sender="user",
        message_type="text",
        text=clean_text,
        tag="Farmer Reply",
        image_data_url="",
        metadata_json="{}",
        created_at=_now_iso(),
    )

    stored_ctx = _safe_json_loads(thread.followup_answers_json, {})
    scan_data = stored_ctx.get("initialScan") or _scan_dict_from_thread(thread)
    loc_label, lat, lng = _resolve_user_location(db, user, thread.crop_id, thread.location_label)

    if thread.stage == "awaiting_followup":
        stores = await fetch_nearby_stores(loc_label, lat, lng)
        ai_bundle = build_treatment_and_stores_bundle(scan_data, english_text, stores, loc_label)
        stored_ctx["followupReply"] = english_text
        thread.followup_answers_json = json.dumps(stored_ctx)
        thread.stage = "treatment_given"
        ai_text = _translate_output(ai_bundle["text"], reply_lang)
        ai_msg = ChatMessageModel(
            id=f"msg-{uuid.uuid4().hex[:12]}",
            thread_id=thread.id,
            sender="ai",
            message_type=ai_bundle["message_type"],
            text=ai_text,
            tag=ai_bundle["tag"],
            image_data_url="",
            metadata_json=json.dumps(ai_bundle["metadata"]),
            created_at=_now_iso(),
        )
    else:
        wants_stores = any(
            w in english_text.lower()
            for w in ("store", "shop", "dealer", "kendra", "nearby", "where to buy", "buy pesticide", "buy fertilizer")
        )
        stores = await fetch_nearby_stores(loc_label, lat, lng) if wants_stores else []
        enriched_query = f"{thread.crop_name} {thread.latest_disease} {english_text}".strip()
        rag_res = answer_query(
            query=enriched_query,
            crop=thread.crop_name,
            location=loc_label,
        )
        answer_text = rag_res["answer"]
        if stores:
            answer_text += "\n\n**Nearby Pesticide & Fertilizer Stores (" + loc_label + "):**\n" + "\n".join(
                f"• **{s['name']}** — {s['address']} ({s['rating']})" for s in stores[:4]
            )
        ai_text = _translate_output(answer_text, reply_lang)
        ai_msg = ChatMessageModel(
            id=f"msg-{uuid.uuid4().hex[:12]}",
            thread_id=thread.id,
            sender="ai",
            message_type="stores" if stores else "text",
            text=ai_text,
            tag="Nearby Agro-Stores" if stores else rag_res["tag"],
            image_data_url="",
            metadata_json=json.dumps(
                {
                    "stores": stores,
                    "sources": rag_res["sources"],
                    "quickReplies": [
                        "Send today's crop photo using camera button",
                        "Show nearby pesticide & fertilizer stores",
                        "Organic Bio-Khaat recipe for recovery",
                    ],
                }
            ),
            created_at=_now_iso(),
        )

    thread.updated_at = _now_iso()
    db.add(user_msg)
    db.add(ai_msg)
    db.commit()
    db.refresh(thread)
    return {
        "thread": _serialize_thread(thread),
        "newMessages": [_serialize_message(user_msg), _serialize_message(ai_msg)],
    }


@router.post("/threads/{thread_id}/image")
async def upload_monitoring_image_in_thread(
    thread_id: str,
    file: UploadFile = File(...),
    note: str = Form(default=""),
    crop: str | None = Form(default=None),
    lang: str = Form(default="en"),
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thread = db.get(ChatThreadModel, thread_id)
    if not thread or thread.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Chat thread not found")

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image upload")

    try:
        leaf_check = validate_leaf_image(image_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}") from exc
    if not leaf_check["isValid"]:
        raise HTTPException(status_code=422, detail=leaf_check["reason"])

    crop_hint = crop or thread.crop_name
    try:
        prediction = predict_disease(image_bytes, crop_hint=crop_hint)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}") from exc

    severity_info = estimate_leaf_severity(image_bytes, condition_label=prediction["label"])
    new_severity = 0.0 if prediction["type"] == "Healthy" else float(severity_info["severityPct"])
    new_sev_label = "None" if prediction["type"] == "Healthy" else severity_info["severityLabel"]

    prev_scan = {
        "crop": thread.crop_name,
        "name": thread.latest_disease,
        "severity": thread.latest_severity,
    }
    new_scan = {
        **prediction,
        "severity": round(new_severity, 1),
        "severityLabel": new_sev_label,
        "lesionCount": severity_info["lesionCount"],
    }

    thumb = make_thumbnail_data_url(image_bytes)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    scan_id = f"scan-{int(time.time() * 1000)}"

    db.add(
        ScanRecordModel(
            id=scan_id,
            owner_id=user.id,
            crop_id=thread.crop_id,
            crop_name=prediction["crop"],
            disease_name=prediction["name"],
            label=prediction["label"],
            scan_type=prediction["type"],
            confidence=prediction["confidence"],
            severity=round(new_severity, 1),
            severity_label=new_sev_label,
            lesion_count=severity_info["lesionCount"],
            engine=prediction["engine"],
            treatment_logged=prediction["organic"] if prediction["type"] == "Healthy" else prediction["chemical"],
            date=today,
        )
    )
    if thread.crop_id:
        crop_row = db.get(CropModel, thread.crop_id)
        if crop_row and crop_row.owner_id == user.id:
            crop_row.health_score = max(25, min(98, 100 - round(new_severity * 0.85)))

    loc_label, lat, lng = _resolve_user_location(db, user, thread.crop_id, thread.location_label)
    stores: list[dict[str, Any]] = []
    if new_severity - float(thread.latest_severity or 0) >= 3.0 or thread.stage == "awaiting_followup":
        stores = await fetch_nearby_stores(loc_label, lat, lng)

    comp = build_monitoring_comparison_bundle(
        prev_scan=prev_scan,
        new_scan=new_scan,
        baseline_severity=thread.baseline_severity,
        stores=stores,
        user_note=note,
    )

    user_msg = ChatMessageModel(
        id=f"msg-{uuid.uuid4().hex[:12]}",
        thread_id=thread.id,
        sender="user",
        message_type="monitoring_scan",
        text=note.strip() or f"Day #{thread.scan_count + 1} crop photo check-in ({prediction['crop']}).",
        tag=f"Photo Check-In #{thread.scan_count + 1}",
        image_data_url=thumb,
        metadata_json=json.dumps(
            {
                "scanId": scan_id,
                "disease": prediction["name"],
                "severity": round(new_severity, 1),
                "confidence": prediction["confidence"],
            }
        ),
        created_at=_now_iso(),
    )

    reply_lang = lang if lang in ("en", "hi", "mr") else (user.preferred_language or "en")
    ai_text = _translate_output(comp["text"], reply_lang)
    ai_msg = ChatMessageModel(
        id=f"msg-{uuid.uuid4().hex[:12]}",
        thread_id=thread.id,
        sender="ai",
        message_type=comp["message_type"],
        text=ai_text,
        tag=comp["tag"],
        image_data_url="",
        metadata_json=json.dumps(comp["metadata"]),
        created_at=_now_iso(),
    )

    thread.stage = "monitoring"
    thread.latest_disease = prediction["name"]
    thread.latest_label = prediction["label"]
    thread.latest_severity = round(new_severity, 1)
    thread.latest_confidence = prediction["confidence"]
    thread.scan_count = int(thread.scan_count or 1) + 1
    thread.updated_at = _now_iso()

    db.add(user_msg)
    db.add(ai_msg)
    db.commit()
    db.refresh(thread)
    return {
        "thread": _serialize_thread(thread),
        "newMessages": [_serialize_message(user_msg), _serialize_message(ai_msg)],
    }


@router.delete("/threads/{thread_id}")
def delete_chat_thread(
    thread_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thread = db.get(ChatThreadModel, thread_id)
    if not thread or thread.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Chat thread not found")
    db.delete(thread)
    db.commit()
    return {"deleted": True, "id": thread_id}


# --- Persistent FarmMind AI Assistant Multi-Chat History ---

def _serialize_assistant_thread(th: AssistantThreadModel) -> dict[str, Any]:
    return {
        "id": th.id,
        "ownerId": th.owner_id,
        "cropName": th.crop_name,
        "title": th.title,
        "createdAt": th.created_at,
        "updatedAt": th.updated_at,
        "messages": [
            {
                "id": m.id,
                "sender": m.sender,
                "text": m.text,
                "tag": m.tag,
                "createdAt": m.created_at,
            }
            for m in (th.messages or [])
        ],
    }


class AssistantThreadCreate(BaseModel):
    id: str | None = None
    cropName: str = "Cotton"
    title: str = "New Chat"


@router.get("/assistant/threads")
def list_assistant_threads(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(AssistantThreadModel)
        .where(AssistantThreadModel.owner_id == user.id)
        .order_by(AssistantThreadModel.updated_at.desc())
        .limit(80)
    ).all()
    return {"threads": [_serialize_assistant_thread(r) for r in rows]}


@router.post("/assistant/threads")
def create_or_get_assistant_thread(
    req: AssistantThreadCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now_iso = _now_iso()
    th_id = (req.id or f"assist-{uuid.uuid4().hex[:12]}").strip()
    existing = db.get(AssistantThreadModel, th_id)
    if existing is not None:
        if existing.owner_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied")
        return {"thread": _serialize_assistant_thread(existing)}

    th = AssistantThreadModel(
        id=th_id,
        owner_id=user.id,
        crop_name=(req.cropName or "Cotton")[:64],
        title=(req.title or "New Chat")[:160],
        created_at=now_iso,
        updated_at=now_iso,
    )
    db.add(th)
    db.commit()
    db.refresh(th)
    return {"thread": _serialize_assistant_thread(th)}


@router.get("/assistant/threads/{thread_id}")
def get_assistant_thread(
    thread_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    th = db.get(AssistantThreadModel, thread_id)
    if not th or th.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Assistant chat not found")
    return {"thread": _serialize_assistant_thread(th)}


@router.post("/assistant/threads/{thread_id}/ask")
def ask_inside_assistant_thread(
    thread_id: str,
    req: ChatAskRequest,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now_iso = _now_iso()
    th = db.get(AssistantThreadModel, thread_id)
    if th is None:
        th = AssistantThreadModel(
            id=thread_id,
            owner_id=user.id,
            crop_name=(req.crop or "Cotton")[:64],
            title="New Chat",
            created_at=now_iso,
            updated_at=now_iso,
        )
        db.add(th)
        db.flush()
    elif th.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    # Build recent DB conversation history automatically if client didn't pass explicit list
    effective_history = req.history or [
        {"sender": m.sender, "text": m.text}
        for m in (th.messages or [])[-4:]
    ]
    req_with_hist = req.model_copy(update={"history": effective_history})
    ai_res = ask_rag_assistant(req_with_hist)

    user_msg = AssistantMessageModel(
        id=f"amsg-{uuid.uuid4().hex[:12]}",
        thread_id=th.id,
        sender="user",
        text=req.query.strip(),
        tag="",
        created_at=now_iso,
    )
    ai_msg = AssistantMessageModel(
        id=f"amsg-{uuid.uuid4().hex[:12]}",
        thread_id=th.id,
        sender="ai",
        text=ai_res["answer"],
        tag=ai_res["tag"],
        created_at=_now_iso(),
    )
    if not th.title or th.title == "New Chat":
        clean_title = " ".join(req.query.strip().split())
        th.title = (clean_title[:56] + ("..." if len(clean_title) > 56 else "")) or "New Chat"
    if req.crop:
        th.crop_name = req.crop[:64]
    th.updated_at = ai_msg.created_at

    db.add(user_msg)
    db.add(ai_msg)
    db.commit()
    db.refresh(th)
    return {
        **ai_res,
        "thread": _serialize_assistant_thread(th),
    }


@router.delete("/assistant/threads/{thread_id}")
def delete_assistant_thread(
    thread_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    th = db.get(AssistantThreadModel, thread_id)
    if not th or th.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Assistant chat not found")
    db.delete(th)
    db.commit()
    return {"deleted": True, "id": thread_id}

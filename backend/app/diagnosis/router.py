from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import sys
import time
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import get_optional_user
from backend.app.core.database import get_db
from backend.app.core.db_models import CropModel, ScanRecordModel, UserModel

AI_ENGINE_DIR = Path(__file__).resolve().parents[3] / "ai-engine"
for sub in ("disease_detection", "severity_estimation"):
    sub_str = str(AI_ENGINE_DIR / sub)
    if sub_str not in sys.path:
        sys.path.insert(0, sub_str)

from inference import get_model_status, predict_disease  # noqa: E402
from analyzer import estimate_leaf_severity, validate_leaf_image  # noqa: E402

router = APIRouter(prefix="/api/v1/diagnosis", tags=["diagnosis"])


@router.get("/model-info")
def model_info():
    return get_model_status()


@router.get("/scans")
def list_scans(
    user: UserModel | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    if user is None:
        return {"scans": []}
    rows = db.scalars(
        select(ScanRecordModel)
        .where(ScanRecordModel.owner_id == user.id)
        .order_by(ScanRecordModel.created_at.desc())
        .limit(50)
    ).all()
    return {
        "scans": [
            {
                "id": s.id,
                "cropId": s.crop_id,
                "crop": s.crop_name,
                "disease": s.disease_name,
                "label": s.label,
                "type": s.scan_type,
                "confidence": s.confidence,
                "severity": s.severity,
                "severityLabel": s.severity_label,
                "lesionCount": s.lesion_count,
                "engine": s.engine,
                "treatmentLogged": s.treatment_logged,
                "date": s.date,
            }
            for s in rows
        ]
    }


@router.post("/analyze")
async def analyze_leaf_image(
    file: UploadFile = File(...),
    crop: str | None = Form(default=None),
    cropId: str | None = Form(default=None),
    user: UserModel | None = Depends(get_optional_user),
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
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}") from exc

    severity_info = estimate_leaf_severity(image_bytes, condition_label=prediction["label"])
    severity = 0.0 if prediction["type"] == "Healthy" else severity_info["severityPct"]
    severity_label = "None" if prediction["type"] == "Healthy" else severity_info["severityLabel"]

    scan_id = f"scan-{int(time.time() * 1000)}"
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    if user is not None:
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
        db.commit()

    return {
        "scanId": scan_id,
        "id": prediction["label"].lower().replace("___", "-"),
        "label": prediction["label"],
        "crop": prediction["crop"],
        "name": prediction["name"],
        "type": prediction["type"],
        "pathogen": prediction["pathogen"],
        "confidence": prediction["confidence"],
        "severity": round(severity, 1),
        "severityLabel": severity_label,
        "severityDetails": severity_info,
        "symptoms": prediction["symptoms"],
        "chemical": prediction["chemical"],
        "organic": prediction["organic"],
        "precautions": prediction["precautions"],
        "fertilizer": prediction["fertilizer"],
        "rotation": prediction["rotation"],
        "secondaryPest": prediction["secondaryPest"],
        "topPredictions": prediction["topPredictions"],
        "engine": f"{prediction['engine']} + OpenCV HSV",
        "latencyMs": prediction["latencyMs"],
    }

from __future__ import annotations

from datetime import datetime, timezone
import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.auth.router import serialize_user
from backend.app.auth.security import get_current_user, hash_password
from backend.app.core.database import get_db
from backend.app.core.db_models import (
    AssistantMessageModel,
    AssistantThreadModel,
    ChatThreadModel,
    CommunityPostModel,
    CropModel,
    FarmModel,
    ReminderModel,
    ScanRecordModel,
    SyncOperationModel,
    UserModel,
)
from backend.app.farms.router import serialize_farm

router = APIRouter(prefix="/api/v1/sync", tags=["synchronization"])


class SyncOperation(BaseModel):
    id: str
    type: str
    targetId: str | None = None
    recordId: str | None = None
    summary: str = ""
    payload: dict[str, Any] = Field(default_factory=dict)


class SyncPushRequest(BaseModel):
    userId: str
    operations: list[SyncOperation] = Field(default_factory=list)


@router.get("/health")
def sync_health():
    return {"confirmed": True, "status": "connected"}


def _ensure_user(db: Session, user_id: str) -> UserModel:
    user = db.get(UserModel, user_id)
    if user is None:
        user = UserModel(
            id=user_id,
            username=user_id,
            full_name="Synced Farmer",
            password_hash=hash_password("synced-offline"),
        )
        db.add(user)
        db.flush()
    return user


@router.post("/push")
def push_sync_operations(req: SyncPushRequest, db: Session = Depends(get_db)):
    """
    Atomically applies queued offline operations within a single ACID database transaction.
    If any operation fails validation or integrity constraints, the entire batch rolls back.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    synced_ids: list[str] = []

    try:
        for op in req.operations:
            target = op.targetId or op.recordId or ""
            existing = db.scalar(
                select(SyncOperationModel).where(
                    SyncOperationModel.user_id == req.userId,
                    SyncOperationModel.op_id == op.id,
                )
            )
            if existing is None:
                db.add(
                    SyncOperationModel(
                        op_id=op.id,
                        user_id=req.userId,
                        op_type=op.type,
                        target_id=target,
                        summary=op.summary,
                        payload_json=json.dumps(op.payload),
                        synced_at=now_iso,
                    )
                )
            else:
                existing.op_type = op.type
                existing.target_id = target
                existing.summary = op.summary
                existing.payload_json = json.dumps(op.payload)
                existing.synced_at = now_iso

            payload = op.payload or {}
            if op.type == "REGISTER_USER" and isinstance(payload, dict):
                _ensure_user(db, req.userId)

            elif op.type == "UPDATE_LOCATION" and isinstance(payload, dict):
                user = _ensure_user(db, req.userId)
                user.state = str(payload.get("state") or user.state)
                user.district = str(payload.get("district") or user.district)
                user.taluka = str(payload.get("taluka") or user.taluka)
                user.village = str(payload.get("village") or user.village)
                user.latitude = payload.get("latitude", user.latitude)
                user.longitude = payload.get("longitude", user.longitude)
                parts = [p for p in (user.village, user.taluka, user.district, user.state) if p]
                user.formatted_location = ", ".join(dict.fromkeys(parts))

            elif op.type == "CREATE_FARM" and isinstance(payload, dict):
                _ensure_user(db, req.userId)
                farm_id = str(payload.get("id") or target)
                if farm_id and db.get(FarmModel, farm_id) is None:
                    loc = payload.get("location") or {}
                    db.add(
                        FarmModel(
                            id=farm_id,
                            owner_id=req.userId,
                            name=str(payload.get("name") or "Farm"),
                            area=str(payload.get("area") or "2.0 Acres"),
                            soil_type=str(payload.get("soilType") or "Black Cotton Soil"),
                            soil_ph=float(payload.get("soilPH") or 6.8),
                            state=str(loc.get("state") or ""),
                            district=str(loc.get("district") or ""),
                            taluka=str(loc.get("taluka") or ""),
                            village=str(loc.get("village") or ""),
                            formatted_location=str(payload.get("village") or ""),
                        )
                    )
                    db.flush()

            elif op.type == "UPDATE_FARM" and isinstance(payload, dict) and target:
                farm = db.get(FarmModel, target)
                if farm is not None and farm.owner_id == req.userId:
                    for attr, key in [
                        ("name", "name"),
                        ("area", "area"),
                        ("soil_type", "soilType"),
                        ("nitrogen", "nitrogen"),
                        ("phosphorus", "phosphorus"),
                        ("potassium", "potassium"),
                    ]:
                        if payload.get(key) is not None:
                            setattr(farm, attr, str(payload[key]))
                    if payload.get("soilPH") is not None:
                        farm.soil_ph = float(payload["soilPH"])

            elif op.type == "CREATE_CROP" and isinstance(payload, dict):
                _ensure_user(db, req.userId)
                crop_id = str(payload.get("id") or target)
                farm_id = str(payload.get("farmId") or "")
                if not farm_id:
                    fallback_farm = db.scalars(
                        select(FarmModel).where(FarmModel.owner_id == req.userId).order_by(FarmModel.created_at.desc())
                    ).first()
                    if fallback_farm is not None:
                        farm_id = fallback_farm.id
                if crop_id and farm_id and db.get(CropModel, crop_id) is None and db.get(FarmModel, farm_id):
                    db.add(
                        CropModel(
                            id=crop_id,
                            farm_id=farm_id,
                            owner_id=req.userId,
                            name=str(payload.get("name") or "Cotton"),
                            variety=str(payload.get("variety") or ""),
                            sowing_date=str(payload.get("sowingDate") or ""),
                            area=str(payload.get("area") or ""),
                        )
                    )
                    db.flush()

            elif op.type == "UPDATE_CROP" and isinstance(payload, dict) and target:
                crop = db.get(CropModel, target)
                if crop is not None and crop.owner_id == req.userId:
                    if payload.get("name") is not None:
                        crop.name = str(payload["name"])
                    if payload.get("variety") is not None:
                        crop.variety = str(payload["variety"])
                    if payload.get("sowingDate") is not None:
                        crop.sowing_date = str(payload["sowingDate"])
                    if payload.get("area") is not None:
                        crop.area = str(payload["area"])
                    if payload.get("healthScore") is not None:
                        crop.health_score = int(payload["healthScore"])

            elif op.type == "DELETE_CROP" and target:
                crop = db.get(CropModel, target)
                if crop is not None and crop.owner_id == req.userId:
                    db.delete(crop)

            elif op.type == "LOG_SCAN" and isinstance(payload, dict):
                _ensure_user(db, req.userId)
                scan_id = str(payload.get("id") or target or op.id)
                if db.get(ScanRecordModel, scan_id) is None:
                    db.add(
                        ScanRecordModel(
                            id=scan_id,
                            owner_id=req.userId,
                            crop_id=payload.get("cropId"),
                            crop_name=str(payload.get("crop") or "Cotton"),
                            disease_name=str(payload.get("disease") or "Scan"),
                            scan_type=str(payload.get("type") or "Disease"),
                            confidence=float(payload.get("confidence") or 0.0),
                            severity=float(payload.get("severity") or 0.0),
                            treatment_logged=str(payload.get("treatmentLogged") or ""),
                            date=str(payload.get("date") or now_iso[:10]),
                        )
                    )
                    cid = payload.get("cropId")
                    if cid:
                        crop_row = db.get(CropModel, cid)
                        if crop_row is not None and crop_row.owner_id == req.userId:
                            sev = float(payload.get("severity") or 0.0)
                            crop_row.health_score = max(25, min(98, 100 - round(sev * 0.85)))

            elif op.type == "CREATE_POST" and isinstance(payload, dict):
                post_id = str(payload.get("id") or target or op.id)
                if db.get(CommunityPostModel, post_id) is None:
                    db.add(
                        CommunityPostModel(
                            id=post_id,
                            owner_id=req.userId,
                            author=str(payload.get("author") or "Farmer"),
                            crop=str(payload.get("crop") or "General"),
                            text=str(payload.get("text") or op.summary),
                        )
                    )

            elif op.type == "ADD_REMINDER" and isinstance(payload, dict):
                _ensure_user(db, req.userId)
                rem_id = str(payload.get("id") or target or op.id)
                if db.get(ReminderModel, rem_id) is None:
                    db.add(
                        ReminderModel(
                            id=rem_id,
                            owner_id=req.userId,
                            title=str(payload.get("title") or op.summary),
                            category=str(payload.get("category") or "Monitoring"),
                            due=str(payload.get("due") or "Today"),
                            done=bool(payload.get("done", False)),
                        )
                    )

            elif op.type == "TOGGLE_REMINDER" and target:
                rem = db.get(ReminderModel, target)
                if rem is not None and rem.owner_id == req.userId:
                    rem.done = not rem.done

            elif op.type == "SAVE_ASSISTANT_THREAD" and isinstance(payload, dict):
                _ensure_user(db, req.userId)
                th_id = str(payload.get("id") or target)
                if th_id:
                    th = db.get(AssistantThreadModel, th_id)
                    if th is None:
                        th = AssistantThreadModel(
                            id=th_id,
                            owner_id=req.userId,
                            crop_name=str(payload.get("cropName") or "Cotton"),
                            title=str(payload.get("title") or "New Chat")[:160],
                            created_at=str(payload.get("createdAt") or now_iso),
                            updated_at=str(payload.get("updatedAt") or now_iso),
                        )
                        db.add(th)
                        db.flush()
                    elif th.owner_id == req.userId:
                        if payload.get("title"):
                            th.title = str(payload["title"])[:160]
                        if payload.get("updatedAt"):
                            th.updated_at = str(payload["updatedAt"])
                    if th.owner_id == req.userId:
                        for idx, m in enumerate(payload.get("messages") or []):
                            mid = str(m.get("id") or f"{th_id}-m{idx}")
                            if db.get(AssistantMessageModel, mid) is None:
                                db.add(
                                    AssistantMessageModel(
                                        id=mid,
                                        thread_id=th_id,
                                        sender=str(m.get("sender") or "user"),
                                        text=str(m.get("text") or ""),
                                        tag=str(m.get("tag") or ""),
                                        created_at=str(m.get("createdAt") or now_iso),
                                    )
                                )

            elif op.type == "DELETE_ASSISTANT_THREAD" and target:
                th = db.get(AssistantThreadModel, target)
                if th is not None and th.owner_id == req.userId:
                    db.delete(th)

            synced_ids.append(op.id)

        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"ACID consistency constraint violation: {exc.orig}") from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Transaction rolled back atomically: {exc}") from exc

    return {
        "confirmed": True,
        "userId": req.userId,
        "syncedCount": len(synced_ids),
        "syncedIds": synced_ids,
        "syncedAt": now_iso,
    }


@router.get("/state/{user_id}")
def get_user_sync_state(user_id: str, db: Session = Depends(get_db)):
    user = db.get(UserModel, user_id)
    op_rows = db.scalars(
        select(SyncOperationModel)
        .where(SyncOperationModel.user_id == user_id)
        .order_by(SyncOperationModel.synced_at.desc())
        .limit(50)
    ).all()

    return {
        "userId": user_id,
        "location": {
            "state": user.state,
            "district": user.district,
            "taluka": user.taluka,
            "village": user.village,
            "latitude": user.latitude,
            "longitude": user.longitude,
        } if user else None,
        "operations": [
            {
                "op_id": r.op_id,
                "op_type": r.op_type,
                "target_id": r.target_id,
                "summary": r.summary,
                "synced_at": r.synced_at,
            }
            for r in op_rows
        ],
    }


@router.get("/pull")
def pull_user_snapshot(
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the farmer's full relational state for cross-device Web & Android hydration."""
    farms = db.scalars(
        select(FarmModel).where(FarmModel.owner_id == user.id).order_by(FarmModel.created_at.asc())
    ).all()
    scans = db.scalars(
        select(ScanRecordModel).where(ScanRecordModel.owner_id == user.id).order_by(ScanRecordModel.created_at.desc()).limit(100)
    ).all()
    reminders = db.scalars(
        select(ReminderModel).where(ReminderModel.owner_id == user.id).order_by(ReminderModel.created_at.desc())
    ).all()
    posts = db.scalars(
        select(CommunityPostModel).order_by(CommunityPostModel.created_at.desc()).limit(30)
    ).all()
    thread_count = len(
        db.scalars(select(ChatThreadModel.id).where(ChatThreadModel.owner_id == user.id)).all()
    )
    assistant_rows = db.scalars(
        select(AssistantThreadModel)
        .where(AssistantThreadModel.owner_id == user.id)
        .order_by(AssistantThreadModel.updated_at.desc())
        .limit(60)
    ).all()
    serialized_assistant_threads = [
        {
            "id": t.id,
            "ownerId": t.owner_id,
            "cropName": t.crop_name,
            "title": t.title,
            "createdAt": t.created_at,
            "updatedAt": t.updated_at,
            "messages": [
                {
                    "id": m.id,
                    "sender": m.sender,
                    "text": m.text,
                    "tag": m.tag,
                    "createdAt": m.created_at,
                }
                for m in (t.messages or [])
            ],
        }
        for t in assistant_rows
    ]

    scans_by_crop: dict[str, list[dict[str, Any]]] = {}
    unlinked_scans: list[dict[str, Any]] = []
    for s in scans:
        item = {
            "id": s.id,
            "date": s.date or s.created_at[:10],
            "crop": s.crop_name,
            "disease": s.disease_name,
            "label": s.label,
            "type": s.scan_type,
            "confidence": s.confidence,
            "severity": s.severity,
            "severityLabel": s.severity_label,
            "treatmentLogged": s.treatment_logged,
            "healthScore": max(25, min(98, 100 - round((s.severity or 0) * 0.85))),
        }
        if s.crop_id:
            scans_by_crop.setdefault(s.crop_id, []).append(item)
        else:
            unlinked_scans.append(item)

    serialized_farms = []
    first_crop_attached = False
    for f in farms:
        sf = serialize_farm(f)
        for c in sf.get("crops", []):
            c_scans = list(scans_by_crop.get(c["id"], []))
            if not first_crop_attached and unlinked_scans and c["name"] == unlinked_scans[0]["crop"]:
                c_scans.extend(unlinked_scans)
                first_crop_attached = True
            c["scans"] = c_scans
            c["treatments"] = [
                {
                    "id": f"tx-{sc['id']}",
                    "date": sc["date"],
                    "crop": sc["crop"],
                    "target": sc["disease"],
                    "product": sc["treatmentLogged"],
                    "kind": "Organic" if sc["type"] == "Healthy" else "Recommended",
                    "status": "Logged",
                }
                for sc in c_scans
                if sc.get("treatmentLogged")
            ]
        serialized_farms.append(sf)

    return {
        "confirmed": True,
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "user": serialize_user(user),
        "farms": serialized_farms,
        "reminders": [
            {"id": r.id, "ownerId": r.owner_id, "title": r.title, "category": r.category, "due": r.due, "done": r.done}
            for r in reminders
        ],
        "communityPosts": [
            {"id": p.id, "author": p.author, "crop": p.crop, "text": p.text, "time": p.time_label, "replies": p.replies}
            for p in posts
        ],
        "chatThreadCount": thread_count,
        "assistantThreads": serialized_assistant_threads,
    }

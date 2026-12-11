from __future__ import annotations

import os
import time
from fastapi import APIRouter, Depends, HTTPException, Response, status
import httpx
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import (
    COOKIE_NAME,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from backend.app.core.database import get_db
from backend.app.core.db_models import ReminderModel, UserModel

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _format_loc(state: str, district: str, taluka: str, village: str) -> str:
    parts = [p.strip() for p in (village, taluka, district, state) if p and p.strip()]
    return ", ".join(dict.fromkeys(parts))


def serialize_user(user: UserModel) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "firebaseUid": user.firebase_uid or "",
        "fullName": user.full_name,
        "age": user.age,
        "mobile": user.mobile,
        "preferredLanguage": user.preferred_language,
        "village": user.formatted_location or _format_loc(user.state, user.district, user.taluka, user.village),
        "location": {
            "state": user.state,
            "district": user.district,
            "taluka": user.taluka,
            "village": user.village,
            "latitude": user.latitude,
            "longitude": user.longitude,
        },
    }


class RegisterRequest(BaseModel):
    fullName: str = Field(..., min_length=1)
    username: str = Field(..., min_length=2)
    age: str = ""
    mobile: str = ""
    password: str = Field(..., min_length=3)
    preferredLanguage: str = "en"
    stateName: str = ""
    state: str = ""
    district: str = ""
    taluka: str = ""
    village: str = ""
    latitude: float | None = None
    longitude: float | None = None


class LoginRequest(BaseModel):
    username: str
    password: str


class LocationPatch(BaseModel):
    state: str = ""
    district: str = ""
    taluka: str = ""
    village: str = ""
    latitude: float | None = None
    longitude: float | None = None


class FirebaseSessionRequest(BaseModel):
    idToken: str = Field(..., min_length=20)
    username: str = ""
    fullName: str = ""
    age: str = ""
    mobile: str = ""
    password: str = ""
    preferredLanguage: str = "en"
    stateName: str = ""
    state: str = ""
    district: str = ""
    taluka: str = ""
    village: str = ""
    latitude: float | None = None
    longitude: float | None = None
    isRegister: bool = False


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=7 * 24 * 3600,
        path="/",
    )


@router.post("/register")
def register(req: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    uname = req.username.strip()
    existing = db.scalar(select(UserModel).where(UserModel.username.ilike(uname)))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists.")

    st = (req.stateName or req.state).strip()
    formatted = _format_loc(st, req.district, req.taluka, req.village)
    user_id = f"user-{int(time.time() * 1000)}"
    user = UserModel(
        id=user_id,
        username=uname,
        full_name=req.fullName.strip(),
        age=str(req.age or ""),
        mobile=req.mobile.strip(),
        password_hash=hash_password(req.password),
        preferred_language=req.preferredLanguage or "en",
        state=st,
        district=req.district.strip(),
        taluka=req.taluka.strip(),
        village=req.village.strip(),
        latitude=req.latitude,
        longitude=req.longitude,
        formatted_location=formatted,
    )
    db.add(user)
    db.add(
        ReminderModel(
            id=f"rem-{int(time.time() * 1000)}",
            owner_id=user_id,
            title="Capture First Leaf Scan for Crop Baseline",
            category="Monitoring",
            due="Today",
            done=False,
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.username)
    _set_auth_cookie(response, token)
    return {"ok": True, "token": token, "user": serialize_user(user)}


@router.post("/login")
def login(req: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(UserModel).where(UserModel.username.ilike(req.username.strip())))
    if user is None or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password.")

    token = create_access_token(user.id, user.username)
    _set_auth_cookie(response, token)
    return {"ok": True, "token": token, "user": serialize_user(user)}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: UserModel = Depends(get_current_user)):
    return {"ok": True, "user": serialize_user(user)}


@router.put("/location")
def update_location(
    patch: LocationPatch,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.state = patch.state.strip()
    user.district = patch.district.strip()
    user.taluka = patch.taluka.strip()
    user.village = patch.village.strip()
    user.latitude = patch.latitude
    user.longitude = patch.longitude
    user.formatted_location = _format_loc(user.state, user.district, user.taluka, user.village)
    db.commit()
    db.refresh(user)
    return {"ok": True, "user": serialize_user(user)}


@router.post("/firebase-session")
async def exchange_firebase_session(
    req: FirebaseSessionRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    fb_key = (os.getenv("VITE_FIREBASE_API_KEY") or os.getenv("FIREBASE_API_KEY") or "").strip()
    if not fb_key:
        raise HTTPException(status_code=503, detail="Firebase API key is not configured on backend.")

    async with httpx.AsyncClient(timeout=8.0) as client:
        lookup_res = await client.post(
            f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={fb_key}",
            json={"idToken": req.idToken},
        )
    if lookup_res.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired Firebase ID token.")

    fb_users = lookup_res.json().get("users") or []
    if not fb_users:
        raise HTTPException(status_code=401, detail="Firebase user not found for token.")

    fb_user = fb_users[0]
    fb_uid = str(fb_user.get("localId") or "").strip()
    fb_email = str(fb_user.get("email") or "").strip()
    fb_display = str(fb_user.get("displayName") or "").strip()
    if not fb_uid:
        raise HTTPException(status_code=401, detail="Missing Firebase UID in verified token.")

    user = db.scalar(select(UserModel).where(UserModel.firebase_uid == fb_uid))
    raw_uname = (req.username or (fb_email.split("@")[0] if fb_email else "")).strip() or f"farmer_{fb_uid[:8]}"

    if user is None:
        existing_by_name = db.scalar(select(UserModel).where(UserModel.username.ilike(raw_uname)))
        if existing_by_name is not None:
            if not existing_by_name.firebase_uid and req.password and verify_password(req.password, existing_by_name.password_hash):
                existing_by_name.firebase_uid = fb_uid
                user = existing_by_name
                db.commit()
                db.refresh(user)
            elif req.isRegister:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists.")
            else:
                # Distinct username if unverified legacy username collided
                raw_uname = f"{raw_uname}_{fb_uid[:6]}"

    if user is None:
        st = (req.stateName or req.state).strip()
        formatted = _format_loc(st, req.district, req.taluka, req.village)
        user_id = f"fb-{fb_uid[:20]}"
        user = UserModel(
            id=user_id,
            username=raw_uname,
            firebase_uid=fb_uid,
            full_name=(req.fullName or fb_display or raw_uname).strip(),
            age=str(req.age or ""),
            mobile=req.mobile.strip(),
            password_hash=hash_password(req.password or fb_uid),
            preferred_language=req.preferredLanguage or "en",
            state=st,
            district=req.district.strip(),
            taluka=req.taluka.strip(),
            village=req.village.strip(),
            latitude=req.latitude,
            longitude=req.longitude,
            formatted_location=formatted,
        )
        db.add(user)
        db.add(
            ReminderModel(
                id=f"rem-{int(time.time() * 1000)}",
                owner_id=user_id,
                title="Capture First Leaf Scan for Crop Baseline",
                category="Monitoring",
                due="Today",
                done=False,
            )
        )
        db.commit()
        db.refresh(user)

    token = create_access_token(user.id, user.username)
    _set_auth_cookie(response, token)
    return {"ok": True, "token": token, "user": serialize_user(user)}

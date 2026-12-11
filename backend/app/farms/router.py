from __future__ import annotations

import time
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import get_current_user
from backend.app.core.database import get_db
from backend.app.core.db_models import CropModel, FarmModel, UserModel

router = APIRouter(prefix="/api/v1/farms", tags=["farms"])


def serialize_crop(c: CropModel) -> dict:
    return {
        "id": c.id,
        "farmId": c.farm_id,
        "name": c.name,
        "variety": c.variety,
        "sowingDate": c.sowing_date,
        "area": c.area,
        "healthScore": c.health_score,
        "nextIrrigation": c.next_irrigation,
        "nextFertilizer": c.next_fertilizer,
    }


def serialize_farm(f: FarmModel) -> dict:
    return {
        "id": f.id,
        "ownerId": f.owner_id,
        "name": f.name,
        "area": f.area,
        "soilType": f.soil_type,
        "soilPH": f.soil_ph,
        "nitrogen": f.nitrogen,
        "phosphorus": f.phosphorus,
        "potassium": f.potassium,
        "village": f.formatted_location or ", ".join(p for p in [f.village, f.taluka, f.district, f.state] if p),
        "location": {
            "state": f.state,
            "district": f.district,
            "taluka": f.taluka,
            "village": f.village,
            "latitude": f.latitude,
            "longitude": f.longitude,
        },
        "crops": [serialize_crop(c) for c in f.crops],
    }


class FarmCreate(BaseModel):
    name: str
    area: str = "2.0 Acres"
    soilType: str = "Black Cotton Soil"
    soilPH: float = 6.8
    village: str = ""
    location: dict = {}


class FarmUpdate(BaseModel):
    name: str | None = None
    area: str | None = None
    soilType: str | None = None
    soilPH: float | None = None
    nitrogen: str | None = None
    phosphorus: str | None = None
    potassium: str | None = None
    village: str | None = None
    location: dict | None = None


@router.get("")
def list_farms(user: UserModel = Depends(get_current_user), db: Session = Depends(get_db)):
    farms = db.scalars(select(FarmModel).where(FarmModel.owner_id == user.id)).all()
    return {"farms": [serialize_farm(f) for f in farms]}


@router.post("")
def create_farm(
    req: FarmCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    loc = req.location or {}
    st = str(loc.get("state") or user.state or "")
    dist = str(loc.get("district") or user.district or "")
    tal = str(loc.get("taluka") or user.taluka or "")
    vil = str(loc.get("village") or req.village or user.village or "")
    formatted = req.village or ", ".join(p for p in [vil, tal, dist, st] if p)

    farm = FarmModel(
        id=f"farm-{int(time.time() * 1000)}",
        owner_id=user.id,
        name=req.name.strip(),
        area=req.area,
        soil_type=req.soilType,
        soil_ph=float(req.soilPH or 6.8),
        state=st,
        district=dist,
        taluka=tal,
        village=vil,
        latitude=loc.get("latitude", user.latitude),
        longitude=loc.get("longitude", user.longitude),
        formatted_location=formatted,
    )
    db.add(farm)
    db.commit()
    db.refresh(farm)
    return {"farm": serialize_farm(farm)}


@router.put("/{farm_id}")
def update_farm(
    farm_id: str,
    patch: FarmUpdate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = db.get(FarmModel, farm_id)
    if farm is None or farm.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Farm not found")

    if patch.name is not None:
        farm.name = patch.name.strip()
    if patch.area is not None:
        farm.area = patch.area
    if patch.soilType is not None:
        farm.soil_type = patch.soilType
    if patch.soilPH is not None:
        farm.soil_ph = float(patch.soilPH)
    if patch.nitrogen is not None:
        farm.nitrogen = patch.nitrogen
    if patch.phosphorus is not None:
        farm.phosphorus = patch.phosphorus
    if patch.potassium is not None:
        farm.potassium = patch.potassium
    if patch.location is not None:
        farm.state = str(patch.location.get("state") or farm.state)
        farm.district = str(patch.location.get("district") or farm.district)
        farm.taluka = str(patch.location.get("taluka") or farm.taluka)
        farm.village = str(patch.location.get("village") or farm.village)
        farm.latitude = patch.location.get("latitude", farm.latitude)
        farm.longitude = patch.location.get("longitude", farm.longitude)
    if patch.village is not None:
        farm.formatted_location = patch.village
    db.commit()
    db.refresh(farm)
    return {"farm": serialize_farm(farm)}


@router.delete("/{farm_id}")
def delete_farm(
    farm_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = db.get(FarmModel, farm_id)
    if farm is None or farm.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Farm not found")
    db.delete(farm)
    db.commit()
    return {"ok": True}

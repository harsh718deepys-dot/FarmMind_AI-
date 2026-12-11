from __future__ import annotations

import time
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import get_current_user
from backend.app.core.database import get_db
from backend.app.core.db_models import CropModel, FarmModel, ReminderModel, UserModel
from backend.app.farms.router import serialize_crop

router = APIRouter(prefix="/api/v1", tags=["crops-tasks"])


class CropCreate(BaseModel):
    farmId: str
    name: str
    variety: str = ""
    sowingDate: str = ""
    area: str = ""


class CropPatch(BaseModel):
    name: str | None = None
    variety: str | None = None
    sowingDate: str | None = None
    area: str | None = None
    healthScore: int | None = None
    nextIrrigation: str | None = None
    nextFertilizer: str | None = None


class TaskCreate(BaseModel):
    title: str
    category: str = "Monitoring"
    due: str = "Today"


@router.post("/crops")
def add_crop(
    req: CropCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = db.get(FarmModel, req.farmId)
    if farm is None or farm.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Target farm not found")

    crop = CropModel(
        id=f"crop-{int(time.time() * 1000)}",
        farm_id=farm.id,
        owner_id=user.id,
        name=req.name.strip(),
        variety=req.variety.strip(),
        sowing_date=req.sowingDate,
        area=req.area,
    )
    db.add(crop)
    db.commit()
    db.refresh(crop)
    return {"crop": serialize_crop(crop)}


@router.patch("/crops/{crop_id}")
def update_crop(
    crop_id: str,
    patch: CropPatch,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    crop = db.get(CropModel, crop_id)
    if crop is None or crop.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Crop not found")

    if patch.name is not None:
        crop.name = patch.name.strip()
    if patch.variety is not None:
        crop.variety = patch.variety.strip()
    if patch.sowingDate is not None:
        crop.sowing_date = patch.sowingDate
    if patch.area is not None:
        crop.area = patch.area
    if patch.healthScore is not None:
        crop.health_score = patch.healthScore
    if patch.nextIrrigation is not None:
        crop.next_irrigation = patch.nextIrrigation
    if patch.nextFertilizer is not None:
        crop.next_fertilizer = patch.nextFertilizer

    db.commit()
    db.refresh(crop)
    return {"crop": serialize_crop(crop)}


@router.delete("/crops/{crop_id}")
def delete_crop(
    crop_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    crop = db.get(CropModel, crop_id)
    if crop is None or crop.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Crop not found")
    db.delete(crop)
    db.commit()
    return {"ok": True}


@router.get("/tasks")
def list_tasks(user: UserModel = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(ReminderModel).where(ReminderModel.owner_id == user.id)).all()
    return {
        "tasks": [
            {"id": r.id, "title": r.title, "category": r.category, "due": r.due, "done": r.done}
            for r in rows
        ]
    }


@router.post("/tasks")
def create_task(
    req: TaskCreate,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = ReminderModel(
        id=f"rem-{int(time.time() * 1000)}",
        owner_id=user.id,
        title=req.title.strip(),
        category=req.category,
        due=req.due,
        done=False,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return {"task": {"id": task.id, "title": task.title, "category": task.category, "due": task.due, "done": task.done}}


@router.patch("/tasks/{task_id}/toggle")
def toggle_task(
    task_id: str,
    user: UserModel = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(ReminderModel, task_id)
    if task is None or task.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Task not found")
    task.done = not task.done
    db.commit()
    return {"ok": True, "done": task.done}

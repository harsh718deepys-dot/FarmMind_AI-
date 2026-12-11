from __future__ import annotations

import time
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import get_optional_user
from backend.app.core.database import get_db
from backend.app.core.db_models import CommunityPostModel, UserModel

router = APIRouter(prefix="/api/v1/community", tags=["community"])

EXPERTS = [
    {"id": 1, "name": "Dr. Rajesh Deshmukh", "role": "Plant Pathologist (ICAR)", "crops": "Cotton & Maize", "lang": "Marathi, Hindi, EN", "status": "Available Now", "phone": "+91 1800-180-1551"},
    {"id": 2, "name": "Prof. Sunita Patil", "role": "Rice & Soil Agronomist", "crops": "Paddy & Soil Health", "lang": "Marathi, EN", "status": "Live Meet @ 5:30 PM", "phone": "+91 98909 69897"},
    {"id": 3, "name": "KVK Mentor Desk", "role": "Krishi Vigyan Kendra Helpline", "crops": "All Crops & Pest SOS", "lang": "Hindi, Marathi, EN", "status": "24x7 Toll-Free", "phone": "1800-180-1551"},
]


class PostCreate(BaseModel):
    text: str = Field(..., min_length=2)
    crop: str = "General"
    author: str | None = None


@router.get("/posts")
def list_posts(db: Session = Depends(get_db)):
    posts = db.scalars(
        select(CommunityPostModel).order_by(CommunityPostModel.created_at.desc()).limit(50)
    ).all()
    return {
        "posts": [
            {
                "id": p.id,
                "author": p.author,
                "crop": p.crop,
                "text": p.text,
                "time": p.time_label,
                "replies": p.replies,
            }
            for p in posts
        ]
    }


@router.post("/posts")
def create_post(
    req: PostCreate,
    user: UserModel | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    author_label = req.author
    if not author_label:
        if user is not None:
            loc = user.village or user.district or "Maharashtra"
            author_label = f"{user.full_name} ({loc})"
        else:
            author_label = "Farmer"

    post = CommunityPostModel(
        id=f"post-{int(time.time() * 1000)}",
        owner_id=user.id if user else None,
        author=author_label,
        crop=req.crop or "General",
        text=req.text.strip(),
        time_label="Just now",
        replies=0,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return {
        "post": {
            "id": post.id,
            "author": post.author,
            "crop": post.crop,
            "text": post.text,
            "time": post.time_label,
            "replies": post.replies,
        }
    }


@router.get("/experts")
def list_experts():
    return {"experts": EXPERTS}

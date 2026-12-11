from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.security import hash_password
from backend.app.core.db_models import (
    CommunityPostModel,
    CropModel,
    FarmModel,
    ReminderModel,
    UserModel,
)


def seed_initial_data(db: Session) -> None:
    """Seed demo farmer account and starter community posts only if missing."""
    demo_user = db.scalar(select(UserModel).where(UserModel.username == "ramesh"))
    if demo_user is None:
        demo_user = UserModel(
            id="user-demo",
            username="ramesh",
            full_name="Ramesh Patil",
            age="42",
            mobile="9822011223",
            password_hash=hash_password("123"),
            preferred_language="en",
            state="Maharashtra",
            district="Pune",
            taluka="Baramati",
            village="Baramati",
            formatted_location="Baramati, Baramati, Pune, Maharashtra",
        )
        db.add(demo_user)

        demo_farm = FarmModel(
            id="farm-1",
            owner_id="user-demo",
            name="Shivar Plot 1",
            area="3.5 Acres",
            soil_type="Black Cotton Soil",
            soil_ph=6.8,
            nitrogen="Medium (240 kg/ha)",
            phosphorus="Optimal (22 kg/ha)",
            potassium="High (290 kg/ha)",
            state="Maharashtra",
            district="Pune",
            taluka="Baramati",
            village="Baramati",
            formatted_location="Baramati, Pune",
        )
        db.add(demo_farm)

        db.add_all([
            CropModel(
                id="crop-1",
                farm_id="farm-1",
                owner_id="user-demo",
                name="Cotton",
                variety="BG-II Hybrid",
                sowing_date="2026-09-15",
                area="2.0 Acres",
            ),
            CropModel(
                id="crop-2",
                farm_id="farm-1",
                owner_id="user-demo",
                name="Maize",
                variety="Bio-9544",
                sowing_date="2026-10-05",
                area="1.5 Acres",
            ),
            ReminderModel(
                id="rem-1",
                owner_id="user-demo",
                title="Morning Leaf Scan (Day 10 Check)",
                category="Monitoring",
                due="Today, 7:30 AM",
                done=False,
            ),
            ReminderModel(
                id="rem-2",
                owner_id="user-demo",
                title="Skip Irrigation (Rain Forecast 65%)",
                category="Irrigation",
                due="Today",
                done=False,
            ),
        ])

    existing_post = db.scalar(select(CommunityPostModel).limit(1))
    if existing_post is None:
        db.add_all([
            CommunityPostModel(
                id="p1",
                author="Suresh Jadhav (Satara)",
                crop="Cotton",
                text="Used Neemastra @ 30 ml/L early morning — aphids reduced within 3 days without chemical spray.",
                time_label="2h ago",
                replies=4,
            ),
            CommunityPostModel(
                id="p2",
                author="Anita Shinde (Kolhapur)",
                crop="Rice",
                text="Heavy humidity this week. Checking lower paddy leaves for Rice Blast spindle spots.",
                time_label="5h ago",
                replies=7,
            ),
        ])

    db.commit()

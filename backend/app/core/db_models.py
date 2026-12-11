from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, CheckConstraint, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base


def _utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class UserModel(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    firebase_uid: Mapped[str] = mapped_column(String(128), default="", index=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    age: Mapped[str] = mapped_column(String(16), default="")
    mobile: Mapped[str] = mapped_column(String(20), default="")
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(12), default="en")

    state: Mapped[str] = mapped_column(String(80), default="")
    district: Mapped[str] = mapped_column(String(80), default="")
    taluka: Mapped[str] = mapped_column(String(80), default="")
    village: Mapped[str] = mapped_column(String(120), default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    formatted_location: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    farms: Mapped[list["FarmModel"]] = relationship(
        back_populates="owner", cascade="all, delete-orphan"
    )


class FarmModel(Base):
    __tablename__ = "farms"
    __table_args__ = (
        CheckConstraint("soil_ph >= 0.0 AND soil_ph <= 14.0", name="ck_farm_soil_ph_range"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    area: Mapped[str] = mapped_column(String(64), default="2.0 Acres")
    soil_type: Mapped[str] = mapped_column(String(80), default="Black Cotton Soil")
    soil_ph: Mapped[float] = mapped_column(Float, default=6.8)
    nitrogen: Mapped[str] = mapped_column(String(64), default="Not tested")
    phosphorus: Mapped[str] = mapped_column(String(64), default="Not tested")
    potassium: Mapped[str] = mapped_column(String(64), default="Not tested")

    state: Mapped[str] = mapped_column(String(80), default="")
    district: Mapped[str] = mapped_column(String(80), default="")
    taluka: Mapped[str] = mapped_column(String(80), default="")
    village: Mapped[str] = mapped_column(String(120), default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    formatted_location: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    owner: Mapped["UserModel"] = relationship(back_populates="farms")
    crops: Mapped[list["CropModel"]] = relationship(
        back_populates="farm", cascade="all, delete-orphan"
    )


class CropModel(Base):
    __tablename__ = "crops"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    farm_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("farms.id", ondelete="CASCADE"), index=True, nullable=False
    )
    owner_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    variety: Mapped[str] = mapped_column(String(120), default="")
    sowing_date: Mapped[str] = mapped_column(String(32), default="")
    area: Mapped[str] = mapped_column(String(64), default="")
    health_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    next_irrigation: Mapped[str | None] = mapped_column(String(80), nullable=True)
    next_fertilizer: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    farm: Mapped["FarmModel"] = relationship(back_populates="crops")


class ScanRecordModel(Base):
    __tablename__ = "scan_records"
    __table_args__ = (
        CheckConstraint("confidence >= 0.0 AND confidence <= 100.0", name="ck_scan_confidence_range"),
        CheckConstraint("severity >= 0.0 AND severity <= 100.0", name="ck_scan_severity_range"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    crop_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    crop_name: Mapped[str] = mapped_column(String(64), nullable=False)
    disease_name: Mapped[str] = mapped_column(String(120), nullable=False)
    label: Mapped[str] = mapped_column(String(120), default="")
    scan_type: Mapped[str] = mapped_column(String(32), default="Disease")
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    severity: Mapped[float] = mapped_column(Float, default=0.0)
    severity_label: Mapped[str] = mapped_column(String(32), default="None")
    lesion_count: Mapped[int] = mapped_column(Integer, default=0)
    engine: Mapped[str] = mapped_column(String(64), default="MobileNetV3 INT8 TFLite")
    treatment_logged: Mapped[str] = mapped_column(Text, default="")
    date: Mapped[str] = mapped_column(String(32), default="")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)


class ReminderModel(Base):
    __tablename__ = "reminders"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="Monitoring")
    due: Mapped[str] = mapped_column(String(64), default="Today")
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)


class CommunityPostModel(Base):
    __tablename__ = "community_posts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    author: Mapped[str] = mapped_column(String(160), nullable=False)
    crop: Mapped[str] = mapped_column(String(64), default="General")
    text: Mapped[str] = mapped_column(Text, nullable=False)
    time_label: Mapped[str] = mapped_column(String(64), default="Just now")
    replies: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)


class SyncOperationModel(Base):
    __tablename__ = "sync_operations"
    __table_args__ = (UniqueConstraint("user_id", "op_id", name="uq_user_op"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    op_id: Mapped[str] = mapped_column(String(80), nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    op_type: Mapped[str] = mapped_column(String(64), nullable=False)
    target_id: Mapped[str] = mapped_column(String(80), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    payload_json: Mapped[str] = mapped_column(Text, default="{}")
    synced_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)


class ChatThreadModel(Base):
    __tablename__ = "chat_threads"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    crop_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    crop_name: Mapped[str] = mapped_column(String(64), default="Cotton")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    stage: Mapped[str] = mapped_column(String(32), default="awaiting_followup")
    baseline_disease: Mapped[str] = mapped_column(String(120), default="")
    baseline_severity: Mapped[float] = mapped_column(Float, default=0.0)
    latest_disease: Mapped[str] = mapped_column(String(120), default="")
    latest_label: Mapped[str] = mapped_column(String(120), default="")
    latest_severity: Mapped[float] = mapped_column(Float, default=0.0)
    latest_confidence: Mapped[float] = mapped_column(Float, default=0.0)
    scan_count: Mapped[int] = mapped_column(Integer, default=1)
    followup_answers_json: Mapped[str] = mapped_column(Text, default="{}")
    location_label: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)
    updated_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    messages: Mapped[list["ChatMessageModel"]] = relationship(
        back_populates="thread",
        cascade="all, delete-orphan",
        order_by="ChatMessageModel.created_at",
    )


class ChatMessageModel(Base):
    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    thread_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("chat_threads.id", ondelete="CASCADE"), index=True, nullable=False
    )
    sender: Mapped[str] = mapped_column(String(16), nullable=False)
    message_type: Mapped[str] = mapped_column(String(32), default="text")
    text: Mapped[str] = mapped_column(Text, default="")
    tag: Mapped[str] = mapped_column(String(80), default="")
    image_data_url: Mapped[str] = mapped_column(Text, default="")
    metadata_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    thread: Mapped["ChatThreadModel"] = relationship(back_populates="messages")


class AssistantThreadModel(Base):
    __tablename__ = "assistant_threads"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    crop_name: Mapped[str] = mapped_column(String(64), default="Cotton")
    title: Mapped[str] = mapped_column(String(160), default="New Chat")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)
    updated_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    messages: Mapped[list["AssistantMessageModel"]] = relationship(
        back_populates="thread",
        cascade="all, delete-orphan",
        order_by="AssistantMessageModel.created_at",
    )


class AssistantMessageModel(Base):
    __tablename__ = "assistant_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    thread_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("assistant_threads.id", ondelete="CASCADE"), index=True, nullable=False
    )
    sender: Mapped[str] = mapped_column(String(16), nullable=False)
    text: Mapped[str] = mapped_column(Text, default="")
    tag: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[str] = mapped_column(String(64), default=_utcnow_iso)

    thread: Mapped["AssistantThreadModel"] = relationship(back_populates="messages")

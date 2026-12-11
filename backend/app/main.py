from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from backend.app.auth.router import router as auth_router
from backend.app.chatbot.router import router as chatbot_router
from backend.app.community.router import router as community_router
from backend.app.core.config import get_allowed_origins
from backend.app.core.database import Base, SessionLocal, engine
from backend.app.core.sarvam_router import router as sarvam_router
from backend.app.core.seed import seed_initial_data
from backend.app.crops.router import router as crops_router
from backend.app.diagnosis.router import router as diagnosis_router
from backend.app.farms.router import router as farms_router
from backend.app.mandi.router import router as mandi_router
from backend.app.synchronization.router import router as sync_router
from backend.app.weather.router import router as weather_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "sqlite":
        with engine.begin() as conn:
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)"))}
            if "firebase_uid" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN firebase_uid VARCHAR(128) DEFAULT ''"))
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="FarmMind AI API",
    version="2.0.0",
    description="Offline-first crop disease detection, RAG agronomy assistant, multi-farm management, and sync backend.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_router)
app.include_router(farms_router)
app.include_router(crops_router)
app.include_router(diagnosis_router)
app.include_router(chatbot_router)
app.include_router(community_router)
app.include_router(mandi_router)
app.include_router(weather_router)
app.include_router(sarvam_router)
app.include_router(sync_router)


@app.get("/")
def root_info():
    return {
        "service": "FarmMind AI API",
        "status": "ok",
        "version": "2.0.0",
        "docs": "/docs",
        "health": "/health",
        "frontendDevUrl": "http://localhost:5173",
    }


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "farmmind-backend", "version": "2.0.0"}

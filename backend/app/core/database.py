from __future__ import annotations

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from backend.app.core.config import get_database_url


class Base(DeclarativeBase):
    pass


def _build_engine(db_url: str | None = None):
    url = db_url or get_database_url()
    connect_args = {"check_same_thread": False, "timeout": 15.0} if url.startswith("sqlite") else {}
    eng = create_engine(
        url,
        connect_args=connect_args,
        isolation_level="SERIALIZABLE" if url.startswith("sqlite") else "READ COMMITTED",
        future=True,
    )

    if url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_conn, _conn_record):
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA synchronous=FULL")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()

    return eng


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

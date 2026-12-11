import os
from pathlib import Path
import secrets

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
FRONTEND_ENV_PATH = PROJECT_ROOT / "frontend-web" / ".env"
BACKEND_ENV_PATH = BACKEND_DIR / ".env"
JWT_SECRET_FILE = BACKEND_DIR / ".jwt_secret"

DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,https://appassets.androidplatform.net"


def _load_env_file(path: Path) -> None:
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and val and key not in os.environ:
            os.environ[key] = val


def init_env() -> None:
    """Load backend/.env and frontend-web/.env into os.environ (without overwriting real env vars)."""
    _load_env_file(BACKEND_ENV_PATH)
    _load_env_file(FRONTEND_ENV_PATH)
    # Bridge VITE_SARVAM_API_KEY -> SARVAM_API_KEY when only frontend .env is populated
    if not os.getenv("SARVAM_API_KEY") and os.getenv("VITE_SARVAM_API_KEY"):
        os.environ["SARVAM_API_KEY"] = os.environ["VITE_SARVAM_API_KEY"]


init_env()


def get_allowed_origins() -> list[str]:
    """Parse explicit CORS origins from ALLOWED_ORIGINS env var, excluding wildcards."""
    raw = os.getenv("ALLOWED_ORIGINS", DEFAULT_ORIGINS)
    return [origin.strip() for origin in raw.split(",") if origin.strip() and origin.strip() != "*"]


def get_database_url() -> str:
    custom = os.getenv("DATABASE_URL", "").strip()
    if custom:
        return custom
    db_path = (BACKEND_DIR / "farmmind.db").as_posix()
    return f"sqlite:///{db_path}"


def get_jwt_secret() -> str:
    env_secret = (os.getenv("JWT_SECRET_KEY") or os.getenv("SECRET_KEY") or "").strip()
    if env_secret:
        return env_secret
    if JWT_SECRET_FILE.is_file():
        saved = JWT_SECRET_FILE.read_text(encoding="utf-8").strip()
        if saved:
            return saved
    generated = secrets.token_urlsafe(48)
    try:
        JWT_SECRET_FILE.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    return generated

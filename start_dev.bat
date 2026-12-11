@echo off
setlocal
pushd "%~dp0"

echo Applying Alembic migrations...
python -m alembic -c backend/alembic.ini upgrade head
if errorlevel 1 (
  echo Alembic migration failed!
  popd
  pause
  exit /b 1
)

echo Starting FarmMind FastAPI backend on http://127.0.0.1:8000...
start "FarmMind Backend (FastAPI)" cmd /k "set PYTHONUNBUFFERED=1&& python -u -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --log-level info"

echo Starting FarmMind React + Vite frontend on http://localhost:5173...
cd /d "%~dp0frontend-web"
call npm.cmd run dev
popd

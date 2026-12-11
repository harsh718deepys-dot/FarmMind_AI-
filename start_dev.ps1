$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Applying Alembic migrations..." -ForegroundColor Green
Set-Location $root
python -m alembic -c backend/alembic.ini upgrade head
if ($LASTEXITCODE -ne 0) {
  throw "Alembic migration failed with exit code $LASTEXITCODE"
}

Write-Host "Starting FarmMind FastAPI backend on http://127.0.0.1:8000..." -ForegroundColor Green
$backendRunning = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if (-not $backendRunning) {
  Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "Set-Location '$root'; `$env:PYTHONUNBUFFERED='1'; python -u -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --log-level info"
} else {
  Write-Host "Backend already listening on port 8000." -ForegroundColor Yellow
}

Write-Host "Starting FarmMind React/Vite frontend on http://localhost:5173..." -ForegroundColor Green
Set-Location (Join-Path $root "frontend-web")
npm.cmd run dev

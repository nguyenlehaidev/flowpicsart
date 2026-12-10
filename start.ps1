# FlowPicsart One-Click Launcher (Windows PowerShell)
# Usage: .\start.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== FlowPicsart Launcher ===" -ForegroundColor Cyan

# 1. Start PostgreSQL via Docker Compose if Docker Desktop is running
$dockerOk = $false
try {
    docker info --format "{{.ServerVersion}}" *> $null
    if ($LASTEXITCODE -eq 0) { $dockerOk = $true }
} catch {}

if ($dockerOk) {
    Write-Host "[1/3] Docker is running -> starting PostgreSQL container..." -ForegroundColor Green
    Push-Location $Root
    docker compose up -d
    Pop-Location
} else {
    Write-Host "[1/3] Docker Desktop is not running -> using current DATABASE_URL in backend\.env" -ForegroundColor Yellow
}

# 2. Start FastAPI Backend (port 8088)
Write-Host "[2/3] Starting FastAPI Backend on http://127.0.0.1:8088 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$Root\backend'; .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8088 --reload"
)

# 3. Start React Vite Frontend (port 86 -> Cloudflare Tunnel flowpicsart.nexoratech.com.vn)
Write-Host "[3/3] Starting React Frontend on http://localhost:86 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$Root\frontend'; npm run dev -- --host 0.0.0.0 --port 86"
)

Write-Host ""
Write-Host "FlowPicsart is starting:" -ForegroundColor Cyan
Write-Host "  - Cloudflare URL : https://flowpicsart.nexoratech.com.vn"
Write-Host "  - Local Web UI   : http://localhost:86"
Write-Host "  - Backend Docs   : http://127.0.0.1:8088/docs"
Write-Host "  - Default Admin  : admin / admin123"

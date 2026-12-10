@echo off
title FIREYE V2 — Ground Control Station Launcher
echo ========================================================
echo       FIREYE V2 — GROUND CONTROL STATION
echo   Target: SpeedyBee F405 AIO (Betaflight + YOLO AI)
echo ========================================================
echo.

echo [1/2] Launching FastAPI Backend on port 8000...
start "FIREYE V2 Backend (FastAPI)" cmd /k "cd backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000"

timeout /t 3 /nobreak > nul

echo [2/2] Launching React Vite Frontend on port 3000...
start "FIREYE V2 Frontend (Vite)" cmd /k "cd frontend && npm run dev -- --host 0.0.0.0 --port 3000"

echo.
echo ========================================================
echo FIREYE V2 GCS is launching!
echo Backend API & WebSockets: http://localhost:8000
echo Frontend Dashboard:       http://localhost:3000 (or http://localhost:3003 if 3000 occupied)
echo ========================================================
pause

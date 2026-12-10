@echo off
title FIREYE V2 Backend
cd /d "%~dp0backend"
echo Starting FIREYE V2 FastAPI Backend on port 8000...
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause

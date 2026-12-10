@echo off
title FIREYE V2 Frontend
cd /d "%~dp0frontend"
echo Starting FIREYE V2 Vite React Frontend...
npm run dev -- --host 0.0.0.0 --port 3000
pause

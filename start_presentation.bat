@echo off
setlocal
cd /d "%~dp0"
start "FIREYE V2 Presentation" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app="file:///%~dp0fireeye_presentation.html"

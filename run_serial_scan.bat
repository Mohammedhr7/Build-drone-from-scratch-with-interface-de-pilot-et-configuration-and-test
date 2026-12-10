@echo off
title FIREYE V2 — USB Serial Inspector Tool
cd /d "%~dp0"
echo Scanning for available USB COM ports and STM32 flight controllers...
backend\.venv\Scripts\python.exe tools\serial_inspector.py %*
pause

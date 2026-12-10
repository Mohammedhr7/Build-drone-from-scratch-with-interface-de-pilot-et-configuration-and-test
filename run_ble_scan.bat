@echo off
title FIREYE V2 — BLE GATT Discovery Tool
cd /d "%~dp0"
echo Scanning for nearby BLE devices and SpeedyBee F405 AIO...
backend\.venv\Scripts\python.exe tools\ble_inspector.py %*
pause

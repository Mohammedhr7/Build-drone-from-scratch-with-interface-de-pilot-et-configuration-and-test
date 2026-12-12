# FIREYE V2 — Intelligent Drone Ground Control Station

FIREYE V2 is an intelligent aerospace-grade Ground Control Station (GCS) designed for real-time drone telemetry monitoring, Betaflight configuration auditing, and computer-vision-based fire & smoke detection.

Engineered specifically around the confirmed hardware architecture of the **SpeedyBee F405 AIO 40A Bluejay (STM32F405 + ICM-42688P + SPA06-003)**.

## Prototype & Project Results

### Assembled drone prototype

![FIREYE drone prototype assembled on a workbench](docs/results/media/drone-prototype.jpeg)

The photo shows the assembled quadcopter prototype and its onboard electronics.

### Recorded project footage

**Drone prototype footage** — click the preview to open the video on GitHub.

[![Preview of the drone prototype footage](docs/results/media/drone-footage-1-preview.jpg)](docs/results/media/drone-footage-1.mp4)

**Dashboard camera and fire-detection preview** — the recording shows the camera feed and a fire-detection box in the dashboard.

[![Preview of the FIREYE dashboard camera and detection view](docs/results/media/drone-footage-2-preview.jpg)](docs/results/media/drone-footage-2.mp4)

> **Bench safety:** remove all propellers before powering motors for any test, and keep the airframe secured.

---

## 1. System Architecture

FIREYE V2 is built as **two completely decoupled technical pipelines** to ensure safety-critical drone telemetry is never degraded by compute-intensive AI computer vision tasks:

```
PIPELINE 1 — DRONE TELEMETRY & FLIGHT CONTROL
SpeedyBee F405 AIO ──[BLE / USB VCP]──▶ Communication Gateway ──▶ Betaflight MSP Engine ──▶ FastAPI ──[WebSocket]──▶ React Dashboard

PIPELINE 2 — INDEPENDENT VIDEO & AI DETECTION
Camera ──[5.8GHz UVC / RTSP / Test Video]──▶ Video Ingestion Service ──▶ OpenCV ──▶ YOLO FireEye Engine (best.pt) ──▶ Event Stream
```

> [!CAUTION]
> **CRITICAL HARDWARE REALITY**: Camera video **CANNOT** pass through Betaflight or the flight controller's BLE connection. The FC camera input routes to an onboard AT7456E OSD chip for analog composite transmission. Video ingestion for AI uses an independent 5.8GHz USB capture receiver (UVC) or Companion Computer.

---

## 2. Feature Implementation Status Matrix

| Component / Feature | Status | Operational Details |
| :--- | :--- | :--- |
| **FastAPI Backend Core** | **REAL** | High-performance async ASGI server with WebSockets & REST API |
| **React Aerospace UI (14 Pages)** | **REAL** | Dark-mode aerospace UI built with Tailwind CSS v4, Lucide, Recharts |
| **BLE Discovery & GATT Inspector**| **REAL** | `tools/ble_inspector.py` (Bleak GATT enumeration & MSP handshake) |
| **USB Serial VCP Adapter** | **REAL** | `tools/serial_inspector.py` (STM32 VCP auto-detection @ 115200 baud) |
| **Betaflight MSP Protocol Engine** | **REAL** | Dedicated MSP v1 & MSP v2 codec with CRC8 and XOR validation |
| **YOLO Fire & Smoke Detection** | **REAL** | Uses verified `backend/models/best.pt` on live stream |
| **Video Ingestion (Test/USB/RTSP)**| **REAL** | OpenCV thread-safe capture with dynamic adapter switching |
| **Betaflight Configuration Auditor**| **REAL** | 11-section parameter inspection, risk auditing & diff preview |
| **Motor Maintenance Diagnostics** | **REAL** | 4-motor diagram with safety checklist, 15% throttle cap, 3s timer |
| **Telemetry Simulator** | **REAL** | Dynamic kinematics & physics based on `firedrone-telemetry.csv` |
| **ESC Telemetry (RPM / Temp)** | **NOT AVAILABLE** | **Hardware Limitation**: ESC telemetry pad is omitted on F405 AIO |
| **Autonomous Flight (Takeoff/RTH)**| **SIMULATED** | Visualized in simulation; disabled for live Betaflight hardware |

---

## 3. The 14 Required Pages

1. **Overview**: High-level mission control dashboard with key vitals, live video feed thumbnail, attitude overview, and AI alert badges.
2. **Pilot Station**: Virtual flight deck featuring a Canvas-rendered Artificial Horizon (ADI), heading tape, pitch ladder, and virtual Mode 2 joysticks (Pitch/Roll, Throttle/Yaw).
3. **Live Telemetry**: 20 Hz real-time sensor readout for ICM-42688P IMU (Acc X/Y/Z, Gyro Rates), SPA06-003 Barometer, 4S LiPo battery, and live oscillation waveforms.
4. **Betaflight Configuration**: Deep inspection of all 11 Betaflight sections (Setup, Ports, Configuration, Power & Battery, PID Tuning, Receiver, Modes, Motors, OSD, Blackbox, CLI) with parameter explanations and risk assessments.
5. **Configuration Assistant**: Safety-governed audit assistant offering before/after diff preview, local JSON configuration backup, and user confirmation before applying.
6. **Motor Diagnostics**: Quad-X top-down visualizer (M1-M4) with physical safety interlock (props-off confirmation), single-motor test bench (capped at 15% / 3.0s), and Emergency All-Stop.
7. **Camera Monitoring**: Live video stream with pluggable adapters (UVC USB capture dongle, RTSP IP stream, or Recorded Flight Video), resolution, FPS, and MP4 recording.
8. **AI Fire Detection**: Full-screen real-time YOLO fire & smoke detection with confidence thresholds, IoU sliders, detection bounding boxes, latency readout, and FPS metrics.
9. **Detection History**: Time-stamped detection log table with class filters, severity ratings (LOW / MODERATE / CRITICAL), snapshot viewer, and CSV audit export.
10. **Flight Logs**: Historical telemetry log visualizer replaying flight data from `firedrone-telemetry.csv` with altitude profiles and battery discharge curves.
11. **Hardware Information**: Comprehensive technical profile of the SpeedyBee F405 AIO, STM32F405 MCU, pinout diagrams, AT7456E camera routing, and ESC telemetry limitation notice.
12. **Connection Manager**: Multi-transport gateway selector (Simulation / USB-C Serial / BLE), live BLE scanner, COM port interrogator, and round-trip latency counter.
13. **System Diagnostics**: Telemetry throughput, packet error rates, CRC errors, CPU load, and dual-pipeline latency benchmarks.
14. **Settings**: GCS station preferences, acoustic fire alarm toggle, auto-record triggers, and telemetry polling frequency.

---

## 4. Installation & Windows Setup Guide

### Prerequisites
- Windows 10 or 11
- Python 3.11 or 3.13
- Node.js v20+ and npm
- `uv` Python package manager (recommended) or standard `pip`

### Step 1: Clone / Enter Project Directory
```powershell
cd C:\Users\mohap\.gemini\antigravity\scratch\fireeye-v2
```

### Step 2: Backend Setup
```powershell
cd backend
uv venv --python 3.11 .venv
.\.venv\Scripts\activate
uv pip install --system-certs -r requirements.txt
cd ..
```

### Step 3: Frontend Setup
```powershell
cd frontend
npm install
npm run build
cd ..
```

---

## 5. Starting FIREYE V2

### One-Click Launch (All Services)
Double click `start_all.bat` or run in PowerShell:
```powershell
.\start_all.bat
```

### Manual Individual Startup
**Terminal 1 (Backend)**:
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 (Frontend)**:
```powershell
cd frontend
npm run dev -- --host 0.0.0.0 --port 3000
```

Open your browser to:
- **Frontend Dashboard**: `http://localhost:3000` (or `http://localhost:3003` if port 3000 is occupied)
- **Backend API & Swagger Docs**: `http://localhost:8000/docs`

---

## 6. Standalone Hardware Discovery Tools

### 1. BLE GATT Discovery & Inspection
To scan for nearby BLE devices and interrogate the SpeedyBee Bluetooth UART bridge:
```powershell
.\run_ble_scan.bat
```
*(Runs `tools/ble_inspector.py`)*

### 2. USB Serial COM Port Scanner
To scan for plugged-in STM32 Betaflight flight controllers:
```powershell
.\run_serial_scan.bat
```
*(Runs `tools/serial_inspector.py`)*

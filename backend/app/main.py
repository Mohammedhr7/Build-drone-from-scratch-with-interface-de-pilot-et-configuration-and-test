"""
FIREYE V2 — FastAPI Ground Control Station Backend
Unifies Drone Telemetry Gateway, Betaflight MSP Engine, Video Ingestion,
YOLO Fire Detection, Configuration Auditor, and Motor Diagnostics.
"""

import os
import sys
import time
import asyncio
import logging
from pathlib import Path
from typing import Optional, Dict, Any, List

import cv2
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Body, Query, UploadFile, File
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .transports.manager import ConnectionManager
from .camera.service import VideoIngestionService
from .ai.yolo_service import YOLOFireEyeService
from .config_auditor.auditor import ConfigAuditor
from .config_auditor.motors import MotorMaintenanceController
from .config_auditor.missions import FlightMissionController
from .msp.protocol import MSPCommand

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("FIREYE_CORE")

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
VIDEOS_DIR = BASE_DIR / "test_videos"
SNAPSHOTS_DIR = BASE_DIR / "snapshots"
BACKUPS_DIR = BASE_DIR / "backups"

MODELS_DIR.mkdir(parents=True, exist_ok=True)
SNAPSHOTS_DIR.mkdir(parents=True, exist_ok=True)
BACKUPS_DIR.mkdir(parents=True, exist_ok=True)

MODEL_PATH = MODELS_DIR / "best.pt"
TEST_VIDEO_PATH = VIDEOS_DIR / "fireeye_video_test.mp4"
TELEMETRY_CSV_PATH = VIDEOS_DIR / "firedrone-telemetry.csv"

# Initialize Core Services
connection_manager = ConnectionManager()
video_service = VideoIngestionService(TEST_VIDEO_PATH)
yolo_service = YOLOFireEyeService(MODEL_PATH, SNAPSHOTS_DIR)
config_auditor = ConfigAuditor(BACKUPS_DIR)
motor_controller = MotorMaintenanceController(connection_manager.send_msp_command_confirmed)

# Connect AI service to raw video frames (never feed already-annotated frames back into YOLO)
yolo_service.start(
    frame_provider=video_service.get_latest_raw_frame,
    frame_consumer=video_service.update_annotated_frame
)

app = FastAPI(title="FIREYE V2 GCS Backend", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Active WebSocket connections & main asyncio event loop reference
telemetry_clients: List[WebSocket] = []
ai_event_clients: List[WebSocket] = []
main_event_loop: Optional[asyncio.AbstractEventLoop] = None

def _broadcast_ws(clients: List[WebSocket], payload: Dict[str, Any]):
    if not clients or main_event_loop is None or main_event_loop.is_closed():
        return
    for ws in list(clients):
        try:
            asyncio.run_coroutine_threadsafe(ws.send_json(payload), main_event_loop)
        except Exception:
            if ws in clients:
                clients.remove(ws)

# Broadcast telemetry to connected WebSocket clients
def on_telemetry_update(telemetry: Dict[str, Any]):
    _broadcast_ws(telemetry_clients, telemetry)

connection_manager.add_listener(on_telemetry_update)

# Broadcast AI detection events (called from YOLO background thread)
def on_ai_event(event: Dict[str, Any]):
    _broadcast_ws(ai_event_clients, event)

yolo_service.add_event_listener(on_ai_event)


@app.on_event("startup")
async def startup_event():
    global main_event_loop
    main_event_loop = asyncio.get_running_loop()
    logger.info("Initializing FIREYE V2 Ground Control Station Backend...")
    video_service.start()
    await connection_manager.start()
    logger.info("Startup complete. Simulation active by default.")


@app.on_event("shutdown")
async def shutdown_event():
    logger.info("Shutting down FIREYE V2 Backend...")
    yolo_service.stop()
    video_service.stop()
    await connection_manager.stop()


# ---------------- REST ENDPOINTS ----------------

@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "system": "FIREYE V2 GCS",
        "hardware_target": "SpeedyBee F405 AIO",
        "mcu": "STM32F405",
        "active_transport": connection_manager.active_transport_name,
        "drone_connected": connection_manager.active_transport.is_connected,
        "yolo_loaded": yolo_service.model is not None,
        "video_fps": video_service.fps,
        "uptime": time.time()
    }


@app.get("/api/telemetry")
def get_telemetry():
    return connection_manager.latest_telemetry


class PilotSticksRequest(BaseModel):
    roll: int = 1500
    pitch: int = 1500
    yaw: int = 1500
    throttle: int = 1000
    arm: bool = False
    flight_mode: str = "ANGLE"
    enable_hardware_rc: bool = True

async def _send_sticks_internal(roll: int, pitch: int, yaw: int, throttle: int, arm: bool, flight_mode: str = "ANGLE"):
    mode_upper = (flight_mode or "ANGLE").upper()
    if connection_manager.active_transport_name == "sim":
        sim = connection_manager.transports["sim"]
        sim.set_rc_input(roll, pitch, yaw, throttle, arm, mode_upper)
        return {"status": "ok", "mode": "simulated", "armed": arm, "flight_mode": mode_upper}
    else:
        import struct
        aux1 = 1800 if arm else 1000
        # AUX2 maps flight mode: ANGLE=1000, HORIZON=1500, ACRO=2000
        aux2 = 1500 if mode_upper == "HORIZON" else 2000 if mode_upper in ("ACRO", "AIRMODE") else 1000
        # AUX3 enables AIRMODE when selected
        aux3 = 1800 if mode_upper == "AIRMODE" else 1000
        payload = struct.pack('<8H', roll, pitch, yaw, throttle, aux1, aux2, aux3, 1000)
        success = await connection_manager.send_msp_command(MSPCommand.MSP_SET_RAW_RC, payload)
        return {
            "status": "ok" if success else "send_failed",
            "mode": "hardware_rx_msp",
            "transport": connection_manager.active_transport_name,
            "armed": arm,
            "flight_mode": mode_upper,
            "channels": {
                "roll": roll,
                "pitch": pitch,
                "yaw": yaw,
                "throttle": throttle,
                "aux1_arm": aux1,
                "aux2_mode": aux2,
                "aux3_airmode": aux3
            }
        }

mission_controller = FlightMissionController(_send_sticks_internal)

@app.post("/api/pilot/sticks")
async def set_pilot_sticks(req: PilotSticksRequest):
    return await _send_sticks_internal(req.roll, req.pitch, req.yaw, req.throttle, req.arm, req.flight_mode)


@app.get("/api/missions/status")
def get_mission_status():
    return mission_controller.get_status()


class StartMissionRequest(BaseModel):
    mission_id: str

@app.post("/api/missions/start")
async def start_mission(req: StartMissionRequest):
    return await mission_controller.start_mission(req.mission_id)


@app.post("/api/missions/abort")
async def abort_mission():
    await mission_controller.abort_mission()
    return {"status": "aborted", "mission": mission_controller.get_status()}


@app.get("/api/connection/status")
def connection_status():
    return {
        "active_transport": connection_manager.active_transport_name,
        "connected": connection_manager.active_transport.is_connected,
        "available_transports": list(connection_manager.transports.keys()),
        "metrics": connection_manager.active_transport.get_metrics(),
        "fc_info": {
            "variant": connection_manager.latest_telemetry.get("fc_variant", "BTFL"),
            "version": connection_manager.latest_telemetry.get("fc_version", "4.5.1"),
            "board": connection_manager.latest_telemetry.get("board_info", "SP4A"),
            "api": connection_manager.latest_telemetry.get("api_version", "1.45")
        }
    }


class SwitchTransportRequest(BaseModel):
    transport: str
    target: Optional[str] = None

@app.post("/api/connection/switch")
async def switch_transport(req: SwitchTransportRequest):
    success = await connection_manager.switch_transport(req.transport, req.target)
    return {
        "success": success,
        "active_transport": connection_manager.active_transport_name,
        "connected": connection_manager.active_transport.is_connected
    }


@app.post("/api/connection/scan/ble")
async def scan_ble(timeout: float = 4.0):
    from bleak import BleakScanner
    devices = []
    try:
        discovered = await BleakScanner.discover(timeout=timeout, return_adv=True)
        for addr, (dev, adv) in discovered.items():
            name = dev.name or adv.local_name or "Unknown"
            service_uuids = [uuid.lower() for uuid in (adv.service_uuids or [])]
            is_speedybee = (
                any(k in name.lower() for k in ["speedy", "bee", "f405", "betaflight", "telink"])
                or any(uuid.startswith(("000000ff-", "0000abf0-")) for uuid in service_uuids)
                or addr.upper() == "D8:BC:38:2D:CA:52"
            )
            devices.append({
                "address": addr,
                "name": name,
                "rssi": adv.rssi,
                "is_speedybee": is_speedybee,
                "services": service_uuids
            })
        devices.sort(key=lambda d: (not d["is_speedybee"], -(d["rssi"] or -100)))
    except Exception as e:
        logger.error(f"BLE scan error: {e}")
    return {"devices": devices, "count": len(devices)}


@app.post("/api/connection/scan/serial")
def scan_serial():
    import serial.tools.list_ports
    ports = []
    for p in serial.tools.list_ports.comports():
        is_stm32 = (p.vid == 0x0483 and p.pid == 0x5740) or "STM" in (p.description or "") or "Betaflight" in (p.description or "")
        ports.append({
            "port": p.device,
            "description": p.description,
            "vid": f"{p.vid:04X}" if p.vid else None,
            "pid": f"{p.pid:04X}" if p.pid else None,
            "is_stm32": is_stm32
        })
    return {"ports": ports, "count": len(ports)}


# ---------------- VIDEO & CAMERA ----------------

@app.get("/api/video/status")
def video_status():
    return video_service.get_status()


class SwitchCameraRequest(BaseModel):
    adapter: str
    parameter: Optional[str] = None

@app.post("/api/video/adapter")
def switch_camera(req: SwitchCameraRequest):
    ok = video_service.set_adapter(req.adapter, req.parameter)
    return {
        "success": ok,
        "error": video_service.adapter.last_error if not ok else None,
        "status": video_service.get_status()
    }


@app.post("/api/video/snapshot")
def take_manual_snapshot():
    snap_name = f"manual_{time.strftime('%Y%m%d_%H%M%S')}_{int((time.time() % 1)*1000):03d}.jpg"
    snap_path = SNAPSHOTS_DIR / snap_name
    ok = video_service.capture_snapshot(snap_path)
    if not ok:
        raise HTTPException(status_code=503, detail="No active video frame available to capture.")
    return {"success": True, "filename": snap_name, "snapshot_url": f"/api/snapshots/{snap_name}"}


@app.get("/api/snapshots")
def list_snapshots():
    files = sorted(SNAPSHOTS_DIR.glob("*.jpg"), key=lambda p: p.stat().st_mtime, reverse=True)
    return {
        "count": len(files),
        "snapshots": [
            {
                "filename": f.name,
                "url": f"/api/snapshots/{f.name}",
                "timestamp": f.stat().st_mtime,
                "size_bytes": f.stat().st_size,
            }
            for f in files[:100]
        ]
    }


def generate_mjpeg():
    while True:
        frame = video_service.get_latest_frame()
        if frame is not None:
            ret, jpeg = cv2.imencode('.jpg', frame, [int(cv2.IMWRITE_JPEG_QUALITY), 75])
            if ret:
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + jpeg.tobytes() + b'\r\n')
        time.sleep(0.04) # ~25 FPS

@app.get("/api/video/feed")
def video_feed():
    """Live MJPEG video stream with YOLO bounding box overlay."""
    return StreamingResponse(generate_mjpeg(), media_type="multipart/x-mixed-replace; boundary=frame")


@app.post("/api/video/record/start")
def start_record():
    rec_path = BASE_DIR / "recordings" / f"flight_{int(time.time())}.mp4"
    ok = video_service.start_recording(rec_path)
    return {"success": ok, "recording": video_service.is_recording, "path": str(rec_path)}


@app.post("/api/video/record/stop")
def stop_record():
    video_service.stop_recording()
    return {"success": True, "recording": False}


# ---------------- AI FIREYE ----------------

@app.get("/api/ai/status")
def ai_status():
    return yolo_service.get_status()


class AIConfigRequest(BaseModel):
    conf: Optional[float] = None
    iou: Optional[float] = None
    imgsz: Optional[int] = None
    device: Optional[str] = None
    target_fps: Optional[int] = None

@app.post("/api/ai/config")
def update_ai_config(req: AIConfigRequest):
    yolo_service.set_config(
        conf=req.conf,
        iou=req.iou,
        imgsz=req.imgsz,
        device=req.device,
        target_fps=req.target_fps
    )
    return {"status": "ok", "current_config": yolo_service.get_status()}


@app.get("/api/ai/events")
def get_ai_events():
    return {
        "events": yolo_service.event_history,
        "total_detections": yolo_service.total_detections_count
    }


@app.post("/api/ai/analyze-upload")
async def analyze_upload(file: UploadFile = File(...), confidence: float = Query(0.20, ge=0.05, le=0.99)):
    """Analyze a locally selected image or video with the configured YOLO model.

    Uploads are held in memory for this request only and are not added to the
    live telemetry/event history. Video inference samples one frame per second.
    """
    if yolo_service.model is None:
        raise HTTPException(status_code=503, detail="YOLO model is not loaded. Check backend/models/best.pt.")

    allowed_images = {"image/jpeg", "image/png", "image/webp", "image/bmp"}
    allowed_videos = {"video/mp4", "video/quicktime", "video/webm", "video/x-msvideo", "video/x-matroska"}
    content_type = (file.content_type or "").lower()
    extension = Path(file.filename or "").suffix.lower()
    is_video = content_type in allowed_videos or extension in {".mp4", ".mov", ".webm", ".avi", ".mkv"}
    is_image = content_type in allowed_images or extension in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
    if not (is_image or is_video):
        raise HTTPException(status_code=415, detail="Choose a JPG, PNG, WEBP, BMP image or MP4, MOV, WEBM, AVI video.")

    payload = await file.read(100 * 1024 * 1024 + 1)
    await file.close()
    if not payload or len(payload) > 100 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File is empty or exceeds the 100 MB upload limit.")

    def analyze_frame(frame, timestamp_s: float):
        started = time.perf_counter()
        height, width = frame.shape[:2]
        # Analyze the full frame and overlapping crops so small flame regions
        # retain more pixels than they do in a single downscaled 640px pass.
        regions = [(0, 0, width, height)]
        if max(width, height) > 640:
            tile_w = min(width, max(640, round(width * 0.62)))
            tile_h = min(height, max(640, round(height * 0.62)))
            xs = sorted(set([0, max(0, width - tile_w)]))
            ys = sorted(set([0, max(0, height - tile_h)]))
            regions.extend((x, y, min(width, x + tile_w), min(height, y + tile_h)) for y in ys for x in xs)

        candidates = []
        for x0, y0, x1, y1 in regions:
            result = yolo_service.model.predict(
                source=frame[y0:y1, x0:x1], conf=confidence,
                iou=yolo_service.iou_threshold, imgsz=yolo_service.imgsz,
                device=yolo_service.device, verbose=False
            )[0]
            for box in result.boxes:
                cls_id = int(box.cls.item())
                class_name = str(result.names.get(cls_id, f"class_{cls_id}")).lower()
                score = float(box.conf.item())
                bx1, by1, bx2, by2 = [float(v) for v in box.xyxy[0].tolist()]
                candidates.append({"class": class_name, "confidence": score,
                                   "bbox": [bx1 + x0, by1 + y0, bx2 + x0, by2 + y0]})

        # Tile overlap creates duplicates; perform class-aware NMS in original pixels.
        detections = []
        for class_name in sorted({candidate["class"] for candidate in candidates}):
            group = [candidate for candidate in candidates if candidate["class"] == class_name]
            boxes_xywh = [[d["bbox"][0], d["bbox"][1], d["bbox"][2] - d["bbox"][0], d["bbox"][3] - d["bbox"][1]] for d in group]
            keep = cv2.dnn.NMSBoxes(boxes_xywh, [d["confidence"] for d in group], confidence, 0.45)
            for index in (keep.flatten().tolist() if len(keep) else []):
                d = group[index]
                bx1, by1, bx2, by2 = d["bbox"]
                cx, cy = (bx1 + bx2) / 2, (by1 + by2) / 2
                detections.append({
                    "class": class_name, "confidence": round(d["confidence"], 3),
                    "bbox": [round(bx1, 1), round(by1, 1), round(bx2, 1), round(by2, 1)],
                    "location": {
                        "x_percent": round(cx / width * 100, 1), "y_percent": round(cy / height * 100, 1),
                        "region": ("top" if cy / height < 1/3 else "bottom" if cy / height >= 2/3 else "middle") + "-" + ("left" if cx / width < 1/3 else "right" if cx / width >= 2/3 else "center")
                    }
                })

        has_fire = any(d["class"] == "fire" for d in detections)
        has_smoke = any(d["class"] == "smoke" for d in detections)
        annotated = frame.copy()
        for d in detections:
            x1, y1, x2, y2 = [int(round(v)) for v in d["bbox"]]
            color = (40, 50, 245) if d["class"] == "fire" else (0, 190, 255)
            cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 3)
            cv2.putText(annotated, f"{d['class']} {d['confidence']:.2f}", (x1, max(22, y1 - 7)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, color, 2, cv2.LINE_AA)
        # Keep the JSON response light enough for the dashboard to render promptly.
        preview_width = 960
        if annotated.shape[1] > preview_width:
            preview_height = round(annotated.shape[0] * preview_width / annotated.shape[1])
            annotated = cv2.resize(annotated, (preview_width, preview_height), interpolation=cv2.INTER_AREA)
        ok, encoded = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
        return {
            "timestamp_s": round(timestamp_s, 2),
            "width": width,
            "height": height,
            "classification": "fire_and_smoke" if has_fire and has_smoke else "fire" if has_fire else "smoke" if has_smoke else "no_fire_or_smoke_detected",
            "detections": detections,
            "annotated_image": f"data:image/jpeg;base64,{__import__('base64').b64encode(encoded).decode('ascii')}" if ok else None,
            "inference_ms": round((time.perf_counter() - started) * 1000, 1)
        }

    frames = []
    if not is_video:
        image = cv2.imdecode(__import__('numpy').frombuffer(payload, dtype=__import__('numpy').uint8), cv2.IMREAD_COLOR)
        if image is None:
            raise HTTPException(status_code=400, detail="Could not decode this image file.")
        frames.append(analyze_frame(image, 0))
    else:
        suffix = extension if extension in {".mp4", ".mov", ".webm", ".avi", ".mkv"} else ".mp4"
        temp_path = None
        try:
            import tempfile
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temp_file:
                temp_file.write(payload)
                temp_path = Path(temp_file.name)
            capture = cv2.VideoCapture(str(temp_path))
            if not capture.isOpened():
                raise HTTPException(status_code=400, detail="Could not decode this video. Try MP4 or AVI.")
            fps = capture.get(cv2.CAP_PROP_FPS) or 25.0
            frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            duration = frame_count / fps if frame_count else 0
            if duration > 60 * 60:
                capture.release()
                raise HTTPException(status_code=413, detail="Video is longer than the 60 minute analysis limit.")
            # Seek to at most 30 evenly spaced timestamps. Reading every source
            # frame made long phone videos appear to hang before any result arrived.
            sample_count = max(1, min(30, int(duration) + 1 if duration else 1))
            timestamps = [0.0] if sample_count == 1 else [duration * i / (sample_count - 1) for i in range(sample_count)]
            for timestamp in timestamps:
                capture.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
                ok, frame = capture.read()
                if not ok:
                    continue
                frames.append(analyze_frame(frame, timestamp))
            capture.release()
        finally:
            if temp_path and temp_path.exists():
                temp_path.unlink(missing_ok=True)
        if not frames:
            raise HTTPException(status_code=400, detail="No readable video frames were found.")

    fire_count = sum(1 for frame in frames if any(d["class"] == "fire" for d in frame["detections"]))
    smoke_count = sum(1 for frame in frames if any(d["class"] == "smoke" for d in frame["detections"]))
    return {
        "filename": file.filename or "upload",
        "media_type": "video" if is_video else "image",
        "model_classes": list(yolo_service.model.names.values()),
        "confidence_threshold": confidence,
        "sampled_frames": len(frames),
        "summary": "fire_and_smoke_detected" if fire_count and smoke_count else "fire_detected" if fire_count else "smoke_detected" if smoke_count else "no_fire_or_smoke_detected",
        "fire_frames": fire_count,
        "smoke_frames": smoke_count,
        "frames": frames
    }


@app.get("/api/snapshots/{filename}")
def get_snapshot(filename: str):
    path = SNAPSHOTS_DIR / filename
    if path.is_file():
        return FileResponse(path, media_type="image/jpeg")
    raise HTTPException(404, "Snapshot not found")


# ---------------- BETAFLIGHT CONFIG AUDITOR ----------------

@app.get("/api/config/audit")
def get_config_audit():
    return config_auditor.get_full_audit()


class StageChangeRequest(BaseModel):
    section: str
    key: str
    proposed_value: str
    reason: str

@app.post("/api/config/stage")
def stage_config_change(req: StageChangeRequest):
    return config_auditor.stage_change(req.section, req.key, req.proposed_value, req.reason)


class ApplyChangesRequest(BaseModel):
    user_confirmed: bool

@app.post("/api/config/apply")
def apply_config_changes(req: ApplyChangesRequest):
    return config_auditor.apply_staged_changes(req.user_confirmed)


@app.post("/api/config/backup")
def create_backup():
    filename = config_auditor.create_backup()
    return {"success": True, "backup_filename": filename}


# ---------------- MOTOR DIAGNOSTICS ----------------

@app.get("/api/motors/status")
def motor_status():
    return motor_controller.get_status()


class SafetyConfirmRequest(BaseModel):
    props_removed: bool
    bench_secured: bool

@app.post("/api/motors/safety")
def confirm_safety(req: SafetyConfirmRequest):
    unlocked = motor_controller.confirm_safety_checklist(req.props_removed, req.bench_secured)
    return {"safety_unlocked": unlocked, "status": motor_controller.get_status()}


class SpinTestRequest(BaseModel):
    motor: str # "m1", "m2", "m3", "m4"
    throttle_percent: float # capped at 15%
    duration_seconds: float = 2.0
    props_removed: bool = False
    bench_secured: bool = False

@app.post("/api/motors/test")
async def spin_motor(req: SpinTestRequest):
    if not (req.props_removed and req.bench_secured):
        motor_controller.confirm_safety_checklist(False, False)
        return {"success": False, "error": "Safety interlock: remove every propeller and secure the frame before a motor test."}
    if connection_manager.active_transport_name not in ("ble", "serial") or not connection_manager.active_transport.is_connected:
        return {"success": False, "error": "Connect to the SpeedyBee through BLE or USB serial before testing a physical motor."}
    await connection_manager.send_msp_command_confirmed(MSPCommand.MSP_STATUS, timeout=1.0)
    status_age = time.monotonic() - connection_manager.last_fc_status_received_at
    if status_age > 1.0:
        return {"success": False, "error": "No fresh Betaflight status response. Check the BLE/USB link and retry; the motor was not commanded."}
    if connection_manager.latest_telemetry.get("status", {}).get("is_armed", False):
        return {"success": False, "error": "Disarm the flight controller before using the individual motor bench test."}
    motor_controller.confirm_safety_checklist(True, True)
    return await motor_controller.spin_test_motor(req.motor, req.throttle_percent, req.duration_seconds)


class SpinAllRequest(BaseModel):
    throttle_percent: float = 8.0
    duration_seconds: float = 3.0
    props_removed: bool = False
    bench_secured: bool = False

@app.post("/api/motors/test_all")
async def spin_all_motors(req: SpinAllRequest):
    if not (req.props_removed and req.bench_secured):
        motor_controller.confirm_safety_checklist(False, False)
        return {"success": False, "error": "Safety interlock: remove every propeller and secure the frame before spinning all motors."}
    if connection_manager.active_transport_name not in ("ble", "serial") or not connection_manager.active_transport.is_connected:
        return {"success": False, "error": "Connect to the SpeedyBee through BLE or USB serial before testing motors."}
    await connection_manager.send_msp_command_confirmed(MSPCommand.MSP_STATUS, timeout=1.0)
    status_age = time.monotonic() - connection_manager.last_fc_status_received_at
    if status_age > 1.0:
        return {"success": False, "error": "No fresh Betaflight status response. Check the BLE/USB link and retry."}
    if connection_manager.latest_telemetry.get("status", {}).get("is_armed", False):
        return {"success": False, "error": "Disarm the flight controller before using the synchronized motor bench test."}
    motor_controller.confirm_safety_checklist(True, True)
    return await motor_controller.spin_all_motors(req.throttle_percent, req.duration_seconds)


@app.post("/api/motors/emergency_stop")
async def emergency_stop_motors():
    if connection_manager.active_transport_name not in ("ble", "serial") or not connection_manager.active_transport.is_connected:
        return {"status": "STOP_NOT_ACKNOWLEDGED", "hardware_stop_acknowledged": False, "message": "FC link is disconnected. If a motor is still running, disconnect the battery."}
    # Always transmit MSP_SET_MOTOR = 1000 immediately and unconditionally (3x)
    stopped = await motor_controller.emergency_stop_all()
    return {
        "status": "ALL_STOPPED" if stopped else "STOP_NOT_ACKNOWLEDGED",
        "motor_values": motor_controller.motor_values,
        "hardware_stop_acknowledged": stopped,
        "message": "Emergency motor stop (1000) sent 3x to Flight Controller." if stopped else "Failed to transmit stop command over BLE/USB. Disconnect the battery immediately.",
    }


# ---------------- FLIGHT LOGS ----------------

@app.get("/api/logs/telemetry")
def get_flight_logs():
    """Returns recorded flight telemetry points from CSV."""
    rows = []
    if TELEMETRY_CSV_PATH.is_file():
        import csv
        with open(TELEMETRY_CSV_PATH, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                rows.append(row)
    return {"count": len(rows), "records": rows}


# ---------------- WEBSOCKETS ----------------

@app.websocket("/ws/telemetry")
async def ws_telemetry_endpoint(websocket: WebSocket):
    await websocket.accept()
    telemetry_clients.append(websocket)
    # Send initial state
    await websocket.send_json(connection_manager.latest_telemetry)
    try:
        while True:
            # Keep-alive or handle client requests
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in telemetry_clients:
            telemetry_clients.remove(websocket)


@app.websocket("/ws/ai_events")
async def ws_ai_endpoint(websocket: WebSocket):
    await websocket.accept()
    ai_event_clients.append(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in ai_event_clients:
            ai_event_clients.remove(websocket)

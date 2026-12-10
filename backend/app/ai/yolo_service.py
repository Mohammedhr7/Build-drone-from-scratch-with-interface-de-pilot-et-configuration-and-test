"""
FIREYE V2 — YOLO Fire & Smoke Detection Engine
Integrates the user's verified pretrained weights (backend/models/best.pt).
Target Classes: 0: "smoke", 1: "fire"

Strictly decoupled from flight control commands.
Generates real-time bounding boxes, confidence scores, inference latency,
detection snapshots, and persistent event histories.
"""

import time
import threading
import logging
from pathlib import Path
from typing import Optional, List, Dict, Any, Callable
import cv2
import numpy as np
from ultralytics import YOLO

logger = logging.getLogger("YOLO_FIREYE")

class YOLOFireEyeService:
    def __init__(self, model_path: Path, snapshots_dir: Path):
        self.model_path = model_path
        self.snapshots_dir = snapshots_dir
        self.snapshots_dir.mkdir(parents=True, exist_ok=True)
        
        self.model: Optional[YOLO] = None
        self._load_model()

        # Configurable AI inference hyperparameters
        self.conf_threshold: float = 0.25
        self.iou_threshold: float = 0.45
        self.imgsz: int = 640
        self.device: str = "cpu"
        self.target_fps: int = 15
        
        self.is_running = False
        self._worker_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        
        # Telemetry & metrics
        self.inference_fps: float = 0.0
        self.inference_latency_ms: float = 0.0
        self.total_detections_count: int = 0
        
        # Event history log (in-memory ring buffer)
        self.event_history: List[Dict[str, Any]] = []
        self._listeners: List[Callable[[Dict[str, Any]], None]] = []

        # Auto-screenshot cooldown so continuous fire saves clean snapshots without flooding disk
        self.snapshot_cooldown_sec: float = 2.0
        self._last_snapshot_time: float = 0.0
        self._last_alert_signature: str = ""
        
        # Multi-frame temporal persistence tracker for severity estimation
        self._consecutive_fire_frames = 0
        self._consecutive_smoke_frames = 0

    def _load_model(self):
        try:
            if not self.model_path.is_file():
                logger.error(f"Model file not found at: {self.model_path}")
                return
            logger.info(f"Loading YOLO model weights from: {self.model_path}")
            self.model = YOLO(str(self.model_path))
            logger.info(f"YOLO model loaded successfully. Classes: {self.model.names}")
        except Exception as e:
            logger.error(f"Failed to load YOLO model: {e}")
            self.model = None

    def add_event_listener(self, callback: Callable[[Dict[str, Any]], None]):
        self._listeners.append(callback)

    def set_config(self, conf: Optional[float] = None, iou: Optional[float] = None, 
                   imgsz: Optional[int] = None, device: Optional[str] = None, 
                   target_fps: Optional[int] = None):
        """Update AI detection hyperparameters."""
        if conf is not None:
            self.conf_threshold = max(0.05, min(0.99, conf))
        if iou is not None:
            self.iou_threshold = max(0.1, min(0.95, iou))
        if imgsz is not None:
            self.imgsz = imgsz
        if device is not None:
            self.device = device
        if target_fps is not None:
            self.target_fps = max(1, min(60, target_fps))
        logger.info(f"Updated AI config: conf={self.conf_threshold}, iou={self.iou_threshold}, imgsz={self.imgsz}, fps={self.target_fps}")

    def start(self, frame_provider: Callable[[], Optional[Any]], frame_consumer: Callable[[Any], None]):
        if self.is_running:
            return
        self.is_running = True
        self._stop_event.clear()
        self._worker_thread = threading.Thread(
            target=self._inference_loop, 
            args=(frame_provider, frame_consumer), 
            daemon=True
        )
        self._worker_thread.start()
        logger.info("YOLO FireEye inference worker started.")

    def stop(self):
        self.is_running = False
        self._stop_event.set()
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=1.0)
        logger.info("YOLO FireEye inference worker stopped.")

    def _inference_loop(self, frame_provider: Callable[[], Optional[Any]], frame_consumer: Callable[[Any], None]):
        last_metric_time = time.perf_counter()
        frames_processed = 0

        while not self._stop_event.is_set():
            t_frame_start = time.perf_counter()
            frame = frame_provider()
            
            if frame is None or self.model is None:
                time.sleep(0.05)
                continue

            # Run inference
            t0 = time.perf_counter()
            try:
                results = self.model.predict(
                    source=frame,
                    conf=self.conf_threshold,
                    iou=self.iou_threshold,
                    imgsz=self.imgsz,
                    device=self.device,
                    verbose=False
                )[0]
                
                infer_duration = (time.perf_counter() - t0) * 1000.0
                self.inference_latency_ms = round(infer_duration, 1)

                detections = []
                has_fire = False
                has_smoke = False
                max_area_ratio = 0.0
                h, w = frame.shape[:2]
                frame_area = float(w * h)

                for box in results.boxes:
                    cls_id = int(box.cls.item())
                    cls_name = str(results.names.get(cls_id, f"class_{cls_id}")).lower()
                    confidence = float(box.conf.item())
                    xyxy = box.xyxy[0].tolist() # [x1, y1, x2, y2]
                    
                    box_w = max(0.0, xyxy[2] - xyxy[0])
                    box_h = max(0.0, xyxy[3] - xyxy[1])
                    area_ratio = (box_w * box_h) / frame_area
                    if area_ratio > max_area_ratio:
                        max_area_ratio = area_ratio

                    if cls_name == "fire":
                        has_fire = True
                    elif cls_name == "smoke":
                        has_smoke = True

                    detections.append({
                        "class": cls_name,
                        "confidence": round(confidence, 3),
                        "bbox": [round(coord, 1) for coord in xyxy],
                        "area_ratio_percent": round(area_ratio * 100.0, 2)
                    })

                # Update temporal persistence
                if has_fire:
                    self._consecutive_fire_frames += 1
                else:
                    self._consecutive_fire_frames = max(0, self._consecutive_fire_frames - 1)

                if has_smoke:
                    self._consecutive_smoke_frames += 1
                else:
                    self._consecutive_smoke_frames = max(0, self._consecutive_smoke_frames - 1)

                # Validated Severity Metric (combines multi-frame persistence + coverage ratio)
                severity = "LOW"
                if self._consecutive_fire_frames >= 5 or max_area_ratio > 0.15:
                    severity = "CRITICAL"
                elif self._consecutive_fire_frames >= 2 or max_area_ratio > 0.05 or self._consecutive_smoke_frames >= 4:
                    severity = "MODERATE"

                # Render annotated frame with aerospace HUD styling
                annotated = results.plot()
                frame_consumer(annotated)

                # Record detection event & auto-capture screenshot when fire or smoke is detected
                if has_fire or has_smoke:
                    self.total_detections_count += 1
                    now_ts = time.time()
                    sig = f"{int(has_fire)}_{int(has_smoke)}_{severity}"
                    cooldown_elapsed = (now_ts - self._last_snapshot_time) >= self.snapshot_cooldown_sec
                    hazard_escalated = sig != self._last_alert_signature and (has_fire or severity != "LOW")

                    if cooldown_elapsed or hazard_escalated:
                        self._last_snapshot_time = now_ts
                        self._last_alert_signature = sig

                        ts_tag = time.strftime("%Y%m%d_%H%M%S", time.localtime(now_ts))
                        ms_tag = int((now_ts % 1) * 1000)
                        hazard_prefix = "fire_smoke" if (has_fire and has_smoke) else "fire" if has_fire else "smoke"
                        event_id = f"{hazard_prefix}_{ts_tag}_{ms_tag:03d}"

                        # Burn subtle HUD timestamp onto saved screenshot copy
                        snap_img = annotated.copy()
                        cv2.putText(
                            snap_img,
                            f"FIREYE AI | {hazard_prefix.upper()} | {time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(now_ts))}",
                            (12, max(24, snap_img.shape[0] - 14)),
                            cv2.FONT_HERSHEY_SIMPLEX,
                            0.55,
                            (53, 213, 252),
                            2,
                            cv2.LINE_AA
                        )

                        snapshot_filename = f"{event_id}.jpg"
                        snapshot_path = self.snapshots_dir / snapshot_filename
                        cv2.imwrite(str(snapshot_path), snap_img)
                        logger.info(f"Auto-screenshot saved: {snapshot_filename} ({severity})")

                        event_data = {
                            "id": event_id,
                            "timestamp": now_ts,
                            "time_str": time.strftime("%H:%M:%S", time.localtime(now_ts)),
                            "detections": detections,
                            "has_fire": has_fire,
                            "has_smoke": has_smoke,
                            "severity": severity,
                            "max_confidence": max([d["confidence"] for d in detections]),
                            "snapshot_url": f"/api/snapshots/{snapshot_filename}",
                            "consecutive_frames": max(self._consecutive_fire_frames, self._consecutive_smoke_frames)
                        }

                        # Maintain up to 200 events in memory
                        self.event_history.insert(0, event_data)
                        if len(self.event_history) > 200:
                            self.event_history.pop()

                        # Notify WebSocket clients
                        for listener in self._listeners:
                            try:
                                listener(event_data)
                            except Exception as ex:
                                logger.error(f"Listener error: {ex}")
                else:
                    self._last_alert_signature = ""

            except Exception as e:
                logger.error(f"Inference error: {e}")

            frames_processed += 1
            now = time.perf_counter()
            if now - last_metric_time >= 1.0:
                self.inference_fps = round(frames_processed / (now - last_metric_time), 1)
                frames_processed = 0
                last_metric_time = now

            # Throttle to target FPS
            target_delay = 1.0 / self.target_fps
            spent = time.perf_counter() - t_frame_start
            if target_delay > spent:
                time.sleep(target_delay - spent)

    def get_status(self) -> Dict[str, Any]:
        return {
            "model_loaded": self.model is not None,
            "model_path": str(self.model_path),
            "classes": list(self.model.names.values()) if self.model else ["smoke", "fire"],
            "conf_threshold": self.conf_threshold,
            "iou_threshold": self.iou_threshold,
            "imgsz": self.imgsz,
            "device": self.device,
            "target_fps": self.target_fps,
            "inference_fps": self.inference_fps,
            "latency_ms": self.inference_latency_ms,
            "total_detections": self.total_detections_count
        }

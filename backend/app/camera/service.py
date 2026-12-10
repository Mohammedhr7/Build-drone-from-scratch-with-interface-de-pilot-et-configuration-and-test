"""
FIREYE V2 — Video Ingestion Service
Hardware-aware camera ingestion with pluggable adapters:
- TestVideoAdapter: Replays recorded flight test video (backend/test_videos/fireeye_video_test.mp4)
- UvcCaptureAdapter: Reads from USB UVC webcam or 5.8GHz analog FPV receiver dongle
- Esp32CamStreamAdapter: Low-latency HTTP MJPEG reader for ESP32-CAM over Wi-Fi
- RtspStreamAdapter: Reads from RTSP/IP stream from companion computer or digital receiver
"""

import cv2
import time
import threading
import logging
import urllib.request
import urllib.error
from urllib.parse import urlsplit, urlunsplit
import numpy as np
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Optional, Tuple, Dict, Any

logger = logging.getLogger("CAMERA_SERVICE")


def normalize_esp32_url(raw_url: str) -> str:
    """Normalize user-provided IP or URL into an ESP32-CAM MJPEG stream URL."""
    url = (raw_url or "").strip()
    if not url:
        return ""
    if not url.lower().startswith(("http://", "https://")):
        url = f"http://{url}"
    # If user typed just http://192.168.1.50 with no port and no path, default to :81/stream
    without_scheme = url.split("://", 1)[1]
    if "/" not in without_scheme:
        if ":" not in without_scheme:
            url = f"{url}:81/stream"
        else:
            url = f"{url}/stream"
    elif without_scheme.endswith("/"):
        url = f"{url}stream"
    return url


class BaseCameraAdapter(ABC):
    last_error: Optional[str] = None

    @abstractmethod
    def start(self) -> bool:
        pass

    @abstractmethod
    def read_frame(self) -> Tuple[bool, Optional[Any]]:
        pass

    @abstractmethod
    def stop(self) -> None:
        pass

    @property
    @abstractmethod
    def is_opened(self) -> bool:
        pass


class TestVideoAdapter(BaseCameraAdapter):
    """Loops a prerecorded flight video file."""
    def __init__(self, video_path: Path):
        self.video_path = video_path
        self._cap: Optional[cv2.VideoCapture] = None
        self.last_error = None

    def start(self) -> bool:
        if not self.video_path.is_file():
            self.last_error = f"Test video file not found: {self.video_path}"
            logger.error(self.last_error)
            return False
        self._cap = cv2.VideoCapture(str(self.video_path))
        return self._cap.isOpened()

    def read_frame(self) -> Tuple[bool, Optional[Any]]:
        if not self._cap or not self._cap.isOpened():
            return False, None

        ok, frame = self._cap.read()
        if not ok:
            # Rewind to loop video seamlessly
            self._cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ok, frame = self._cap.read()
        return ok, frame

    def stop(self) -> None:
        if self._cap:
            self._cap.release()
            self._cap = None

    @property
    def is_opened(self) -> bool:
        return self._cap is not None and self._cap.isOpened()


class UvcCaptureAdapter(BaseCameraAdapter):
    """Captures from local USB webcam or 5.8GHz FPV receiver dongle (ROTG02/UVC)."""
    def __init__(self, device_index: int = 0):
        self.device_index = device_index
        self._cap: Optional[cv2.VideoCapture] = None
        self.last_error = None

    def start(self) -> bool:
        self._cap = cv2.VideoCapture(self.device_index, cv2.CAP_DSHOW)
        if not self._cap.isOpened():
            self._cap = cv2.VideoCapture(self.device_index)
        if not self._cap.isOpened():
            self.last_error = f"Unable to open UVC camera index {self.device_index}."
        return self._cap.isOpened()

    def read_frame(self) -> Tuple[bool, Optional[Any]]:
        if not self._cap or not self._cap.isOpened():
            return False, None
        return self._cap.read()

    def stop(self) -> None:
        if self._cap:
            self._cap.release()
            self._cap = None

    @property
    def is_opened(self) -> bool:
        return self._cap is not None and self._cap.isOpened()


class Esp32CamStreamAdapter(BaseCameraAdapter):
    """
    Dedicated low-latency HTTP MJPEG stream adapter for ESP32-CAM.
    Parses JPEG SOI/EOI markers directly from the HTTP multipart stream so it
    never stalls inside OpenCV's FFmpeg demuxer on Windows and auto-reconnects.
    """
    def __init__(self, stream_url: str):
        self.stream_url = normalize_esp32_url(stream_url)
        self._stop_event = threading.Event()
        self._reader_thread: Optional[threading.Thread] = None
        self._lock = threading.Lock()
        self._latest_frame: Optional[Any] = None
        self._frame_seq = 0
        self._last_read_seq = 0
        self._connected = False
        self.stream_mode = "mjpeg"
        self.last_error: Optional[str] = None

    def start(self) -> bool:
        if not self.stream_url:
            self.last_error = "Empty ESP32-CAM stream URL."
            return False

        self._stop_event.clear()
        self._connected = False
        self.stream_mode = "mjpeg"
        self.last_error = None
        self._latest_frame = None
        self._frame_seq = 0
        self._last_read_seq = 0

        self._reader_thread = threading.Thread(target=self._mjpeg_reader_loop, daemon=True)
        self._reader_thread.start()

        # Wait for the first decoded JPEG, or return the actual first-request
        # failure so the API/UI can explain it. The reader keeps reconnecting.
        deadline = time.perf_counter() + 4.5
        while time.perf_counter() < deadline:
            if self._connected and self._frame_seq > 0:
                return True
            if self.last_error and self._frame_seq == 0 and self.stream_mode != "capture_polling":
                return False
            time.sleep(0.1)

        if self._frame_seq == 0 and not self.last_error:
            self.last_error = f"Connected to {self.stream_url}, but no JPEG frame arrived within 4.5 seconds. Check that /stream is an MJPEG endpoint."
        return self._frame_seq > 0

    def _mjpeg_reader_loop(self):
        # Bypass any local OS/VPN HTTP proxies so LAN/Wi-Fi ESP32-CAM IP connects directly
        direct_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        while not self._stop_event.is_set():
            try:
                logger.info(f"ESP32-CAM connecting directly to {self.stream_url} ...")
                req = urllib.request.Request(
                    self.stream_url,
                    headers={"User-Agent": "FIREYE-V2-GCS/2.0"}
                )
                with direct_opener.open(req, timeout=3.0) as resp:
                    self._connected = True
                    self.last_error = None
                    logger.info(f"ESP32-CAM stream opened (HTTP {resp.status}).")
                    buf = bytearray()
                    while not self._stop_event.is_set():
                        chunk = resp.read(4096)
                        if not chunk:
                            break
                        buf.extend(chunk)

                        # Prevent unbounded memory growth on corrupt streams
                        if len(buf) > 2 * 1024 * 1024:
                            buf = buf[-256 * 1024:]

                        # Extract all complete JPEG frames; keep latest
                        while True:
                            start = buf.find(b'\xff\xd8')
                            if start == -1:
                                if len(buf) > 4:
                                    del buf[:-2]
                                break
                            end = buf.find(b'\xff\xd9', start + 2)
                            if end == -1:
                                if start > 0:
                                    del buf[:start]
                                break

                            jpg_bytes = bytes(buf[start:end + 2])
                            del buf[:end + 2]

                            arr = np.frombuffer(jpg_bytes, dtype=np.uint8)
                            frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                            if frame is not None:
                                with self._lock:
                                    self._latest_frame = frame
                                    self._frame_seq += 1
            except Exception as e:
                self._connected = False
                self.last_error = f"ESP32-CAM stream error ({self.stream_url}): {e}"
                logger.warning(self.last_error)
                # Some no-PSRAM camera builds serve /capture reliably but reset
                # long-lived port-81 MJPEG connections. Fall back to JPEG polling.
                if not self._stop_event.is_set():
                    parsed = urlsplit(self.stream_url)
                    host = parsed.hostname or ""
                    port = parsed.port or 80
                    if port == 81 or parsed.path.rstrip("/").endswith("/stream"):
                        port = 80
                    netloc = host if port == 80 else f"{host}:{port}"
                    capture_url = urlunsplit((parsed.scheme or "http", netloc, "/capture", "", ""))
                    logger.warning(f"Falling back to ESP32-CAM single-JPEG polling: {capture_url}")
                    self.stream_mode = "capture_polling"
                    while not self._stop_event.is_set():
                        try:
                            with direct_opener.open(capture_url, timeout=3.0) as capture_resp:
                                jpeg_bytes = capture_resp.read(2 * 1024 * 1024)
                            frame = cv2.imdecode(np.frombuffer(jpeg_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
                            if frame is None:
                                raise ValueError("/capture returned invalid JPEG data")
                            with self._lock:
                                self._latest_frame = frame
                                self._frame_seq += 1
                                self._connected = True
                                self.last_error = None
                            # Do not artificially cap the single-JPEG fallback at
                            # ~2 FPS; actual capture/HTTP throughput is hardware-bound.
                            time.sleep(0.05)
                        except Exception as capture_error:
                            self._connected = False
                            self.last_error = f"ESP32-CAM capture fallback failed ({capture_url}): {capture_error}"
                            logger.warning(self.last_error)
                            time.sleep(1.0)

    def read_frame(self) -> Tuple[bool, Optional[Any]]:
        with self._lock:
            if self._latest_frame is not None and self._frame_seq != self._last_read_seq:
                self._last_read_seq = self._frame_seq
                return True, self._latest_frame.copy()
        return False, None

    def stop(self) -> None:
        self._stop_event.set()
        self._connected = False
        if self._reader_thread and self._reader_thread.is_alive():
            self._reader_thread.join(timeout=2.0)
        self._reader_thread = None

    @property
    def is_opened(self) -> bool:
        return self._connected


class RtspStreamAdapter(BaseCameraAdapter):
    """Captures from network RTSP/HTTP video stream."""
    def __init__(self, stream_url: str):
        self.stream_url = stream_url
        self._cap: Optional[cv2.VideoCapture] = None
        self.last_error = None

    def start(self) -> bool:
        self._cap = cv2.VideoCapture(self.stream_url)
        if not self._cap.isOpened():
            self.last_error = f"Unable to open RTSP stream: {self.stream_url}"
        return self._cap.isOpened()

    def read_frame(self) -> Tuple[bool, Optional[Any]]:
        if not self._cap or not self._cap.isOpened():
            return False, None
        return self._cap.read()

    def stop(self) -> None:
        if self._cap:
            self._cap.release()
            self._cap = None

    @property
    def is_opened(self) -> bool:
        return self._cap is not None and self._cap.isOpened()


class VideoIngestionService:
    """Manages video capture, frame buffering, and metrics."""
    def __init__(self, test_video_path: Path):
        self.test_video_path = test_video_path
        self.active_adapter_name = "test_video"
        self.active_parameter: Optional[str] = None
        self.adapter: BaseCameraAdapter = TestVideoAdapter(self.test_video_path)

        self.latest_raw_frame: Optional[Any] = None
        self.latest_annotated_frame: Optional[Any] = None
        self._frame_lock = threading.Lock()

        self._worker_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()

        # Telemetry metrics
        self.fps = 0.0
        self.resolution = (1280, 720)
        self.latency_ms = 0.0
        self.frame_count = 0
        self.is_recording = False
        self._video_writer: Optional[cv2.VideoWriter] = None

    def start(self):
        if self._worker_thread and self._worker_thread.is_alive():
            return
        self._stop_event.clear()
        self.adapter.start()
        self._worker_thread = threading.Thread(target=self._capture_loop, daemon=True)
        self._worker_thread.start()
        logger.info(f"Video Ingestion Service started on adapter: {self.active_adapter_name}")

    def stop(self):
        self._stop_event.set()
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=1.5)
        self.adapter.stop()
        if self.is_recording:
            self.stop_recording()
        logger.info("Video Ingestion Service stopped.")

    def set_adapter(self, adapter_type: str, parameter: Optional[str] = None) -> bool:
        """Switch video source adapter."""
        if adapter_type == "esp32cam":
            norm_url = normalize_esp32_url(parameter or "")
            if not norm_url:
                logger.error("ESP32-CAM adapter requires an IP or HTTP stream URL.")
                return False
            parameter = norm_url

        logger.info(f"Switching video adapter to {adapter_type} (param={parameter})...")
        self.stop()

        # Clear stale frames from previous adapter so display & YOLO refresh immediately
        with self._frame_lock:
            self.latest_raw_frame = None
            self.latest_annotated_frame = None
            self.fps = 0.0
            self.frame_count = 0

        if adapter_type == "test_video":
            self.adapter = TestVideoAdapter(self.test_video_path)
            self.active_adapter_name = "test_video"
            self.active_parameter = None
        elif adapter_type == "uvc":
            idx = int(parameter) if (parameter and parameter.isdigit()) else 0
            self.adapter = UvcCaptureAdapter(idx)
            self.active_adapter_name = "uvc"
            self.active_parameter = str(idx)
        elif adapter_type == "esp32cam":
            self.adapter = Esp32CamStreamAdapter(parameter or "")
            self.active_adapter_name = "esp32cam"
            self.active_parameter = parameter
        elif adapter_type == "rtsp":
            url = (parameter or "rtsp://127.0.0.1:8554/live").strip()
            self.adapter = RtspStreamAdapter(url)
            self.active_adapter_name = "rtsp"
            self.active_parameter = url
        else:
            logger.error(f"Unknown adapter type: {adapter_type}")
            return False

        self.start()
        return self.adapter.is_opened

    def _capture_loop(self):
        last_time = time.perf_counter()
        frame_counter = 0

        while not self._stop_event.is_set():
            t0 = time.perf_counter()
            ok, frame = self.adapter.read_frame()

            if ok and frame is not None:
                h, w = frame.shape[:2]
                with self._frame_lock:
                    self.latest_raw_frame = frame
                    self.resolution = (w, h)
                    self.frame_count += 1

                    if self.is_recording and self._video_writer:
                        self._video_writer.write(frame)

                frame_counter += 1
                now = time.perf_counter()
                if now - last_time >= 1.0:
                    self.fps = round(frame_counter / (now - last_time), 1)
                    frame_counter = 0
                    last_time = now

                self.latency_ms = round((time.perf_counter() - t0) * 1000.0, 1)

                # Pace test video playback to ~30 FPS
                if self.active_adapter_name == "test_video":
                    time.sleep(max(0.001, 0.033 - (time.perf_counter() - t0)))
            else:
                time.sleep(0.02)

    def get_latest_raw_frame(self) -> Optional[Any]:
        """Return the latest raw camera frame (used as input for YOLO inference)."""
        with self._frame_lock:
            if self.latest_raw_frame is not None:
                return self.latest_raw_frame.copy()
            return None

    def get_latest_frame(self) -> Optional[Any]:
        """Return the latest annotated frame if available, otherwise the raw frame (for dashboard MJPEG)."""
        with self._frame_lock:
            if self.latest_annotated_frame is not None:
                return self.latest_annotated_frame.copy()
            elif self.latest_raw_frame is not None:
                return self.latest_raw_frame.copy()
            return None

    def update_annotated_frame(self, frame: Any):
        with self._frame_lock:
            self.latest_annotated_frame = frame

    def capture_snapshot(self, dest_path: Path) -> bool:
        frame = self.get_latest_frame()
        if frame is not None:
            dest_path.parent.mkdir(parents=True, exist_ok=True)
            return cv2.imwrite(str(dest_path), frame)
        return False

    def start_recording(self, output_path: Path) -> bool:
        if self.is_recording:
            return True
        w, h = self.resolution
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        output_path.parent.mkdir(parents=True, exist_ok=True)
        self._video_writer = cv2.VideoWriter(str(output_path), fourcc, 25.0, (w, h))
        if self._video_writer.isOpened():
            self.is_recording = True
            logger.info(f"Started video recording to {output_path}")
            return True
        return False

    def stop_recording(self):
        if self.is_recording and self._video_writer:
            self._video_writer.release()
            self._video_writer = None
            self.is_recording = False
            logger.info("Video recording stopped.")

    def get_status(self) -> Dict[str, Any]:
        return {
            "adapter": self.active_adapter_name,
            "parameter": self.active_parameter,
            "is_opened": self.adapter.is_opened,
            "last_error": self.adapter.last_error,
            "stream_mode": getattr(self.adapter, "stream_mode", None),
            "fps": self.fps,
            "resolution": f"{self.resolution[0]}x{self.resolution[1]}",
            "latency_ms": self.latency_ms,
            "frame_count": self.frame_count,
            "is_recording": self.is_recording
        }

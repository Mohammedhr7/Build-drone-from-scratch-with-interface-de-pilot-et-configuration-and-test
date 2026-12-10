"""
FIREYE V2 — USB Serial Transport Adapter
Hardware Target: SpeedyBee F405 AIO USB-C (STM32 USB Virtual COM Port)
"""

import asyncio
import threading
import time
import logging
from typing import Optional
import serial

from .base import BaseTransport

logger = logging.getLogger("USB_SERIAL")

class UsbSerialTransport(BaseTransport):
    def __init__(self):
        super().__init__("UsbSerialTransport")
        self._serial: Optional[serial.Serial] = None
        self._connected = False
        self._port: Optional[str] = None
        self._baudrate = 115200
        self._read_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()

    async def connect(self, target: Optional[str] = None) -> bool:
        """Connect to specified COM port (e.g. 'COM3') at 115200 baud."""
        if not target:
            logger.error("No COM port specified for UsbSerialTransport.")
            return False

        self._port = target
        try:
            self._serial = serial.Serial(
                port=self._port,
                baudrate=self._baudrate,
                timeout=0.1,
                write_timeout=1.0
            )
            self._connected = True
            self.connection_time = time.time()
            self._stop_event.clear()

            self._read_thread = threading.Thread(target=self._reader_loop, daemon=True)
            self._read_thread.start()

            logger.info(f"Connected to {self._port} @ {self._baudrate} baud.")
            if self.on_state_changed:
                self.on_state_changed(self.name, True)
            return True
        except Exception as e:
            logger.error(f"Failed to open serial port {self._port}: {e}")
            self._connected = False
            return False

    async def disconnect(self) -> None:
        self._connected = False
        self._stop_event.set()
        if self._serial:
            try:
                self._serial.close()
            except Exception:
                pass
            self._serial = None

        if self._read_thread and self._read_thread.is_alive():
            self._read_thread.join(timeout=1.0)

        logger.info(f"Disconnected from {self._port}.")
        if self.on_state_changed:
            self.on_state_changed(self.name, False)

    @property
    def is_connected(self) -> bool:
        return self._connected and (self._serial is not None and self._serial.is_open)

    async def send(self, data: bytes) -> bool:
        if not self.is_connected or not self._serial:
            return False

        try:
            t0 = time.perf_counter()
            self._serial.write(data)
            self.bytes_sent += len(data)
            self.packets_sent += 1
            self.last_latency_ms = (time.perf_counter() - t0) * 1000.0
            return True
        except Exception as e:
            logger.error(f"Serial write error on {self._port}: {e}")
            self.crc_errors += 1
            return False

    def _reader_loop(self):
        """Dedicated background reader thread."""
        while not self._stop_event.is_set() and self._serial and self._serial.is_open:
            try:
                raw = self._serial.read(64)
                if raw:
                    self.bytes_received += len(raw)
                    self.packets_received += 1
                    if self.on_data_received:
                        self.on_data_received(raw)
                else:
                    time.sleep(0.005)
            except Exception as ex:
                if not self._stop_event.is_set():
                    logger.error(f"Serial read exception on {self._port}: {ex}")
                    self._connected = False
                break

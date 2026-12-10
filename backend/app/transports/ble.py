"""
FIREYE V2 — Bluetooth Low Energy (BLE) Transport Adapter
Hardware Target: SpeedyBee F405 AIO Integrated BLE (Telink BLE UART Bridge)
"""

import asyncio
import logging
import time
from typing import Optional, List, Dict, Any

from bleak import BleakClient, BleakScanner
from .base import BaseTransport

logger = logging.getLogger("BLE_TRANSPORT")

# Default candidate UUIDs for SpeedyBee / Telink BLE UART
DEFAULT_WRITE_UUIDS = [
    "0000abf1-0000-1000-8000-00805f9b34fb",
    "0000ffe1-0000-1000-8000-00805f9b34fb",
    "00000002-0000-1000-8000-00805f9b34fb",
    "6e400002-b5a3-f393-e0a9-e50e24dcca9e",
    "00001001-0000-1000-8000-00805f9b34fb",
]
DEFAULT_NOTIFY_UUIDS = [
    "0000abf2-0000-1000-8000-00805f9b34fb",
    "0000ffe1-0000-1000-8000-00805f9b34fb",
    "00000003-0000-1000-8000-00805f9b34fb",
    "6e400003-b5a3-f393-e0a9-e50e24dcca9e",
    "00001002-0000-1000-8000-00805f9b34fb",
]

class BleTransport(BaseTransport):
    def __init__(self):
        super().__init__("BleTransport")
        self._client: Optional[BleakClient] = None
        self._address: Optional[str] = None
        self._write_char: Optional[str] = None
        self._notify_char: Optional[str] = None
        self._connected = False
        self._write_lock = asyncio.Lock()

    async def connect(self, target: Optional[str] = None) -> bool:
        if not target:
            logger.error("No target BLE MAC address provided.")
            return False

        self._address = target
        logger.info(f"Initiating BLE connection to {self._address}...")

        try:
            # On Windows WinRT, finding the BLEDevice object via active scan ensures connection handle
            logger.info(f"Scanning for BLE device handle: {self._address}...")
            device = await BleakScanner.find_device_by_address(self._address, timeout=8.0)
            
            client_target = device if device else self._address
            logger.info(f"Found device handle: {device.name if device else 'Fallback to address'}. Connecting...")

            self._client = BleakClient(client_target, timeout=15.0)
            await self._client.connect()
            self._connected = self._client.is_connected
            self.connection_time = time.time()
            logger.info(f"BLE Connected: {self._connected}")

            # Enumerate services to locate RX/TX characteristics
            services = self._client.services
            write_char = None
            notify_char = None

            # Pass 1: Prioritize known candidate UUIDs
            for service in services:
                for char in service.characteristics:
                    uuid_str = char.uuid.lower()
                    if uuid_str in DEFAULT_WRITE_UUIDS and not write_char:
                        write_char = char.uuid
                    if uuid_str in DEFAULT_NOTIFY_UUIDS and not notify_char:
                        notify_char = char.uuid

            # Pass 2: Fallback to any characteristic supporting write / notify
            if not write_char or not notify_char:
                for service in services:
                    for char in service.characteristics:
                        props = char.properties
                        if ("write" in props or "write-without-response" in props) and not write_char:
                            write_char = char.uuid
                        if ("notify" in props or "indicate" in props) and not notify_char:
                            notify_char = char.uuid

            self._write_char = write_char
            self._notify_char = notify_char
            logger.info(f"Bound BLE Characteristics - Write: {self._write_char}, Notify: {self._notify_char}")

            if not self._write_char or not self._notify_char:
                logger.warning("Could not automatically locate candidate RX/TX characteristics on BLE device.")
                await self.disconnect()
                return False

            # Subscribe to notifications
            await self._client.start_notify(self._notify_char, self._handle_notification)

            if self.on_state_changed:
                self.on_state_changed(self.name, True)
            return True

        except Exception as e:
            logger.error(f"Failed to connect to BLE device {self._address}: {e}")
            self._connected = False
            return False

    def _handle_notification(self, sender, data: bytearray):
        self.bytes_received += len(data)
        self.packets_received += 1
        if self.on_data_received:
            self.on_data_received(bytes(data))

    async def disconnect(self) -> None:
        self._connected = False
        if self._client:
            try:
                if self._notify_char:
                    await self._client.stop_notify(self._notify_char)
                await self._client.disconnect()
            except Exception:
                pass
            self._client = None

        logger.info(f"Disconnected from BLE device {self._address}.")
        if self.on_state_changed:
            self.on_state_changed(self.name, False)

    @property
    def is_connected(self) -> bool:
        return self._connected and (self._client is not None and self._client.is_connected)

    async def send(self, data: bytes) -> bool:
        if not self.is_connected or not self._client or not self._write_char:
            return False

        async with self._write_lock:
            try:
                t0 = time.perf_counter()
                # Send atomically in one GATT write when MTU allows (avoids 20+2 split corruption)
                mtu_payload = max(20, (getattr(self._client, "mtu_size", 23) or 23) - 3)
                chunk_size = mtu_payload if len(data) <= mtu_payload else 20
                for i in range(0, len(data), chunk_size):
                    chunk = data[i:i+chunk_size]
                    await self._client.write_gatt_char(self._write_char, chunk, response=False)
                    if i + chunk_size < len(data):
                        await asyncio.sleep(0.015)

                self.bytes_sent += len(data)
                self.packets_sent += 1
                self.last_latency_ms = (time.perf_counter() - t0) * 1000.0
                return True
            except Exception as e:
                logger.error(f"BLE write error: {e}")
                self.crc_errors += 1
                return False

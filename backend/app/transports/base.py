"""
FIREYE V2 — Abstract Communication Transport Interface
All transports (BleTransport, UsbSerialTransport, SimulationTransport) implement this contract.
"""

from abc import ABC, abstractmethod
from typing import Optional, Callable, Dict, Any
import time

class BaseTransport(ABC):
    def __init__(self, name: str):
        self.name = name
        self.on_data_received: Optional[Callable[[bytes], None]] = None
        self.on_state_changed: Optional[Callable[[str, bool], None]] = None
        
        # Telemetry and diagnostics counters
        self.bytes_sent = 0
        self.bytes_received = 0
        self.packets_sent = 0
        self.packets_received = 0
        self.crc_errors = 0
        self.last_latency_ms = 0.0
        self.connection_time: Optional[float] = None

    @abstractmethod
    async def connect(self, target: Optional[str] = None) -> bool:
        """Connect to the given target (COM port, BLE MAC, or 'sim')."""
        pass

    @abstractmethod
    async def disconnect(self) -> None:
        """Disconnect and release hardware resources."""
        pass

    @abstractmethod
    async def send(self, data: bytes) -> bool:
        """Send raw bytes over the transport."""
        pass

    @property
    @abstractmethod
    def is_connected(self) -> bool:
        """Return True if the transport is actively connected."""
        pass

    def get_metrics(self) -> Dict[str, Any]:
        """Return transport health and performance telemetry."""
        uptime = time.time() - self.connection_time if (self.is_connected and self.connection_time) else 0.0
        return {
            "transport": self.name,
            "connected": self.is_connected,
            "uptime_seconds": round(uptime, 1),
            "bytes_sent": self.bytes_sent,
            "bytes_received": self.bytes_received,
            "packets_sent": self.packets_sent,
            "packets_received": self.packets_received,
            "crc_errors": self.crc_errors,
            "last_latency_ms": round(self.last_latency_ms, 2)
        }

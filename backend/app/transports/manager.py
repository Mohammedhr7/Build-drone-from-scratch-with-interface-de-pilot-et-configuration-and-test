"""
FIREYE V2 — Connection & Telemetry Manager
Coordinates communication transports, sends scheduled MSP queries,
and maintains live telemetry state for the Ground Control Station.
"""

import asyncio
import logging
import time
from typing import Optional, Dict, Any, Callable, List

from .base import BaseTransport
from .simulation import SimulationTransport
from .usb_serial import UsbSerialTransport
from .ble import BleTransport
from ..msp.protocol import MSPCodec, MSPParser, MSPCommand

logger = logging.getLogger("CONNECTION_MANAGER")

class ConnectionManager:
    def __init__(self):
        self.transports: Dict[str, BaseTransport] = {
            "sim": SimulationTransport(),
            "serial": UsbSerialTransport(),
            "ble": BleTransport(),
        }
        self.active_transport_name: str = "sim"
        self.rx_buffer = bytearray()
        self._polling_task: Optional[asyncio.Task] = None
        self._listeners: List[Callable[[Dict[str, Any]], None]] = []
        self._msp_ack_waiters: Dict[int, asyncio.Future] = {}
        self.last_fc_status_received_at = 0.0
        self.pause_polling = False

        # Centralized live telemetry state
        self.latest_telemetry: Dict[str, Any] = {
            "connected": False,
            "transport": "sim",
            "timestamp": time.time(),
            "fc_variant": "BTFL",
            "fc_version": "4.5.1",
            "board_info": "SP4A",
            "api_version": "1.45",
            "status": {
                "cycle_time_us": 250,
                "cpu_load_percent": 18.5,
                "i2c_errors": 0,
                "is_armed": False,
                "flight_mode": "ANGLE",
                "sensors": {"acc": True, "baro": True, "mag": False, "gps": False}
            },
            "attitude": {"roll": 0.0, "pitch": 0.0, "yaw": 0.0},
            "altitude": {"altitude_m": 0.0, "vario_ms": 0.0},
            "battery": {
                "voltage_v": 16.2,
                "cell_count": 4,
                "amperage_a": 0.65,
                "mah_drawn": 0,
                "battery_state": "OK",
                "rssi_percent": 95
            },
            "imu": {
                "acc_x": 0.0, "acc_y": 0.0, "acc_z": 1.0,
                "gyro_roll": 0.0, "gyro_pitch": 0.0, "gyro_yaw": 0.0
            },
            "motors": {
                "m1": 1000, "m2": 1000, "m3": 1000, "m4": 1000,
                # Crucial hardware limitation
                "esc_telemetry": "NOT AVAILABLE"
            },
            "rc": {
                "roll": 1500, "pitch": 1500, "yaw": 1500, "throttle": 1000,
                "aux1": 1000, "aux2": 1000, "aux3": 1000, "aux4": 1000
            },
            "metrics": {
                "packets_sent": 0,
                "packets_received": 0,
                "crc_errors": 0,
                "latency_ms": 0.0,
                "uptime_seconds": 0.0
            }
        }

        # Wire transport callbacks
        for transport in self.transports.values():
            transport.on_data_received = self._on_bytes_received
            transport.on_state_changed = self._on_state_changed

    @property
    def active_transport(self) -> BaseTransport:
        return self.transports[self.active_transport_name]

    def add_listener(self, callback: Callable[[Dict[str, Any]], None]):
        self._listeners.append(callback)

    def remove_listener(self, callback: Callable[[Dict[str, Any]], None]):
        if callback in self._listeners:
            self._listeners.remove(callback)

    async def switch_transport(self, name: str, target: Optional[str] = None) -> bool:
        """Switch active communication transport."""
        if name not in self.transports:
            logger.error(f"Unknown transport: {name}")
            return False

        logger.info(f"Switching transport from {self.active_transport_name} to {name}...")
        
        # Disconnect previous transport
        if self.active_transport.is_connected:
            await self.active_transport.disconnect()

        self.active_transport_name = name
        self.rx_buffer.clear()
        success = await self.active_transport.connect(target)
        
        self.latest_telemetry["connected"] = self.active_transport.is_connected
        self.latest_telemetry["transport"] = self.active_transport_name

        if success and not self._polling_task:
            self._polling_task = asyncio.create_task(self._msp_polling_loop())

        return success

    async def start(self):
        """Start default transport (simulation on startup)."""
        await self.switch_transport("sim")

    async def stop(self):
        if self._polling_task:
            self._polling_task.cancel()
            self._polling_task = None
        if self.active_transport.is_connected:
            await self.active_transport.disconnect()

    def _on_state_changed(self, name: str, connected: bool):
        if name == self.active_transport_name:
            self.latest_telemetry["connected"] = connected
            self._notify_listeners()

    def _on_bytes_received(self, data: bytes):
        """Process incoming raw stream, extract MSP frames."""
        self.rx_buffer.extend(data)
        
        while True:
            parsed, consumed = MSPCodec.parse_packet(self.rx_buffer)
            if not parsed or consumed == 0:
                break
            
            # Remove consumed bytes from buffer
            del self.rx_buffer[:consumed]
            self._handle_msp_response(parsed["cmd"], parsed["payload"], parsed.get("is_error", False))

    def _handle_msp_response(self, cmd: int, payload: bytes, is_error: bool = False):
        """Dispatch parsed MSP responses into telemetry state."""
        if cmd == MSPCommand.MSP_STATUS and not is_error:
            self.last_fc_status_received_at = time.monotonic()
        waiter = self._msp_ack_waiters.get(cmd)
        if waiter and not waiter.done():
            waiter.set_result(not is_error)
        try:
            if cmd == MSPCommand.MSP_API_VERSION:
                api = MSPParser.parse_api_version(payload)
                self.latest_telemetry["api_version"] = api.get("api_version", "1.45")
            elif cmd == MSPCommand.MSP_FC_VARIANT:
                var = MSPParser.parse_fc_variant(payload)
                self.latest_telemetry["fc_variant"] = var.get("fc_variant", "BTFL")
            elif cmd == MSPCommand.MSP_FC_VERSION:
                ver = MSPParser.parse_fc_version(payload)
                self.latest_telemetry["fc_version"] = ver.get("fc_version", "4.5.1")
            elif cmd == MSPCommand.MSP_BOARD_INFO:
                b_info = MSPParser.parse_board_info(payload)
                self.latest_telemetry["board_info"] = b_info.get("board_identifier", "SP4A")
            elif cmd == MSPCommand.MSP_STATUS:
                status = MSPParser.parse_status(payload)
                self.latest_telemetry["status"].update(status)
            elif cmd == MSPCommand.MSP_RAW_IMU:
                imu = MSPParser.parse_raw_imu(payload)
                self.latest_telemetry["imu"].update(imu)
            elif cmd == MSPCommand.MSP_ATTITUDE:
                att = MSPParser.parse_attitude(payload)
                self.latest_telemetry["attitude"].update(att)
            elif cmd == MSPCommand.MSP_ALTITUDE:
                alt = MSPParser.parse_altitude(payload)
                self.latest_telemetry["altitude"].update(alt)
            elif cmd == MSPCommand.MSP_ANALOG:
                ana = MSPParser.parse_analog(payload)
                self.latest_telemetry["battery"].update({
                    "voltage_v": ana.get("voltage_v", 16.2),
                    "mah_drawn": ana.get("mah_drawn", 0),
                    "rssi_percent": ana.get("rssi_percent", 95),
                    "amperage_a": ana.get("amperage_a", 0.65)
                })
            elif cmd == MSPCommand.MSP_BATTERY_STATE:
                bat = MSPParser.parse_battery_state(payload)
                self.latest_telemetry["battery"].update(bat)
            elif cmd == MSPCommand.MSP_MOTOR:
                m = MSPParser.parse_motor(payload)
                self.latest_telemetry["motors"].update(m)
            elif cmd == MSPCommand.MSP_RC:
                rc = MSPParser.parse_rc(payload)
                self.latest_telemetry["rc"].update(rc)
        except Exception as e:
            logger.error(f"Error decoding MSP response for cmd {cmd}: {e}")

    async def send_msp_command_confirmed(self, cmd: int, payload: bytes = b'', timeout: float = 1.0) -> bool:
        """Send an MSP command and require the FC's matching MSP response."""
        if not self.active_transport.is_connected:
            return False
        loop = asyncio.get_running_loop()
        waiter = loop.create_future()
        self._msp_ack_waiters[cmd] = waiter
        try:
            if not await self.send_msp_command(cmd, payload):
                return False
            try:
                return bool(await asyncio.wait_for(waiter, timeout=timeout))
            except asyncio.TimeoutError:
                return False
        finally:
            if self._msp_ack_waiters.get(cmd) is waiter:
                self._msp_ack_waiters.pop(cmd, None)

    async def send_msp_command(self, cmd: int, payload: bytes = b'') -> bool:
        """Send an MSP command over the active transport."""
        packet = MSPCodec.encode_v1(cmd, payload)
        return await self.active_transport.send(packet)

    async def _msp_polling_loop(self):
        """Cyclic query loop to read telemetry from flight controller."""
        tick = 0
        while True:
            try:
                await asyncio.sleep(0.05) # 20 Hz base tick
                tick += 1

                if self.active_transport.is_connected and not self.pause_polling:
                    if self.active_transport_name == "ble":
                        # BLE UART bridge has limited bandwidth (~10-15 packets/sec).
                        # Poll at a gentle 4Hz (every 4th tick = 200ms) so motor/stop commands never queue behind telemetry.
                        if tick % 4 == 0:
                            phase = (tick // 4) % 4
                            if phase == 0:
                                await self.send_msp_command(MSPCommand.MSP_ATTITUDE)
                                await self.send_msp_command(MSPCommand.MSP_MOTOR)
                            elif phase == 1:
                                await self.send_msp_command(MSPCommand.MSP_STATUS)
                                await self.send_msp_command(MSPCommand.MSP_BATTERY_STATE)
                            elif phase == 2:
                                await self.send_msp_command(MSPCommand.MSP_RAW_IMU)
                                await self.send_msp_command(MSPCommand.MSP_ALTITUDE)
                            else:
                                await self.send_msp_command(MSPCommand.MSP_RC)
                                await self.send_msp_command(MSPCommand.MSP_ANALOG)
                    else:
                        # USB Serial / Simulation: full 20 Hz polling
                        await self.send_msp_command(MSPCommand.MSP_ATTITUDE)
                        await self.send_msp_command(MSPCommand.MSP_RAW_IMU)
                        await self.send_msp_command(MSPCommand.MSP_ALTITUDE)

                        if tick % 2 == 0:
                            await self.send_msp_command(MSPCommand.MSP_MOTOR)
                            await self.send_msp_command(MSPCommand.MSP_RC)

                        if tick % 5 == 0:
                            await self.send_msp_command(MSPCommand.MSP_STATUS)
                            await self.send_msp_command(MSPCommand.MSP_ANALOG)
                            await self.send_msp_command(MSPCommand.MSP_BATTERY_STATE)

                    # Interrogate Board & Version info once every 10 seconds
                    if tick % 200 == 1:
                        await self.send_msp_command(MSPCommand.MSP_API_VERSION)
                        await self.send_msp_command(MSPCommand.MSP_FC_VARIANT)
                        await self.send_msp_command(MSPCommand.MSP_FC_VERSION)
                        await self.send_msp_command(MSPCommand.MSP_BOARD_INFO)

                # Update metrics
                self.latest_telemetry["timestamp"] = time.time()
                self.latest_telemetry["metrics"] = self.active_transport.get_metrics()
                self._notify_listeners()

            except asyncio.CancelledError:
                break
            except Exception as ex:
                logger.error(f"Exception in MSP polling loop: {ex}")
                await asyncio.sleep(0.5)

    def _notify_listeners(self):
        for listener in self._listeners:
            try:
                listener(self.latest_telemetry)
            except Exception as e:
                logger.error(f"Error in telemetry listener: {e}")

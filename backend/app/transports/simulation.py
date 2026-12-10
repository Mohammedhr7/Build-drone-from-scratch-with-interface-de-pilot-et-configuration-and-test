"""
FIREYE V2 — Simulation Transport Adapter
Simulates a real Betaflight Flight Controller running on SpeedyBee F405 AIO.
Answers MSP commands with valid encoded packets and updates telemetry dynamically.
"""

import asyncio
import math
import struct
import time
import random
from typing import Optional, Dict, Any

from .base import BaseTransport
from ..msp.protocol import MSPCodec, MSPCommand

class SimulationTransport(BaseTransport):
    def __init__(self):
        super().__init__("SimulationTransport")
        self._connected = False
        self._running = False
        self._sim_task: Optional[asyncio.Task] = None
        
        # Flight state variables
        self.roll = 0.0      # degrees
        self.pitch = 0.0     # degrees
        self.yaw = 180.0     # degrees
        self.altitude = 18.5 # meters
        self.vario = 0.0     # m/s
        self.battery_voltage = 16.2 # 4S LiPo (Volts)
        self.battery_current = 4.2  # Amperes
        self.mah_drawn = 250
        self.rssi = 95       # %
        self.is_armed = False
        self.flight_mode = "ANGLE"
        
        # RC Inputs from pilot station
        self.rc_roll = 1500
        self.rc_pitch = 1500
        self.rc_yaw = 1500
        self.rc_throttle = 1000
        self.rc_aux1 = 1000 # Arm switch
        
        # Motor outputs
        self.m1 = 1000
        self.m2 = 1000
        self.m3 = 1000
        self.m4 = 1000

    async def connect(self, target: Optional[str] = None) -> bool:
        self._connected = True
        self._running = True
        self.connection_time = time.time()
        self._sim_task = asyncio.create_task(self._simulation_loop())
        if self.on_state_changed:
            self.on_state_changed(self.name, True)
        return True

    async def disconnect(self) -> None:
        self._connected = False
        self._running = False
        if self._sim_task:
            self._sim_task.cancel()
        if self.on_state_changed:
            self.on_state_changed(self.name, False)

    @property
    def is_connected(self) -> bool:
        return self._connected

    def set_rc_input(self, roll: int, pitch: int, yaw: int, throttle: int, arm: bool = False, flight_mode: str = "ANGLE"):
        """Update pilot stick inputs in simulation."""
        self.rc_roll = roll
        self.rc_pitch = pitch
        self.rc_yaw = yaw
        self.rc_throttle = throttle
        self.is_armed = arm
        self.rc_aux1 = 1800 if arm else 1000
        self.flight_mode = flight_mode.upper() if flight_mode else "ANGLE"

    def set_sim_motors(self, m1: int, m2: int, m3: int, m4: int):
        """Update simulated motor values (for motor diagnostics test)."""
        self.m1 = m1
        self.m2 = m2
        self.m3 = m3
        self.m4 = m4

    async def _simulation_loop(self):
        """Background physics & telemetry evolution."""
        t = 0.0
        while self._running:
            await asyncio.sleep(0.05) # 20 Hz loop
            t += 0.05

            if self.is_armed:
                # Dynamic physics response to stick inputs
                target_roll = (self.rc_roll - 1500) / 500.0 * 25.0
                target_pitch = (self.rc_pitch - 1500) / 500.0 * 25.0
                yaw_rate = (self.rc_yaw - 1500) / 500.0 * 45.0
                throttle_pct = max(0.0, (self.rc_throttle - 1000) / 1000.0)

                # Smooth movement + realistic sensor noise
                self.roll += (target_roll - self.roll) * 0.15 + (random.random() - 0.5) * 0.3
                self.pitch += (target_pitch - self.pitch) * 0.15 + (random.random() - 0.5) * 0.3
                self.yaw = (self.yaw + yaw_rate * 0.05 + 360.0) % 360.0

                # Altitude dynamics
                climb_rate = (throttle_pct - 0.45) * 3.0 # hover around 45% throttle
                self.vario = climb_rate + (random.random() - 0.5) * 0.1
                self.altitude = max(0.0, self.altitude + self.vario * 0.05)

                # Motor outputs reflect throttle + stabilization
                base_motor = 1070 + int(throttle_pct * 850)
                self.m1 = max(1000, min(2000, base_motor - int(self.roll * 5) + int(self.pitch * 5)))
                self.m2 = max(1000, min(2000, base_motor + int(self.roll * 5) + int(self.pitch * 5)))
                self.m3 = max(1000, min(2000, base_motor - int(self.roll * 5) - int(self.pitch * 5)))
                self.m4 = max(1000, min(2000, base_motor + int(self.roll * 5) - int(self.pitch * 5)))

                # Battery discharge
                self.battery_current = 2.5 + throttle_pct * 18.0 + (random.random() * 0.5)
                self.mah_drawn += (self.battery_current * 1000.0 / 3600.0) * 0.05
                self.battery_voltage = max(13.8, 16.4 - (self.mah_drawn / 1500.0) * 2.4 - (self.battery_current * 0.02))
            else:
                # Disarmed state
                self.roll = math.sin(t * 0.8) * 0.8
                self.pitch = math.cos(t * 0.6) * 0.6
                self.vario = 0.0
                if self.m1 < 1050:
                    self.m1 = 1000
                    self.m2 = 1000
                    self.m3 = 1000
                    self.m4 = 1000
                self.battery_current = 0.65 # idle draw of FC, VTX, CAM, AI companion

    async def send(self, data: bytes) -> bool:
        """Handle incoming MSP request packet and respond."""
        if not self._connected:
            return False
        
        self.bytes_sent += len(data)
        self.packets_sent += 1
        t_start = time.perf_counter()

        # Parse request packet using MSPCodec
        buf = bytearray(data)
        parsed, consumed = MSPCodec.parse_packet(buf)
        if not parsed:
            return False

        cmd = parsed["cmd"]
        resp_payload = b''

        if cmd == MSPCommand.MSP_API_VERSION:
            resp_payload = struct.pack('<BBB', 1, 1, 45) # MSP v1, API 1.45
        elif cmd == MSPCommand.MSP_FC_VARIANT:
            resp_payload = b'BTFL'
        elif cmd == MSPCommand.MSP_FC_VERSION:
            resp_payload = struct.pack('<BBB', 4, 5, 1) # Betaflight 4.5.1
        elif cmd == MSPCommand.MSP_BOARD_INFO:
            resp_payload = b'SP4A' + struct.pack('<H', 1) # SpeedyBee F405 AIO, rev 1
        elif cmd == MSPCommand.MSP_STATUS:
            sensor_flags = (1 << 0) | (1 << 1) # acc + baro
            flight_mode_flags = (1 << 0) if self.is_armed else 0
            resp_payload = struct.pack('<HHHI B', 250, 0, sensor_flags, flight_mode_flags, 0)
        elif cmd == MSPCommand.MSP_RAW_IMU:
            # 9 signed 16-bit values
            acc_x = int(math.sin(self.roll * math.pi / 180.0) * 512.0)
            acc_y = int(-math.sin(self.pitch * math.pi / 180.0) * 512.0)
            acc_z = int(512.0 + (random.random() - 0.5) * 10)
            gyr_x = int((random.random() - 0.5) * 30)
            gyr_y = int((random.random() - 0.5) * 30)
            gyr_z = int((random.random() - 0.5) * 20)
            resp_payload = struct.pack('<9h', acc_x, acc_y, acc_z, gyr_x, gyr_y, gyr_z, 0, 0, 0)
        elif cmd == MSPCommand.MSP_ATTITUDE:
            # roll/pitch in 0.1 deg, yaw in deg
            r = int(self.roll * 10.0)
            p = int(self.pitch * 10.0)
            y = int(self.yaw)
            resp_payload = struct.pack('<3h', r, p, y)
        elif cmd == MSPCommand.MSP_ALTITUDE:
            alt_cm = int(self.altitude * 100.0)
            vario_cms = int(self.vario * 100.0)
            resp_payload = struct.pack('<ih', alt_cm, vario_cms)
        elif cmd == MSPCommand.MSP_ANALOG:
            vbat = int(self.battery_voltage * 10.0)
            mah = int(self.mah_drawn)
            rssi = int(self.rssi * 10.23)
            amps = int(self.battery_current * 100.0)
            resp_payload = struct.pack('<BH H h', vbat, mah, rssi, amps)
        elif cmd == MSPCommand.MSP_BATTERY_STATE:
            cell_count = 4
            capacity = 1500
            v_mv = int(self.battery_voltage * 100.0)
            mah = int(self.mah_drawn)
            amps = int(self.battery_current * 100.0)
            state = 0 if self.battery_voltage > 14.4 else 1 # OK or WARNING
            resp_payload = struct.pack('<BHHHhB', cell_count, capacity, v_mv, mah, amps, state)
        elif cmd == MSPCommand.MSP_MOTOR:
            resp_payload = struct.pack('<4H', self.m1, self.m2, self.m3, self.m4)
        elif cmd == MSPCommand.MSP_MOTOR_CONFIG:
            resp_payload = struct.pack('<HHH', 1070, 2000, 1000)
        elif cmd == MSPCommand.MSP_RC:
            resp_payload = struct.pack('<8H', self.rc_roll, self.rc_pitch, self.rc_yaw, self.rc_throttle, self.rc_aux1, 1000, 1000, 1000)
        elif cmd == MSPCommand.MSP_BOXNAMES:
            resp_payload = b'ARM;ANGLE;HORIZON;FAILSAFE;AIRMODE;'
        elif cmd == MSPCommand.MSP_BOXIDS:
            resp_payload = bytes([0, 1, 2, 27, 28])
        elif cmd == MSPCommand.MSP_SET_MOTOR:
            # Motor test packet: array of 4 uint16 motor values
            if len(parsed["payload"]) >= 8:
                m1, m2, m3, m4 = struct.unpack('<4H', parsed["payload"][:8])
                self.set_sim_motors(m1, m2, m3, m4)
            resp_payload = b''

        # Encode response packet
        resp_packet = b'$M>' + bytes([len(resp_payload), cmd]) + resp_payload
        chk = len(resp_payload) ^ cmd
        for b in resp_payload:
            chk ^= b
        resp_packet += bytes([chk])

        self.bytes_received += len(resp_packet)
        self.packets_received += 1
        self.last_latency_ms = (time.perf_counter() - t_start) * 1000.0

        # Deliver to callback
        if self.on_data_received:
            self.on_data_received(resp_packet)

        return True

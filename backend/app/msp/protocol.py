"""
FIREYE V2 — Dedicated Betaflight MSP (MultiWii Serial Protocol) Engine
Supports MSP v1 and MSP v2 Framing, Encoding, Decoding, and Checksum Validation.
Reference: https://betaflight.com/docs/development/MSP-Protocol-Reference-Dev
"""

import struct
from enum import IntEnum
from typing import Optional, Tuple, Dict, Any, List

class MSPCommand(IntEnum):
    # MSP v1 Command IDs
    MSP_API_VERSION = 1
    MSP_FC_VARIANT = 2
    MSP_FC_VERSION = 3
    MSP_BOARD_INFO = 4
    MSP_BUILD_INFO = 5
    MSP_NAME = 10
    
    MSP_STATUS = 101
    MSP_RAW_IMU = 102
    MSP_SERVO = 103
    MSP_MOTOR = 104
    MSP_RC = 105
    MSP_RAW_GPS = 106
    MSP_COMP_GPS = 107
    MSP_ATTITUDE = 108
    MSP_ALTITUDE = 109
    MSP_ANALOG = 110
    MSP_RC_TUNING = 111
    MSP_PID = 112
    MSP_BOX = 113
    MSP_MISC = 114
    MSP_MOTOR_PINS = 115
    MSP_BOXNAMES = 116
    MSP_PIDNAMES = 117
    MSP_WP = 118
    MSP_BOXIDS = 119
    MSP_SERVO_CONF = 120
    MSP_NAV_STATUS = 121
    MSP_NAV_CONFIG = 122
    MSP_MOTOR_3D_CONFIG = 124
    MSP_RC_DEADBAND = 125
    MSP_SENSOR_ALIGNMENT = 126
    MSP_LED_STRIP_MODECOLOR = 127
    MSP_VOLTAGE_METERS = 128
    MSP_CURRENT_METERS = 129
    MSP_BATTERY_STATE = 130
    MSP_MOTOR_CONFIG = 131
    MSP_GPS_CONFIG = 132
    MSP_COMPASS_CONFIG = 133
    MSP_ESC_SENSOR_DATA = 134
    MSP_GPS_RESCUE = 135
    
    # Motor test write command
    MSP_SET_MOTOR = 214
    MSP_SET_PID = 202
    MSP_SET_RAW_RC = 200

# MSP v2 Function codes
MSP2_COMMON_SERIAL_CONFIG = 0x1009
MSP2_INAV_ANALOG = 0x2002

class MSPCodec:
    """Encodes and decodes MSP v1 and MSP v2 packets."""

    @staticmethod
    def crc8_dvb_s2(crc: int, ch: int) -> int:
        """Calculates CRC8-DVB-S2 for MSP v2."""
        crc ^= ch
        for _ in range(8):
            if crc & 0x80:
                crc = ((crc << 1) & 0xFF) ^ 0xD5
            else:
                crc = (crc << 1) & 0xFF
        return crc

    @classmethod
    def encode_v1(cls, cmd: int, payload: bytes = b'') -> bytes:
        """
        Encode MSP v1 request packet.
        Format: $M< [size (1B)] [cmd (1B)] [payload (N B)] [checksum (1B)]
        Checksum: XOR of size, cmd, and all payload bytes.
        """
        size = len(payload)
        checksum = size ^ (cmd & 0xFF)
        for b in payload:
            checksum ^= b
        return b'$M<' + bytes([size, cmd & 0xFF]) + payload + bytes([checksum])

    @classmethod
    def encode_v2(cls, function: int, payload: bytes = b'', flag: int = 0) -> bytes:
        """
        Encode MSP v2 request packet.
        Format: $X< [flag (1B)] [function (2B LE)] [size (2B LE)] [payload (N B)] [crc8 (1B)]
        """
        size = len(payload)
        header = struct.pack('<BHH', flag, function, size)
        crc = 0
        for b in header:
            crc = cls.crc8_dvb_s2(crc, b)
        for b in payload:
            crc = cls.crc8_dvb_s2(crc, b)
        return b'$X<' + header + payload + bytes([crc])

    @classmethod
    def parse_packet(cls, buffer: bytearray) -> Tuple[Optional[Dict[str, Any]], int]:
        """
        Scans a bytearray for valid MSP v1 or v2 response packets.
        Returns: (parsed_packet_dict, bytes_consumed)
        """
        while len(buffer) >= 6:
            # Check for MSP v1 response: '$M>' or error '$M!'
            if buffer[0:2] == b'$M' and buffer[2] in (ord('>'), ord('!')):
                is_error = buffer[2] == ord('!')
                size = buffer[3]
                packet_len = 6 + size
                if len(buffer) < packet_len:
                    # Packet incomplete, wait for more bytes
                    return None, 0
                
                cmd = buffer[4]
                payload = bytes(buffer[5:5+size])
                expected_crc = buffer[5+size]

                # Verify checksum
                calc_crc = size ^ cmd
                for b in payload:
                    calc_crc ^= b

                if calc_crc == expected_crc:
                    parsed = {
                        "version": 1,
                        "cmd": cmd,
                        "is_error": is_error,
                        "payload": payload,
                        "size": size
                    }
                    return parsed, packet_len
                else:
                    # Checksum mismatch, advance 1 byte
                    buffer.pop(0)
                    continue

            # Check for MSP v2 response: '$X>' or error '$X!'
            elif buffer[0:2] == b'$X' and buffer[2] in (ord('>'), ord('!')):
                if len(buffer) < 9:
                    return None, 0
                
                is_error = buffer[2] == ord('!')
                flag = buffer[3]
                function, size = struct.unpack('<HH', buffer[4:8])
                packet_len = 9 + size
                if len(buffer) < packet_len:
                    return None, 0
                
                payload = bytes(buffer[8:8+size])
                expected_crc = buffer[8+size]

                # Verify CRC8
                crc = 0
                for b in buffer[3:8]:
                    crc = cls.crc8_dvb_s2(crc, b)
                for b in payload:
                    crc = cls.crc8_dvb_s2(crc, b)

                if crc == expected_crc:
                    parsed = {
                        "version": 2,
                        "flag": flag,
                        "cmd": function,
                        "is_error": is_error,
                        "payload": payload,
                        "size": size
                    }
                    return parsed, packet_len
                else:
                    buffer.pop(0)
                    continue
            else:
                # Advance until header match
                buffer.pop(0)

        return None, 0


class MSPParser:
    """Decodes raw payloads for Betaflight MSP telemetry commands."""

    @staticmethod
    def parse_api_version(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 3:
            return {}
        msp_version, api_major, api_minor = struct.unpack('<BBB', payload[:3])
        return {
            "msp_protocol_version": msp_version,
            "api_version": f"{api_major}.{api_minor}"
        }

    @staticmethod
    def parse_fc_variant(payload: bytes) -> Dict[str, Any]:
        variant = payload[:4].decode('ascii', errors='ignore')
        return {"fc_variant": variant}

    @staticmethod
    def parse_fc_version(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 3:
            return {}
        major, minor, patch = struct.unpack('<BBB', payload[:3])
        return {"fc_version": f"{major}.{minor}.{patch}"}

    @staticmethod
    def parse_board_info(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 4:
            return {}
        board_id = payload[:4].decode('ascii', errors='ignore').strip()
        hw_rev = struct.unpack('<H', payload[4:6])[0] if len(payload) >= 6 else 0
        return {
            "board_identifier": board_id,
            "hardware_revision": hw_rev
        }

    @staticmethod
    def parse_status(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 11:
            return {}
        cycle_time, i2c_errors, sensor_flags, flight_mode_flags, profile = struct.unpack('<HHHI B', payload[:11])
        sensors = {
            "acc": bool(sensor_flags & (1 << 0)),
            "baro": bool(sensor_flags & (1 << 1)),
            "mag": bool(sensor_flags & (1 << 2)),
            "gps": bool(sensor_flags & (1 << 3)),
            "sonar": bool(sensor_flags & (1 << 4)),
        }
        is_armed = bool(flight_mode_flags & (1 << 0))
        return {
            "cycle_time_us": cycle_time,
            "cpu_load_percent": round(cycle_time / 1000.0, 1),
            "i2c_errors": i2c_errors,
            "sensors": sensors,
            "is_armed": is_armed,
            "flight_mode_flags": flight_mode_flags,
            "active_profile": profile
        }

    @staticmethod
    def parse_raw_imu(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 18:
            return {}
        # 9 signed 16-bit values: accX, accY, accZ, gyrX, gyrY, gyrZ, magX, magY, magZ
        data = struct.unpack('<9h', payload[:18])
        # Accelerometer typical scale 512 LSB/g for Betaflight (or 2048 depending on sensor)
        acc_scale = 512.0
        # Gyroscope typical scale 16.4 LSB/(deg/s)
        gyr_scale = 16.4
        return {
            "acc_x": round(data[0] / acc_scale, 3),
            "acc_y": round(data[1] / acc_scale, 3),
            "acc_z": round(data[2] / acc_scale, 3),
            "gyro_roll": round(data[3] / gyr_scale, 2),
            "gyro_pitch": round(data[4] / gyr_scale, 2),
            "gyro_yaw": round(data[5] / gyr_scale, 2),
            "mag_x": data[6],
            "mag_y": data[7],
            "mag_z": data[8]
        }

    @staticmethod
    def parse_attitude(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 6:
            return {}
        # roll, pitch: in tenths of degree (-1800 to 1800)
        # yaw: in degrees (0 to 360)
        roll, pitch, yaw = struct.unpack('<3h', payload[:6])
        return {
            "roll": round(roll / 10.0, 1),
            "pitch": round(pitch / 10.0, 1),
            "yaw": round(yaw, 1)
        }

    @staticmethod
    def parse_altitude(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 6:
            return {}
        # estimated altitude in cm (signed 32-bit), vario in cm/s (signed 16-bit)
        alt_cm, vario_cms = struct.unpack('<ih', payload[:6])
        return {
            "altitude_m": round(alt_cm / 100.0, 2),
            "vario_ms": round(vario_cms / 100.0, 2)
        }

    @staticmethod
    def parse_analog(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 7:
            return {}
        vbat, power_meter_sum, rssi, amperage = struct.unpack('<BH H h', payload[:7])
        return {
            "voltage_v": round(vbat / 10.0, 2),
            "mah_drawn": power_meter_sum,
            "rssi_percent": min(100, int((rssi / 1023.0) * 100)) if rssi > 0 else 0,
            "amperage_a": round(amperage / 100.0, 2)
        }

    @staticmethod
    def parse_battery_state(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 9:
            return {}
        if len(payload) == 9:
            cell_count, capacity, voltage, drawn, amperage = struct.unpack('<BHHHh', payload[:9])
            return {
                "cell_count": cell_count,
                "capacity_mah": capacity,
                "voltage_v": round(voltage / 100.0, 2),
                "mah_drawn": drawn,
                "amperage_a": round(amperage / 100.0, 2),
                "battery_state": "OK"
            }
        cell_count, capacity, voltage, drawn, amperage, state = struct.unpack('<BHHHhB', payload[:10])
        states = {0: "OK", 1: "WARNING", 2: "CRITICAL", 3: "NOT_PRESENT"}
        return {
            "cell_count": cell_count,
            "capacity_mah": capacity,
            "voltage_v": round(voltage / 100.0, 2),
            "mah_drawn": drawn,
            "amperage_a": round(amperage / 100.0, 2),
            "battery_state": states.get(state, "UNKNOWN")
        }

    @staticmethod
    def parse_motor(payload: bytes) -> Dict[str, Any]:
        # Array of 16-bit values for motor PWM / DShot throttle (typically 1000..2000)
        num_motors = min(8, len(payload) // 2)
        if num_motors == 0:
            return {"motors": []}
        motors = list(struct.unpack(f'<{num_motors}H', payload[:num_motors*2]))
        return {
            "m1": motors[0] if len(motors) > 0 else 1000,
            "m2": motors[1] if len(motors) > 1 else 1000,
            "m3": motors[2] if len(motors) > 2 else 1000,
            "m4": motors[3] if len(motors) > 3 else 1000,
            "all_motors": motors,
            # Hardware limitation: AIO board has no ESC telemetry circuitry
            "esc_telemetry": "NOT AVAILABLE"
        }

    @staticmethod
    def parse_motor_config(payload: bytes) -> Dict[str, Any]:
        if len(payload) < 6:
            return {}
        min_throttle, max_throttle, min_command = struct.unpack('<HHH', payload[:6])
        return {
            "min_throttle": min_throttle,
            "max_throttle": max_throttle,
            "min_command": min_command
        }

    @staticmethod
    def parse_rc(payload: bytes) -> Dict[str, Any]:
        num_channels = min(16, len(payload) // 2)
        channels = list(struct.unpack(f'<{num_channels}H', payload[:num_channels*2]))
        return {
            "roll": channels[0] if len(channels) > 0 else 1500,
            "pitch": channels[1] if len(channels) > 1 else 1500,
            "yaw": channels[2] if len(channels) > 2 else 1500,
            "throttle": channels[3] if len(channels) > 3 else 1000,
            "aux1": channels[4] if len(channels) > 4 else 1000,
            "aux2": channels[5] if len(channels) > 5 else 1000,
            "aux3": channels[6] if len(channels) > 6 else 1000,
            "aux4": channels[7] if len(channels) > 7 else 1000,
            "raw_channels": channels
        }

    @staticmethod
    def parse_boxnames(payload: bytes) -> List[str]:
        # Semicolon delimited string of mode names
        text = payload.decode('ascii', errors='ignore')
        return [b.strip() for b in text.split(';') if b.strip()]

    @staticmethod
    def parse_boxids(payload: bytes) -> List[int]:
        return list(payload)

"""
FIREYE V2 — USB Serial Inspector & Port Discovery Utility
Hardware Target: SpeedyBee F405 AIO (STM32F405 USB VCP)

Lists all COM ports, detects STM32 Betaflight devices, and tests MSP communication.
"""

import sys
import time
import serial
import serial.tools.list_ports

MSP_API_VERSION_REQ = bytes([0x24, 0x4D, 0x3C, 0x00, 0x01, 0x01])

def scan_serial_ports():
    ports = serial.tools.list_ports.comports()
    print(f"Discovered {len(ports)} serial port(s):")
    candidates = []

    for p in ports:
        is_stm32 = (p.vid == 0x0483 and p.pid == 0x5740) or "STM" in (p.description or "") or "Betaflight" in (p.description or "")
        tag = "[SPEEDYBEE / STM32 CANDIDATE]" if is_stm32 else ""
        print(f" - {p.device}: {p.description} (VID={p.vid:04X} PID={p.pid:04X if p.pid else 0}) {tag}")
        candidates.append({
            "port": p.device,
            "description": p.description,
            "vid": f"{p.vid:04X}" if p.vid else None,
            "pid": f"{p.pid:04X}" if p.pid else None,
            "is_stm32": is_stm32
        })

    return candidates

def test_msp_on_port(port: str, baudrate: int = 115200, timeout: float = 2.0):
    print(f"\nTesting MSP communication on {port} @ {baudrate} baud...")
    try:
        ser = serial.Serial(port, baudrate=baudrate, timeout=timeout)
        time.sleep(0.5)
        # Flush buffers
        ser.reset_input_buffer()
        ser.reset_output_buffer()

        ser.write(MSP_API_VERSION_REQ)
        response = ser.read(32)
        ser.close()

        if response and response.startswith(b'$M>'):
            print(f"[SUCCESS] Received MSPv1 response: {response.hex()}")
            return True, response.hex()
        else:
            print(f"[TIMEOUT/NO_MSP] Response: {response.hex() if response else 'None'}")
            return False, response.hex() if response else None
    except Exception as e:
        print(f"[ERROR] Could not open port {port}: {e}")
        return False, str(e)

if __name__ == "__main__":
    candidates = scan_serial_ports()
    if len(sys.argv) > 1:
        test_msp_on_port(sys.argv[1])
    elif candidates:
        stm = [c for c in candidates if c["is_stm32"]]
        if stm:
            test_msp_on_port(stm[0]["port"])
        else:
            print("\nNo obvious STM32 flight controller detected. Connect FC via USB-C to test.")
    else:
        print("\nNo COM ports detected. Connect SpeedyBee F405 AIO via USB-C cable.")

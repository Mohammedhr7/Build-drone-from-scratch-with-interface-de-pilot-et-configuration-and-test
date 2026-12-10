"""
FIREYE V2 — BLE GATT Discovery & Inspection Utility
Hardware Target: SpeedyBee F405 AIO

This utility performs:
1. Active BLE scanning for nearby Bluetooth Low Energy devices.
2. Identification of SpeedyBee Flight Controllers.
3. Connection & GATT Service/Characteristic enumeration.
4. Property inspection (read, write, write_without_response, notify, indicate).
5. Identification of candidate MSP UART bridge characteristics.
6. Non-intrusive MSP handshake test (MSP_API_VERSION / MSP_FC_VARIANT).
7. Automatic generation of hardware_profile.json.
"""

import sys
import asyncio
import json
import logging
from pathlib import Path
from typing import Dict, List, Optional, Any

from bleak import BleakScanner, BleakClient
from bleak.backends.device import BLEDevice
from bleak.backends.scanner import AdvertisementData

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)]
)
logger = logging.getLogger("BLE_INSPECTOR")

# Standard SpeedyBee & Telink BLE UART Service / Characteristics candidates
KNOWN_CANDIDATE_SERVICES = {
    "0000ffe0-0000-1000-8000-00805f9b34fb": "Telink / HM-10 / SpeedyBee Classic SPP UART Service",
    "00000001-0000-1000-8000-00805f9b34fb": "SpeedyBee Proprietary BLE UART Service",
    "6e400001-b5a3-f393-e0a9-e50e24dcca9e": "Nordic UART Service (NUS)",
    "00001000-0000-1000-8000-00805f9b34fb": "Custom Wireless MSP Bridge Service",
}

KNOWN_CANDIDATE_CHARS = {
    "0000ffe1-0000-1000-8000-00805f9b34fb": "Classic SPP TX/RX Characteristic (Notify + Write)",
    "00000002-0000-1000-8000-00805f9b34fb": "SpeedyBee RX Characteristic (Write)",
    "00000003-0000-1000-8000-00805f9b34fb": "SpeedyBee TX Characteristic (Notify)",
    "6e400002-b5a3-f393-e0a9-e50e24dcca9e": "Nordic UART RX (Write)",
    "6e400003-b5a3-f393-e0a9-e50e24dcca9e": "Nordic UART TX (Notify)",
}

# MSP v1 API Version request: $M< (3 bytes) + size=0 + code=1 (MSP_API_VERSION) + crc=1 (0^1)
MSP_API_VERSION_REQ = bytes([0x24, 0x4D, 0x3C, 0x00, 0x01, 0x01])
# MSP v1 FC Variant request: $M< + size=0 + code=2 (MSP_FC_VARIANT) + crc=2
MSP_FC_VARIANT_REQ = bytes([0x24, 0x4D, 0x3C, 0x00, 0x02, 0x02])


async def scan_for_devices(timeout: float = 6.0) -> List[Dict[str, Any]]:
    """Scan for all available BLE devices and report metadata."""
    logger.info(f"Initiating BLE active scan ({timeout}s)...")
    devices_info = []

    devices_dict: Dict[str, tuple[BLEDevice, AdvertisementData]] = await BleakScanner.discover(
        timeout=timeout,
        return_adv=True
    )

    for address, (device, adv) in devices_dict.items():
        name = device.name or adv.local_name or "Unknown"
        is_speedybee = any(keyword in name.lower() for keyword in ["speedy", "bee", "f405", "betaflight"])

        info = {
            "address": address,
            "name": name,
            "rssi": adv.rssi,
            "service_uuids": list(adv.service_uuids or []),
            "tx_power": adv.tx_power,
            "is_speedybee_candidate": is_speedybee,
            "manufacturer_data": {str(k): v.hex() for k, v in adv.manufacturer_data.items()} if adv.manufacturer_data else {}
        }
        devices_info.append(info)
        mark = ">>> [SPEEDYBEE CANDIDATE]" if is_speedybee else "   "
        logger.info(f"{mark} Found: {name} [{address}] RSSI: {adv.rssi} dBm | Services: {len(adv.service_uuids or [])}")

    return devices_info


async def inspect_device(target_address: str, output_path: Optional[Path] = None) -> Dict[str, Any]:
    """Connect to the target BLE device, enumerate GATT services & test MSP."""
    logger.info(f"Connecting to BLE device: {target_address}...")
    profile: Dict[str, Any] = {
        "target_address": target_address,
        "device_name": None,
        "connected": False,
        "services": [],
        "candidate_rx_char": None,
        "candidate_tx_char": None,
        "msp_test_result": {
            "tested": False,
            "success": False,
            "response_hex": None,
            "details": None
        }
    }

    try:
        logger.info(f"Resolving device handle for {target_address}...")
        device = await BleakScanner.find_device_by_address(target_address, timeout=8.0)
        client_target = device if device else target_address

        async with BleakClient(client_target, timeout=15.0) as client:
            profile["connected"] = client.is_connected
            logger.info(f"Connected successfully: {client.is_connected}")

            # Enumerate services
            services = client.services
            logger.info("Enumerating GATT Services & Characteristics:")

            candidate_rx = None # For writing MSP commands
            candidate_tx = None # For receiving MSP responses (Notify)

            for service in services:
                known_svc_desc = KNOWN_CANDIDATE_SERVICES.get(service.uuid.lower(), "")
                svc_info = {
                    "uuid": service.uuid,
                    "description": service.description or known_svc_desc,
                    "characteristics": []
                }
                logger.info(f"  Service: {service.uuid} ({service.description}) {known_svc_desc}")

                for char in service.characteristics:
                    props = char.properties
                    known_char_desc = KNOWN_CANDIDATE_CHARS.get(char.uuid.lower(), "")
                    char_info = {
                        "uuid": char.uuid,
                        "description": char.description or known_char_desc,
                        "properties": props,
                        "descriptors": [d.uuid for d in char.descriptors]
                    }
                    logger.info(f"    Characteristic: {char.uuid} | Props: {','.join(props)} {known_char_desc}")

                    # Check for candidate RX (Write / Write without response)
                    if ("write" in props or "write-without-response" in props) and not candidate_rx:
                        candidate_rx = char.uuid
                    
                    # Check for candidate TX (Notify / Indicate)
                    if ("notify" in props or "indicate" in props) and not candidate_tx:
                        candidate_tx = char.uuid

                    # Classic HM-10 / Telink characteristic often does both notify and write
                    if ("notify" in props or "indicate" in props) and ("write" in props or "write-without-response" in props):
                        candidate_rx = char.uuid
                        candidate_tx = char.uuid

                    svc_info["characteristics"].append(char_info)

                profile["services"].append(svc_info)

            profile["candidate_rx_char"] = candidate_rx
            profile["candidate_tx_char"] = candidate_tx
            logger.info(f"Identified candidate RX: {candidate_rx}, TX: {candidate_tx}")

            # Non-intrusive MSP test if we found candidate characteristics
            if candidate_rx and candidate_tx:
                logger.info("Testing MSP Handshake over BLE...")
                profile["msp_test_result"]["tested"] = True
                received_data = bytearray()
                response_event = asyncio.Event()

                def notification_handler(sender, data: bytearray):
                    logger.info(f"BLE Notification received from {sender}: {data.hex()}")
                    received_data.extend(data)
                    if len(received_data) >= 6:
                        response_event.set()

                try:
                    await client.start_notify(candidate_tx, notification_handler)
                    await asyncio.sleep(0.2)

                    # Send MSP_API_VERSION request
                    logger.info(f"Sending MSP_API_VERSION request: {MSP_API_VERSION_REQ.hex()}")
                    await client.write_gatt_char(candidate_rx, MSP_API_VERSION_REQ, response=False)

                    try:
                        await asyncio.wait_for(response_event.wait(), timeout=3.0)
                        logger.info(f"Received MSP Response: {received_data.hex()}")
                        profile["msp_test_result"]["success"] = True
                        profile["msp_test_result"]["response_hex"] = received_data.hex()
                        
                        # Parse MSP response header: $M>
                        if received_data.startswith(b'$M>'):
                            size = received_data[3]
                            cmd = received_data[4]
                            payload = received_data[5:5+size]
                            profile["msp_test_result"]["details"] = {
                                "protocol": "MSPv1",
                                "command": cmd,
                                "payload_hex": payload.hex()
                            }
                            logger.info(f"Verified MSPv1 response: cmd={cmd}, payload={payload.hex()}")
                    except asyncio.TimeoutError:
                        logger.warning("MSP Handshake timed out - device did not respond to MSP_API_VERSION.")
                        profile["msp_test_result"]["details"] = "Timeout waiting for MSP response"
                    finally:
                        await client.stop_notify(candidate_tx)
                except Exception as e:
                    logger.error(f"Error during MSP handshake test: {e}")
                    profile["msp_test_result"]["details"] = str(e)
            else:
                logger.warning("No candidate RX/TX characteristics found for MSP test.")

    except Exception as ex:
        logger.error(f"Failed to connect or inspect {target_address}: {ex}")
        profile["error"] = str(ex)

    if output_path:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(profile, f, indent=2)
        logger.info(f"Hardware profile saved to {output_path}")

    return profile


async def main():
    logger.info("=== FIREYE V2: BLE GATT INSPECTION & DISCOVERY ===")
    devices = await scan_for_devices(timeout=5.0)

    speedy_devices = [d for d in devices if d["is_speedybee_candidate"]]
    output_file = Path(__file__).resolve().parent / "hardware_profile.json"

    if speedy_devices:
        target = speedy_devices[0]["address"]
        logger.info(f"Found SpeedyBee device: {speedy_devices[0]['name']} ({target}). Inspecting...")
        await inspect_device(target, output_file)
    elif devices:
        logger.info(f"Scanned {len(devices)} BLE devices. No obvious 'SpeedyBee' name detected.")
        logger.info("To inspect a specific device, run: python tools/ble_inspector.py <ADDRESS>")
        if len(sys.argv) > 1:
            target = sys.argv[1]
            await inspect_device(target, output_file)
    else:
        logger.warning("No BLE devices discovered in range. Ensure drone battery is plugged in.")
        # Create baseline template profile
        baseline = {
            "target_address": "DISCOVERY_PENDING",
            "device_name": "SpeedyBee F405 AIO (Expected)",
            "mcu": "STM32F405",
            "sensors": {"imu": "ICM-42688P", "baro": "SPA06-003"},
            "known_candidate_services": KNOWN_CANDIDATE_SERVICES,
            "known_candidate_chars": KNOWN_CANDIDATE_CHARS,
            "esc_telemetry_supported": False,
            "note": "ESC telemetry hardware line is omitted on this AIO version."
        }
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump(baseline, f, indent=2)
        logger.info(f"Wrote baseline hardware profile template to {output_file}")


if __name__ == "__main__":
    asyncio.run(main())

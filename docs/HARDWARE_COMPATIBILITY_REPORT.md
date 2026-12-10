# FIREYE V2 — Hardware Compatibility & Profile Report

## Target Device
**Flight Controller**: SpeedyBee F405 AIO 40A Bluejay (25.5×25.5mm 3-6S)  
**Manufacturer Reference**: [SpeedyBee F405 AIO Official Page](https://www.speedybee.com/speedybee-f405-aio-40a-bluejay-25-5x25-5-3-6s-flight-controller/)  
**Crucial Distinction**: Do not confuse with *SpeedyBee F405 V4* (stack form factor) or *F405 AIO V2*.

---

## 1. Physical Specifications & Sensor Topology

| Component | Hardware Specification | Bus / Mapping | Support Status |
| :--- | :--- | :--- | :--- |
| **MCU** | STM32F405RG (168MHz ARM Cortex-M4) | Internal Bus | **REAL** |
| **Firmware Target** | Betaflight (`SPEEDYBEEF405AIO`) | Flash ROM | **REAL** |
| **IMU** | ICM-42688P (6-axis Gyroscope + Accelerometer) | SPI1 | **REAL** (Supported via MSP_RAW_IMU) |
| **Barometer** | SPA06-003 | I2C | **REAL** (Supported via MSP_ALTITUDE) |
| **Integrated BLE** | Built-in BLE (Telink UART Bridge) | Hardwired to UART | **REAL** (BLE GATT Scan & Connect) |
| **USB Interface** | USB Type-C (STM32 USB Virtual COM Port) | USB CDC | **REAL** (Auto-detected VID 0483, PID 5740) |
| **Motor Outputs** | M1, M2, M3, M4 (4-in-1 integrated ESC) | Timers PB0, PB1, PA3, PA2 | **REAL** (DShot300 via Bluejay) |
| **Blackbox** | 16 MB SPI Dataflash | SPI | **REAL** (Betaflight Blackbox engine) |
| **OSD Chip** | AT7456E (Monochrome analog character overlay) | SPI | **REAL** (Analog NTSC/PAL overlay) |

---

## 2. Crucial Hardware Limitation: ESC Telemetry

> [!WARNING]
> **ESC TELEMETRY IS NOT AVAILABLE ON THIS AIO BOARD REVISION.**
>
> The official SpeedyBee F405 AIO documentation confirms that the physical ESC telemetry circuit / pad is omitted on this version. Therefore, serial ESC telemetry frames (per-motor real-time RPM, ESC temperature, and ESC current) cannot be transmitted by the ESC hardware.
>
> **Engineering Rule**: FIREYE GCS permanently reports per-motor ESC telemetry and temperatures as **`NOT AVAILABLE`**, never inventing fake 0 values. (RPM filtering can alternatively be acquired via Bidirectional DShot signal line if configured).

---

## 3. Video Pipeline & Camera Ingestion Reality

> [!IMPORTANT]
> **CAMERA VIDEO NEVER PASSES THROUGH THE FLIGHT CONTROLLER OR BLE.**
>
> The drone's physical camera connects to the FC's `CAM` pad. The onboard AT7456E chip overlays monochrome OSD telemetry onto the analog signal and routes it directly to the `VTX` pad for radio transmission at 5.8 GHz.
>
> **Neither the STM32F405 MCU nor Betaflight firmware contains a video encoder, frame grabber, or digital video interface.**
>
> For FIREYE GCS (Pipeline 2) to ingest video for YOLO AI processing:
> 1. **Analog Video Capture**: Connect an analog 5.8GHz USB FPV receiver (such as Skydroid ROTG01/ROTG02 or an HDMI ground receiver + USB capture card) to the computer. It appears as a UVC camera device (`UvcCaptureAdapter`).
> 2. **Companion Computer Stream**: A Raspberry Pi / Jetson with camera streaming RTSP over Wi-Fi/4G (`RtspStreamAdapter`).
> 3. **Bench USB Camera**: A standard USB webcam mounted for laboratory bench testing.
> 4. **Flight Replay Mode**: FIREYE V2 provides a built-in `TestVideoAdapter` looping recorded flight footage (`fireeye_video_test.mp4`) for full real-time YOLO verification.

---

## 4. Bluetooth LE (BLE) GATT Architecture

SpeedyBee onboard BLE bridges raw serial bytes to the STM32F405 UART.
- **Service UUIDs**: Typically classic Telink/SPP UUID `0000ffe0-0000-1000-8000-00805f9b34fb` or proprietary SpeedyBee UUID `00000001-...`.
- **Characteristic UUIDs**: Write characteristic (RX) and Notify characteristic (TX) forwarding MSP frames at 115200 baud.
- **Discovery Tool**: Run `tools/ble_inspector.py` to actively scan and interrogate nearby BLE peripherals.

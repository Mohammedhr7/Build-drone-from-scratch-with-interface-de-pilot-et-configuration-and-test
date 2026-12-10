import React from 'react';
import { 
  Cpu, 
  ExternalLink, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  Layers, 
  Wifi, 
  Usb, 
  Fan, 
  Camera,
  Info
} from 'lucide-react';

export const HardwareInfo: React.FC = () => {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">HARDWARE INFORMATION & PROFILE</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-sky-500/20 text-sky-400 border border-sky-500/40">
              TARGET: SPEEDYBEEF405AIO
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Confirmed physical specifications, pinouts, and hardware boundaries for SpeedyBee F405 AIO.
          </p>
        </div>

        <a
          href="https://www.speedybee.com/speedybee-f405-aio-40a-bluejay-25-5x25-5-3-6s-flight-controller/"
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 bg-[#172235] hover:bg-[#202f48] border border-[#2b3c5c] text-white font-bold text-xs rounded flex items-center space-x-2 transition-all shadow-md"
        >
          <span>OFFICIAL HARDWARE REFERENCE</span>
          <ExternalLink className="w-4 h-4 text-sky-400" />
        </a>
      </div>

      {/* Distinction Warning Box */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 text-xs text-amber-300 space-y-1">
        <div className="flex items-center space-x-2 font-bold text-amber-400">
          <AlertTriangle className="w-4 h-4" />
          <span>BOARD IDENTIFICATION BOUNDARY</span>
        </div>
        <p className="leading-relaxed text-gray-300">
          This project targets the <strong>SpeedyBee F405 AIO 40A Bluejay (25.5×25.5mm 3-6S)</strong>.
          Do NOT confuse this board with the <em>SpeedyBee F405 V4</em> (stack form factor) or the <em>F405 AIO V2</em>.
        </p>
      </div>

      {/* Specifications Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Core Processing */}
        <div className="gcs-panel p-5 rounded-lg space-y-3">
          <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
            <Cpu className="w-4 h-4 text-purple-400" />
            <span className="text-xs font-bold tracking-wider text-gray-200">CORE PROCESSING UNIT</span>
          </div>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Manufacturer</span>
              <span className="text-white font-bold">SpeedyBee</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Microcontroller</span>
              <span className="text-white font-bold">STM32F405RG</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Clock Speed</span>
              <span className="text-white font-bold">168 MHz Cortex-M4</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Flash Memory</span>
              <span className="text-white font-bold">1 MB Flash / 192 KB SRAM</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-gray-400">Firmware Target</span>
              <span className="text-orange-400 font-bold">SPEEDYBEEF405AIO</span>
            </div>
          </div>
        </div>

        {/* Inertial & Baro Sensors */}
        <div className="gcs-panel p-5 rounded-lg space-y-3">
          <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
            <Layers className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-bold tracking-wider text-gray-200">INTEGRATED SENSORS</span>
          </div>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">IMU Chip</span>
              <span className="text-white font-bold">ICM-42688P</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">IMU Bus</span>
              <span className="text-white font-bold">SPI1</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Barometer</span>
              <span className="text-white font-bold">SPA06-003</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Barometer Bus</span>
              <span className="text-white font-bold">I2C</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-gray-400">Blackbox Flash</span>
              <span className="text-white font-bold">16 MB SPI Dataflash</span>
            </div>
          </div>
        </div>

        {/* ESC & Motor Outputs */}
        <div className="gcs-panel p-5 rounded-lg space-y-3">
          <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
            <Fan className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold tracking-wider text-gray-200">ESC & MOTORS</span>
          </div>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Integrated ESC</span>
              <span className="text-white font-bold">4-in-1 40A Continuous</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">ESC Firmware</span>
              <span className="text-white font-bold">Bluejay (DShot300)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Motor Outputs</span>
              <span className="text-white font-bold">M1, M2, M3, M4</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#172235]">
              <span className="text-gray-400">Input Voltage</span>
              <span className="text-white font-bold">3S - 6S LiPo</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-rose-400 font-bold">ESC Telemetry</span>
              <span className="text-rose-400 font-bold">NOT AVAILABLE</span>
            </div>
          </div>
        </div>
      </div>

      {/* Critical ESC Hardware Telemetry Box */}
      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-5 space-y-2 text-xs">
        <div className="flex items-center space-x-2 font-bold text-rose-400 text-sm">
          <ShieldAlert className="w-5 h-5" />
          <span>CONFIRMED HARDWARE LIMITATION: ESC TELEMETRY</span>
        </div>
        <p className="text-gray-300 leading-relaxed">
          The official SpeedyBee F405 AIO documentation confirms that the <strong>ESC telemetry line/pad is physically omitted on this AIO board version</strong>. As a result, hardware serial ESC telemetry (per-motor RPM, ESC temperature, ESC current) cannot be transmitted by the ESC.
        </p>
        <p className="text-gray-300 leading-relaxed font-semibold">
          FIREYE GCS strictly reports these values as <span className="text-white font-mono bg-red-900/50 px-1.5 py-0.5 rounded">NOT AVAILABLE</span>, never inventing fake 0 values.
        </p>
      </div>

      {/* Camera & Video Architecture Box */}
      <div className="gcs-panel p-5 rounded-lg space-y-3">
        <div className="flex items-center space-x-2 pb-2 border-b border-[#1f293d]">
          <Camera className="w-4 h-4 text-orange-400" />
          <span className="text-xs font-bold tracking-wider text-gray-200">CAMERA & OSD ROUTING ARCHITECTURE</span>
        </div>
        <div className="text-xs text-gray-300 space-y-2 leading-relaxed">
          <p>
            The physical camera connected to the drone is routed through the FC's onboard <strong>AT7456E OSD chip</strong> (CAM pad → AT7456E → VTX pad) to superimpose flight metrics onto the analog NTSC/PAL video signal transmitted by the 5.8 GHz VTX.
          </p>
          <div className="p-3 bg-[#0c1322] rounded border border-[#1d2b42] font-mono text-[11px] text-sky-300">
            [Camera Analog Video] ──▶ CAM Pad ──▶ [AT7456E OSD] ──▶ VTX Pad ──▶ [5.8GHz VTX Radio]
          </div>
          <p className="text-gray-400 text-[11px]">
            *Video NEVER passes through Betaflight MSP or Bluetooth BLE. Computer AI processing consumes video via an independent 5.8GHz USB capture receiver (UVC) or Companion Computer.
          </p>
        </div>
      </div>
    </div>
  );
};

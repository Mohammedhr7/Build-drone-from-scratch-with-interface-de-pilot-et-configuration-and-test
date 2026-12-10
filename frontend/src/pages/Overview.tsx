import React from 'react';
import { useGCS } from '../context/GCSContext';
import { getUsableBattery } from '../utils/battery';
import { 
  Flame, 
  Activity, 
  Radio, 
  Battery, 
  Compass, 
  Eye, 
  Cpu, 
  Wifi, 
  ShieldCheck, 
  OctagonAlert,
  ArrowUpRight
} from 'lucide-react';

export const Overview: React.FC = () => {
  const { telemetry, latestAIEvent, aiEvents, setActivePage } = useGCS();

  const roll = telemetry?.attitude?.roll ?? 0.0;
  const pitch = telemetry?.attitude?.pitch ?? 0.0;
  const yaw = telemetry?.attitude?.yaw ?? 0.0;
  const alt = telemetry?.altitude?.altitude_m ?? 0.0;
  const battery = getUsableBattery(telemetry);
  const vbat = battery?.voltage_v;
  const amps = battery?.amperage_a;
  const mah = battery?.mah_drawn;
  const cpu = telemetry?.status?.cpu_load_percent ?? 18.5;
  const transport = telemetry?.transport ?? 'sim';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">MISSION CONTROL OVERVIEW</h1>
            <span className="px-2 py-0.5 text-xs font-mono rounded bg-orange-500/20 text-orange-400 border border-orange-500/40">
              PIPELINE 1 & 2 ACTIVE
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Real-time flight telemetry, Betaflight status, and autonomous YOLO fire monitoring.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => setActivePage('pilot')}
            className="px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs rounded shadow-lg shadow-orange-600/20 flex items-center space-x-1.5 transition-all"
          >
            <span>OPEN PILOT STATION</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setActivePage('ai_detection')}
            className="px-4 py-2 bg-[#172235] hover:bg-[#202f48] border border-[#2b3c5c] text-gray-200 font-bold text-xs rounded flex items-center space-x-1.5 transition-all"
          >
            <Flame className="w-4 h-4 text-orange-400" />
            <span>AI FIRE DETECTOR</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Altitude */}
        <div className="gcs-panel p-4 rounded-lg">
          <div className="flex items-center justify-between text-gray-400 text-xs font-medium">
            <span>BARO ALTITUDE</span>
            <Activity className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-white">{alt.toFixed(1)}</span>
            <span className="text-xs text-gray-400">METERS</span>
          </div>
          <div className="text-[10px] text-gray-400 mt-1">
            Vario: {telemetry?.altitude?.vario_ms?.toFixed(2) ?? '0.00'} m/s (SPA06-003)
          </div>
        </div>

        {/* Battery */}
        <div className="gcs-panel p-4 rounded-lg">
          <div className="flex items-center justify-between text-gray-400 text-xs font-medium">
            <span>{battery ? `${battery.cell_count}S BATTERY` : 'BATTERY'}</span>
            <Battery className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-white">{vbat == null ? 'N/A' : vbat.toFixed(1)}</span>
            <span className="text-xs text-gray-400">VOLTS</span>
          </div>
          <div className="text-[10px] text-gray-400 mt-1">
            Current: {amps == null ? 'N/A' : `${amps.toFixed(1)}A`} • {mah == null ? 'N/A' : mah} mAh Drawn
          </div>
        </div>

        {/* AI Fire Alerts */}
        <div className="gcs-panel p-4 rounded-lg">
          <div className="flex items-center justify-between text-gray-400 text-xs font-medium">
            <span>YOLO FIREYE ALERTS</span>
            <Flame className="w-4 h-4 text-orange-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-white">{aiEvents.length}</span>
            <span className="text-xs text-gray-400">DETECTIONS</span>
          </div>
          <div className="text-[10px] text-gray-400 mt-1">
            Model: best.pt (smoke=0, fire=1)
          </div>
        </div>

        {/* STM32 CPU */}
        <div className="gcs-panel p-4 rounded-lg">
          <div className="flex items-center justify-between text-gray-400 text-xs font-medium">
            <span>FC CYCLE TIME</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-white">250</span>
            <span className="text-xs text-gray-400">µs (4.0 kHz)</span>
          </div>
          <div className="text-[10px] text-gray-400 mt-1">
            CPU Load: {cpu.toFixed(1)}% • STM32F405
          </div>
        </div>
      </div>

      {/* Main Grid: Video Stream Preview & Attitude Gauges */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Video & AI Live Preview */}
        <div className="lg:col-span-2 gcs-panel p-4 rounded-lg space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Eye className="w-4 h-4 text-orange-400" />
              <span className="text-xs font-bold tracking-wider text-gray-200">LIVE CAMERA & YOLO FIREYE FEED</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
              PIPELINE 2 • INDEPENDENT UVC/TEST STREAM
            </span>
          </div>

          <div className="relative rounded overflow-hidden bg-black aspect-video flex items-center justify-center border border-[#1f293d]">
            <img
              src="/api/video/feed"
              alt="Live Video Feed"
              className="w-full h-full object-contain"
              onError={(e) => {
                // If feed not ready, show placeholder
                (e.target as HTMLElement).style.display = 'none';
              }}
            />

            {/* In-video Aerospace HUD Overlay */}
            <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded text-[10px] font-mono text-gray-300 space-y-0.5 border border-white/10 pointer-events-none">
              <div>ALT: {alt.toFixed(1)}m • SPEED: 12.4 km/h</div>
              <div>ATT: R:{roll.toFixed(1)}° P:{pitch.toFixed(1)}° Y:{yaw.toFixed(0)}°</div>
            </div>

            {latestAIEvent?.has_fire && (
              <div className="absolute top-3 right-3 bg-red-600/90 text-white font-bold text-xs px-3 py-1 rounded animate-pulse shadow-lg shadow-red-600/40 border border-white/20">
                FIRE DETECTED ({Math.round(latestAIEvent.max_confidence * 100)}%)
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1">
            <span>Video Ingestion Adapter: <strong className="text-white">Looping Test Video (fireeye_video_test.mp4)</strong></span>
            <button
              onClick={() => setActivePage('camera')}
              className="text-orange-400 hover:text-orange-300 font-semibold"
            >
              Switch Input / Settings →
            </button>
          </div>
        </div>

        {/* Attitude Snapshot & Hardware Vitals */}
        <div className="gcs-panel p-4 rounded-lg space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-[#1f293d]">
              <span className="text-xs font-bold tracking-wider text-gray-200">FLIGHT CONTROLLER VITALS</span>
              <span className="text-[10px] font-mono text-gray-400">{transport.toUpperCase()}</span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-gray-300 mb-1">
                  <span>Roll Angle</span>
                  <span className="font-mono">{roll.toFixed(1)}°</span>
                </div>
                <div className="w-full bg-[#182338] h-2 rounded overflow-hidden">
                  <div
                    className="bg-sky-400 h-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, 50 + roll * 2))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-gray-300 mb-1">
                  <span>Pitch Angle</span>
                  <span className="font-mono">{pitch.toFixed(1)}°</span>
                </div>
                <div className="w-full bg-[#182338] h-2 rounded overflow-hidden">
                  <div
                    className="bg-indigo-400 h-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, 50 + pitch * 2))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-gray-300 mb-1">
                  <span>Compass Heading (Yaw)</span>
                  <span className="font-mono">{yaw.toFixed(0)}°</span>
                </div>
                <div className="w-full bg-[#182338] h-2 rounded overflow-hidden">
                  <div
                    className="bg-amber-400 h-full transition-all"
                    style={{ width: `${(yaw / 360) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Motor preview snapshot */}
          <div className="pt-3 border-t border-[#1f293d]">
            <div className="flex justify-between items-center mb-2">
              <span className="text-[11px] font-bold text-gray-300 uppercase">Motor Outputs (PWM)</span>
              <span className="text-[9px] text-gray-400">ESC TELEMETRY: N/A</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center font-mono text-[11px]">
              <div className="bg-[#111927] p-1.5 rounded border border-[#1f293d]">
                <div className="text-gray-400 text-[9px]">M1</div>
                <div className="text-white font-bold">{telemetry?.motors?.m1 ?? 1000}</div>
              </div>
              <div className="bg-[#111927] p-1.5 rounded border border-[#1f293d]">
                <div className="text-gray-400 text-[9px]">M2</div>
                <div className="text-white font-bold">{telemetry?.motors?.m2 ?? 1000}</div>
              </div>
              <div className="bg-[#111927] p-1.5 rounded border border-[#1f293d]">
                <div className="text-gray-400 text-[9px]">M3</div>
                <div className="text-white font-bold">{telemetry?.motors?.m3 ?? 1000}</div>
              </div>
              <div className="bg-[#111927] p-1.5 rounded border border-[#1f293d]">
                <div className="text-gray-400 text-[9px]">M4</div>
                <div className="text-white font-bold">{telemetry?.motors?.m4 ?? 1000}</div>
              </div>
            </div>
          </div>

          <div className="text-[10px] text-gray-400 p-2 bg-[#0c1322] rounded border border-[#1b253b]">
            <strong className="text-amber-400">Hardware Rule:</strong> ESC telemetry is omitted on this SpeedyBee F405 AIO version. Individual motor RPM readings are safely marked NOT AVAILABLE.
          </div>
        </div>
      </div>
    </div>
  );
};

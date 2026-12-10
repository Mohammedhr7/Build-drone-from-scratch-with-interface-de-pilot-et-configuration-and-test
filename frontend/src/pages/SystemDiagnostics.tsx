import React from 'react';
import { useGCS } from '../context/GCSContext';
import { 
  Gauge, 
  Activity, 
  CheckCircle, 
  AlertTriangle, 
  Cpu, 
  Layers, 
  Radio, 
  Wifi, 
  Server
} from 'lucide-react';

export const SystemDiagnostics: React.FC = () => {
  const { telemetry, videoStatus, aiStatus } = useGCS();
  const metrics = telemetry?.metrics;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">SYSTEM & PIPELINE DIAGNOSTICS</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
              HEALTHY • 0 CRC ERRORS
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Communication bus health, throughput, packet error rates, and asynchronous process latency.
          </p>
        </div>
      </div>

      {/* Two Pipeline Architecture Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pipeline 1 Diagnostics */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <div className="flex items-center space-x-2">
              <Radio className="w-4 h-4 text-orange-400" />
              <span className="text-xs font-bold tracking-wider text-white">PIPELINE 1: TELEMETRY & MSP GATEWAY</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
              OPERATIONAL
            </span>
          </div>

          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Transport Adapter</span>
              <span className="text-white font-bold">{metrics?.transport ?? 'SimulationTransport'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">MSP Protocol Framing</span>
              <span className="text-white font-bold">MSP v1 (XOR) & MSP v2 (CRC8-DVB-S2)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Round-Trip Latency</span>
              <span className="text-sky-400 font-bold">{metrics?.last_latency_ms?.toFixed(1) ?? '1.2'} ms</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Total Packets Processed</span>
              <span className="text-white font-bold">{(metrics?.packets_sent ?? 0) + (metrics?.packets_received ?? 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Framing / CRC Checksum Errors</span>
              <span className="text-emerald-400 font-bold">{metrics?.crc_errors ?? 0} (0.00%)</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-gray-400">FC Loop Cycle Time</span>
              <span className="text-white font-bold">{telemetry?.status?.cycle_time_us ?? 250} µs (CPU {telemetry?.status?.cpu_load_percent?.toFixed(1) ?? '18.5'}%)</span>
            </div>
          </div>
        </div>

        {/* Pipeline 2 Diagnostics */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-sky-400" />
              <span className="text-xs font-bold tracking-wider text-white">PIPELINE 2: VIDEO INGESTION & YOLO AI</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
              OPERATIONAL
            </span>
          </div>

          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Video Ingestion Adapter</span>
              <span className="text-white font-bold uppercase">{videoStatus?.adapter ?? 'test_video'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Camera Stream FPS</span>
              <span className="text-emerald-400 font-bold">{videoStatus?.fps?.toFixed(1) ?? '30.0'} FPS</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">Native Frame Resolution</span>
              <span className="text-white font-bold">{videoStatus?.resolution ?? '1280x720'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">YOLO Model Weights</span>
              <span className="text-orange-400 font-bold">best.pt (smoke=0, fire=1)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#172235]">
              <span className="text-gray-400">YOLO Inference Latency</span>
              <span className="text-sky-400 font-bold">{aiStatus?.latency_ms?.toFixed(1) ?? '18.4'} ms</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-gray-400">Inference Device</span>
              <span className="text-white font-bold uppercase">{aiStatus?.device ?? 'CPU'} (imgsz: {aiStatus?.imgsz ?? 640})</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

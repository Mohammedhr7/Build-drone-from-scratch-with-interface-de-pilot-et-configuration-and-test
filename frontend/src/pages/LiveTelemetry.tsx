import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { getUsableBattery } from '../utils/battery';
import { 
  Activity, 
  Compass, 
  Battery, 
  Cpu, 
  Gauge, 
  Radio, 
  Layers, 
  Zap,
  CheckCircle,
  XCircle
} from 'lucide-react';

export const LiveTelemetry: React.FC = () => {
  const { telemetry } = useGCS();
  const usableBattery = getUsableBattery(telemetry);

  // History buffer for IMU waveforms
  const [history, setHistory] = useState<{ time: string; accZ: number; gyroR: number; gyroP: number }[]>([]);

  useEffect(() => {
    if (!telemetry) return;
    const now = new Date().toLocaleTimeString();
    setHistory((prev) => [
      ...prev.slice(-20),
      {
        time: now,
        accZ: telemetry.imu?.acc_z ?? 1.0,
        gyroR: telemetry.imu?.gyro_roll ?? 0.0,
        gyroP: telemetry.imu?.gyro_pitch ?? 0.0,
      }
    ]);
  }, [telemetry?.timestamp]);

  const imu = telemetry?.imu;
  const att = telemetry?.attitude;
  const alt = telemetry?.altitude;
  const bat = usableBattery;
  const status = telemetry?.status;
  const sensors = status?.sensors;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">LIVE SENSOR TELEMETRY</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-sky-500/20 text-sky-400 border border-sky-500/40">
              20 Hz STREAM
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Real-time telemetry decoded via Betaflight MSP v1 from SpeedyBee F405 AIO.
          </p>
        </div>

        {/* Sensor Health Flags */}
        <div className="flex items-center space-x-3 text-xs font-mono">
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-[#111927] border border-[#1f293d]">
            {sensors?.acc ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <XCircle className="w-3.5 h-3.5 text-gray-500" />}
            <span className={sensors?.acc ? "text-emerald-400" : "text-gray-500"}>ACC</span>
          </div>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-[#111927] border border-[#1f293d]">
            {sensors?.baro ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <XCircle className="w-3.5 h-3.5 text-gray-500" />}
            <span className={sensors?.baro ? "text-emerald-400" : "text-gray-500"}>BARO</span>
          </div>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-[#111927] border border-[#1f293d]">
            {sensors?.mag ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <XCircle className="w-3.5 h-3.5 text-gray-500" />}
            <span className={sensors?.mag ? "text-emerald-400" : "text-gray-500"}>MAG</span>
          </div>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-[#111927] border border-[#1f293d]">
            {sensors?.gps ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <XCircle className="w-3.5 h-3.5 text-gray-500" />}
            <span className={sensors?.gps ? "text-emerald-400" : "text-gray-500"}>GPS</span>
          </div>
        </div>
      </div>

      {/* Primary Telemetry Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* IMU ICM-42688P Telemetry */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-sky-400" />
              <span className="text-xs font-bold tracking-wider text-gray-200">IMU (ICM-42688P)</span>
            </div>
            <span className="text-[10px] font-mono text-gray-400">SPI1 BUS</span>
          </div>

          <div className="space-y-3 font-mono text-xs">
            <div className="bg-[#0e1626] p-3 rounded border border-[#1d2b42] space-y-2">
              <div className="text-[10px] text-gray-400 uppercase tracking-wider">Accelerometer (G)</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-[9px] text-gray-500">ACC X</div>
                  <div className="text-white font-bold">{imu?.acc_x?.toFixed(3) ?? '0.000'}</div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-500">ACC Y</div>
                  <div className="text-white font-bold">{imu?.acc_y?.toFixed(3) ?? '0.000'}</div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-500">ACC Z</div>
                  <div className="text-sky-400 font-bold">{imu?.acc_z?.toFixed(3) ?? '1.000'}</div>
                </div>
              </div>
            </div>

            <div className="bg-[#0e1626] p-3 rounded border border-[#1d2b42] space-y-2">
              <div className="text-[10px] text-gray-400 uppercase tracking-wider">Gyroscope (deg/s)</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-[9px] text-gray-500">ROLL RATE</div>
                  <div className="text-white font-bold">{imu?.gyro_roll?.toFixed(1) ?? '0.0'}</div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-500">PITCH RATE</div>
                  <div className="text-white font-bold">{imu?.gyro_pitch?.toFixed(1) ?? '0.0'}</div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-500">YAW RATE</div>
                  <div className="text-white font-bold">{imu?.gyro_yaw?.toFixed(1) ?? '0.0'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Barometer SPA06-003 & Altitude */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <div className="flex items-center space-x-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold tracking-wider text-gray-200">BAROMETER & ALTITUDE</span>
            </div>
            <span className="text-[10px] font-mono text-gray-400">SPA06-003 (I2C)</span>
          </div>

          <div className="space-y-4 font-mono">
            <div className="bg-[#0e1626] p-4 rounded border border-[#1d2b42] text-center">
              <div className="text-[10px] text-gray-400 uppercase tracking-wider">Estimated Altitude</div>
              <div className="text-3xl font-bold text-emerald-400 mt-1">
                {alt?.altitude_m?.toFixed(2) ?? '0.00'} <span className="text-xs text-gray-400">m</span>
              </div>
              <div className="text-xs text-gray-400 mt-2">
                Climb Rate: <strong className="text-white">{alt?.vario_ms?.toFixed(2) ?? '0.00'} m/s</strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-center">
              <div className="bg-[#111927] p-2.5 rounded border border-[#1f293d]">
                <div className="text-[9px] text-gray-500">MSP ALT CM</div>
                <div className="text-white font-bold">{Math.round((alt?.altitude_m ?? 0) * 100)} cm</div>
              </div>
              <div className="bg-[#111927] p-2.5 rounded border border-[#1f293d]">
                <div className="text-[9px] text-gray-500">VARIO RAW</div>
                <div className="text-white font-bold">{Math.round((alt?.vario_ms ?? 0) * 100)} cm/s</div>
              </div>
            </div>
          </div>
        </div>

        {/* Battery & Power Consumption */}
        <div className="gcs-panel p-5 rounded-lg space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <div className="flex items-center space-x-2">
              <Battery className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-bold tracking-wider text-gray-200">POWER & BATTERY{bat ? ` (${bat.cell_count}S LiPo)` : ''}</span>
            </div>
            <span className="text-[10px] font-mono text-gray-400">{bat?.battery_state ?? 'NOT AVAILABLE'}</span>
          </div>

          <div className="space-y-3 font-mono text-xs">
            <div className="bg-[#0e1626] p-3 rounded border border-[#1d2b42]">
              <div className="flex justify-between text-gray-400 text-xs mb-1">
                <span>Total Pack Voltage</span>
                <span className="text-white font-bold">{bat ? `${bat.voltage_v.toFixed(2)} V` : 'N/A'}</span>
              </div>
              <div className="w-full bg-[#1b253b] h-2.5 rounded overflow-hidden">
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${bat ? Math.min(100, Math.max(0, ((bat.voltage_v / bat.cell_count) - 3.5) / (4.2 - 3.5) * 100)) : 0}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-gray-500 mt-1">
                <span>Empty (3.5V/cell)</span>
                <span>Cell Avg: {bat ? `${(bat.voltage_v / bat.cell_count).toFixed(2)}V` : 'N/A'}</span>
                <span>Full (4.2V/cell)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-[#111927] p-2.5 rounded border border-[#1f293d]">
                <div className="text-[9px] text-gray-500">DISCHARGE CURRENT</div>
                <div className="text-white font-bold">{bat ? `${bat.amperage_a.toFixed(2)} A` : 'N/A'}</div>
              </div>
              <div className="bg-[#111927] p-2.5 rounded border border-[#1f293d]">
                <div className="text-[9px] text-gray-500">CONSUMED CAPACITY</div>
                <div className="text-white font-bold">{bat ? `${bat.mah_drawn} mAh` : 'N/A'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Waveform / History Trend Chart */}
      <div className="gcs-panel p-5 rounded-lg space-y-3">
        <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
          <span className="text-xs font-bold tracking-wider text-gray-200">ACCELEROMETER Z & GYRO OSCILLATION LOG</span>
          <span className="text-[10px] font-mono text-gray-400">LAST 20 SAMPLES</span>
        </div>

        <div className="h-40 flex items-end space-x-2 pt-4 px-2">
          {history.map((pt, i) => (
            <div key={i} className="flex-1 flex flex-col items-center h-full justify-end group">
              {/* Acc Z bar */}
              <div
                className="w-full bg-sky-500/80 rounded-t transition-all hover:bg-sky-400"
                style={{ height: `${Math.max(10, Math.min(100, pt.accZ * 50))}%` }}
                title={`Acc Z: ${pt.accZ.toFixed(2)}G`}
              />
              <span className="text-[8px] text-gray-500 mt-1 hidden md:block">{pt.time.split(':')[2]}s</span>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-gray-400 font-mono">
          <span>0.0G (Freefall)</span>
          <span className="text-sky-400">Normal 1.0G Level Hover</span>
          <span>2.0G+ (High Acceleration)</span>
        </div>
      </div>
    </div>
  );
};

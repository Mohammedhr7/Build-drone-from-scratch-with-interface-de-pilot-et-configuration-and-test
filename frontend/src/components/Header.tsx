import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { getUsableBattery } from '../utils/battery';
import { 
  Wifi, 
  WifiOff, 
  Battery, 
  ShieldAlert, 
  ShieldCheck, 
  Flame, 
  Radio, 
  OctagonAlert
} from 'lucide-react';

export const Header: React.FC = () => {
  const { telemetry, latestAIEvent, emergencyStopMotors } = useGCS();
  const [timeStr, setTimeStr] = useState<string>('');

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setTimeStr(now.toTimeString().split(' ')[0] + ' UTC');
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const isConnected = telemetry?.connected ?? false;
  const isArmed = telemetry?.status?.is_armed ?? false;
  const battery = getUsableBattery(telemetry);
  const vbat = battery?.voltage_v;
  const amps = battery?.amperage_a;
  const transport = telemetry?.transport?.toUpperCase() ?? 'SIM';
  const flightMode = telemetry?.status?.flight_mode ?? 'ANGLE';

  const hasFireAlert = latestAIEvent && latestAIEvent.has_fire;
  const hasSmokeAlert = latestAIEvent && latestAIEvent.has_smoke;

  return (
    <header className="h-16 bg-[#0b0e11] border-b border-[#2b3139] px-4 flex items-center justify-between select-none z-50">
      {/* Brand & Target info */}
      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-3">
          {/* Binance Yellow Brand Icon */}
          <div className="w-8 h-8 rounded bg-[#fcd535] flex items-center justify-center shadow-md shadow-[#fcd535]/15">
            <Flame className="w-5 h-5 text-[#181a20]" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold tracking-tight text-lg text-white">FIREYE</span>
              <span className="text-xs px-2 py-0.5 rounded bg-[#fcd535] text-[#181a20] font-bold">
                GCS V2
              </span>
            </div>
            <div className="text-[11px] text-[#929aa5] tracking-wide font-medium">
              SPEEDYBEE F405 AIO • STM32F405
            </div>
          </div>
        </div>

        {/* FC Link Status */}
        <div className="hidden md:flex items-center space-x-2 pl-4 border-l border-[#2b3139]">
          {isConnected ? (
            <span className="flex items-center space-x-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-[#0ecb81]/15 text-[#0ecb81] border border-[#0ecb81]/30">
              <Wifi className="w-3.5 h-3.5" /> <span>FC ONLINE</span>
            </span>
          ) : (
            <span className="flex items-center space-x-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-[#f6465d]/15 text-[#f6465d] border border-[#f6465d]/30">
              <WifiOff className="w-3.5 h-3.5" /> <span>FC OFFLINE</span>
            </span>
          )}

          <span className="px-2 py-1 rounded text-[11px] font-mono font-medium bg-[#1e2329] text-[#eaecef] border border-[#2b3139]">
            {transport}
          </span>

          <span className="px-2 py-1 rounded text-[11px] font-mono font-medium bg-[#1e2329] text-[#fcd535] border border-[#2b3139]">
            {flightMode}
          </span>
        </div>
      </div>

      {/* Center AI Fire Alert Banner */}
      <div className="flex items-center">
        {hasFireAlert ? (
          <div className="flex items-center space-x-2 px-3.5 py-1 rounded bg-[#f6465d]/20 border border-[#f6465d] text-[#f6465d] animate-pulse">
            <Flame className="w-4 h-4 text-[#f6465d]" />
            <span className="text-xs font-bold tracking-wide uppercase">
              ALERT: FIRE DETECTED ({Math.round(latestAIEvent.max_confidence * 100)}%)
            </span>
          </div>
        ) : hasSmokeAlert ? (
          <div className="flex items-center space-x-2 px-3.5 py-1 rounded bg-[#fcd535]/20 border border-[#fcd535] text-[#fcd535]">
            <Radio className="w-4 h-4 text-[#fcd535]" />
            <span className="text-xs font-bold tracking-wide uppercase">
              SMOKE DETECTED ({Math.round(latestAIEvent.max_confidence * 100)}%)
            </span>
          </div>
        ) : (
          <div className="hidden lg:flex items-center space-x-2 text-xs text-[#0ecb81] bg-[#0ecb81]/10 px-3 py-1 rounded border border-[#0ecb81]/20">
            <ShieldCheck className="w-4 h-4" />
            <span className="font-medium">AI SURVEILLANCE ACTIVE — SECTOR CLEAR</span>
          </div>
        )}
      </div>

      {/* Right side vitals & Emergency All-Stop */}
      <div className="flex items-center space-x-3">
        {/* Arming state pill */}
        <div>
          {isArmed ? (
            <span className="flex items-center space-x-1.5 px-3 py-1 rounded text-xs font-bold bg-[#0ecb81] text-[#181a20] shadow-sm animate-pulse">
              <ShieldAlert className="w-3.5 h-3.5" /> <span>ARMED</span>
            </span>
          ) : (
            <span className="flex items-center space-x-1.5 px-3 py-1 rounded text-xs font-medium bg-[#1e2329] text-[#929aa5] border border-[#2b3139]">
              <ShieldCheck className="w-3.5 h-3.5" /> <span>DISARMED</span>
            </span>
          )}
        </div>

        {/* Battery Telemetry */}
        <div className="hidden sm:flex items-center space-x-2 text-xs font-plex bg-[#1e2329] px-3 py-1.5 rounded border border-[#2b3139]">
          <Battery className={`w-4 h-4 ${vbat == null ? 'text-[#707a8a]' : vbat < (battery?.cell_count ?? 4) * 3.6 ? 'text-[#f6465d]' : 'text-[#0ecb81]'}`} />
          <span className="font-bold text-white">{vbat == null ? 'N/A' : `${vbat.toFixed(1)}V`}</span>
          <span className="text-[#929aa5] text-[10px]">({amps == null ? 'N/A' : `${amps.toFixed(1)}A`})</span>
        </div>

        {/* Emergency Stop Button - Binance Trading Down Red */}
        <button
          onClick={emergencyStopMotors}
          className="btn-trading-down flex items-center space-x-1 px-3 py-1.5 shadow-md active:scale-95"
          title="Emergency All-Stop: Zero all motor outputs immediately"
        >
          <OctagonAlert className="w-4 h-4 mr-1" />
          <span>ALL-STOP</span>
        </button>

        {/* UTC Clock */}
        <div className="hidden xl:block text-xs font-mono text-[#929aa5] border-l border-[#2b3139] pl-3">
          {timeStr}
        </div>
      </div>
    </header>
  );
};

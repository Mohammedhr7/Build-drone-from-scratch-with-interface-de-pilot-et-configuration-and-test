import React, { useState, useEffect } from 'react';
import { useGCS } from '../context/GCSContext';
import { 
  Fan, 
  ShieldAlert, 
  ShieldCheck, 
  OctagonAlert, 
  Play,
  RotateCw, 
  RotateCcw, 
  Info
} from 'lucide-react';

export const MotorDiagnostics: React.FC = () => {
  const { telemetry } = useGCS();
  const [motorStatus, setMotorStatus] = useState<any>(null);
  const [propsRemoved, setPropsRemoved] = useState<boolean>(false);
  const [benchSecured, setBenchSecured] = useState<boolean>(false);
  const [selectedMotor, setSelectedMotor] = useState<string>('m1');
  const [throttlePct, setThrottlePct] = useState<number>(5);
  const [durationSec, setDurationSec] = useState<number>(1.5);
  const [testResult, setTestResult] = useState<any>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [stopMessage, setStopMessage] = useState('');
        
  const fetchMotorStatus = async () => {
    try {
      const res = await fetch('/api/motors/status');
      if (res.ok) {
        setMotorStatus(await res.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchMotorStatus();
    const interval = setInterval(fetchMotorStatus, 1500);
    return () => clearInterval(interval);
  }, []);

  const handleSafetyConfirm = async () => {
    try {
      const res = await fetch('/api/motors/safety', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          props_removed: propsRemoved,
          bench_secured: benchSecured
        })
      });
      const data = await res.json();
      fetchMotorStatus();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRunMotor = async () => {
    if (!canTest || telemetry?.status?.is_armed || isTesting) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/motors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          motor: selectedMotor,
          throttle_percent: throttlePct,
          duration_seconds: durationSec,
          props_removed: propsRemoved,
          bench_secured: benchSecured
        })
      });
      const data = await res.json();
      setTestResult(data);
      if (data.success) window.setTimeout(() => setIsTesting(false), durationSec * 1000 + 300);
      else setIsTesting(false);
    } catch (error) {
      setTestResult({ success: false, error: 'Dashboard could not reach the motor test service.' });
      setIsTesting(false);
    }
  };

  const handleEmergencyStop = async () => {
    try {
      const response = await fetch('/api/motors/emergency_stop', { method: 'POST' });
      const data = await response.json();
      setStopMessage(data.message || data.status);
      setIsTesting(false);
    } catch {
      setStopMessage('Dashboard link failed. If the motor is still running, disconnect the battery.');
    }
  };

  const hardwareConnected = Boolean(telemetry?.connected && ['ble', 'serial'].includes(telemetry.transport.toLowerCase()));
  const isUnlocked = Boolean(motorStatus?.safety_unlocked && propsRemoved && benchSecured);
  const isArmed = Boolean(telemetry?.status?.is_armed);
  const canTest = isUnlocked && hardwareConnected && !isArmed;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#1f293d] gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">MOTOR MAINTENANCE & DIAGNOSTICS</h1>
            <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-orange-500/20 text-orange-400 border border-orange-500/40">
              QUADCOPTER X (M1-M4)
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Select M1-M4 to send a short, acknowledged Betaflight bench-test command over BLE or USB.
          </p>
        </div>

        <button
          onClick={handleEmergencyStop}
          className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded shadow-lg shadow-rose-600/30 flex items-center space-x-2 transition-all active:scale-95"
        >
          <OctagonAlert className="w-4 h-4" />
          <span>STOP BENCH TEST</span>
        </button>
      </div>
      {stopMessage && <p className="text-xs text-amber-200">{stopMessage}</p>}

      {/* Safety Interlock Checkbox Panel */}
      <div className={`p-4 rounded-lg border transition-all ${
        isUnlocked 
          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
          : 'bg-red-500/10 border-red-500/40 text-rose-300'
      }`}>
        <div className="flex items-center space-x-2 font-bold text-sm mb-2">
          {isUnlocked ? <ShieldCheck className="w-5 h-5 text-emerald-400" /> : <ShieldAlert className="w-5 h-5 text-rose-400" />}
          <span>MAINTENANCE SAFETY INTERLOCK: {isUnlocked ? 'UNLOCKED' : 'LOCKED (MOTOR TESTING DISABLED)'}</span>
        </div>
        <p className="text-xs text-gray-300 mb-4">
          Disconnect the LiPo before removing propellers. Remove all four propellers, secure the frame, then reconnect the battery for a brief bench test. Never use this tool to take off.
        </p>

        <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-6 text-xs">
          <label className="flex items-center space-x-2 cursor-pointer text-gray-200">
            <input
              type="checkbox"
              checked={propsRemoved}
              onChange={(e) => setPropsRemoved(e.target.checked)}
              className="w-4 h-4 rounded bg-[#101827] border-[#2b3c5c] text-orange-500 focus:ring-0"
            />
            <span className="font-semibold">1. All propellers are physically removed</span>
          </label>

          <label className="flex items-center space-x-2 cursor-pointer text-gray-200">
            <input
              type="checkbox"
              checked={benchSecured}
              onChange={(e) => setBenchSecured(e.target.checked)}
              className="w-4 h-4 rounded bg-[#101827] border-[#2b3c5c] text-orange-500 focus:ring-0"
            />
            <span className="font-semibold">2. Drone is securely placed on workbench</span>
          </label>

          <button
            onClick={handleSafetyConfirm}
            className="px-3 py-1.5 bg-[#172235] hover:bg-[#202f48] text-white rounded font-mono text-xs border border-[#2b3c5c]"
          >
            Update Interlock
          </button>
        </div>
      </div>

      {/* Main Grid: Quadcopter Top-Down Visualization & Single Motor Test Bench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Quadcopter Top-Down Diagram */}
        <div className="lg:col-span-6 gcs-panel p-6 rounded-lg flex flex-col items-center justify-between">
          <div className="w-full flex justify-between items-center pb-2 border-b border-[#1f293d]">
            <span className="text-xs font-bold tracking-wider text-gray-200">QUAD-X MOTOR MAPPING & DIRECTION</span>
            <span className="text-[10px] font-mono text-orange-400">BETALIGHT DEFAULT</span>
          </div>

          {/* Top Down Frame Diagram */}
          <div className="relative w-72 h-72 my-4 flex items-center justify-center">
            {/* Nose Indicator */}
            <div className="absolute top-0 text-[10px] font-mono font-bold text-sky-400 bg-[#111927] px-2 py-0.5 rounded border border-sky-500/30">
              ▲ DRONE NOSE (FORWARD)
            </div>

            {/* Drone Carbon Arms (X) */}
            <div className="absolute w-60 h-2 bg-[#1b253b] transform rotate-45 rounded shadow-lg" />
            <div className="absolute w-60 h-2 bg-[#1b253b] transform -rotate-45 rounded shadow-lg" />

            {/* Center FC Hub */}
            <div className="absolute w-20 h-20 bg-[#0d1424] rounded-lg border-2 border-orange-500/60 flex flex-col items-center justify-center p-1 text-center shadow-xl">
              <span className="text-[9px] font-mono text-gray-400">SPEEDYBEE</span>
              <span className="text-[10px] font-bold text-orange-400">F405 AIO</span>
              <span className="text-[8px] text-gray-500">40A ESC</span>
            </div>

            {/* M4 (Front Left - CW) */}
            <div 
              onClick={() => setSelectedMotor('m4')}
              className={`absolute top-4 left-4 w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
                selectedMotor === 'm4' 
                  ? 'border-orange-500 bg-orange-500/20 shadow-lg shadow-orange-500/40 scale-105' 
                  : 'border-purple-500/50 bg-[#121a2c]'
              }`}
            >
              <div className="flex items-center space-x-1">
                <span className="text-xs font-bold text-white">M4</span>
                <RotateCw className="w-3 h-3 text-purple-400" />
              </div>
              <span className="text-[8px] font-mono text-purple-300">CW • PA2</span>
              <span className="text-[9px] font-mono font-bold text-white">{motorStatus?.motor_values?.m4 ?? 1000}</span>
            </div>

            {/* M2 (Front Right - CCW) */}
            <div 
              onClick={() => setSelectedMotor('m2')}
              className={`absolute top-4 right-4 w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
                selectedMotor === 'm2' 
                  ? 'border-orange-500 bg-orange-500/20 shadow-lg shadow-orange-500/40 scale-105' 
                  : 'border-sky-500/50 bg-[#121a2c]'
              }`}
            >
              <div className="flex items-center space-x-1">
                <span className="text-xs font-bold text-white">M2</span>
                <RotateCcw className="w-3 h-3 text-sky-400" />
              </div>
              <span className="text-[8px] font-mono text-sky-300">CCW • PB1</span>
              <span className="text-[9px] font-mono font-bold text-white">{motorStatus?.motor_values?.m2 ?? 1000}</span>
            </div>

            {/* M3 (Rear Left - CCW) */}
            <div 
              onClick={() => setSelectedMotor('m3')}
              className={`absolute bottom-4 left-4 w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
                selectedMotor === 'm3' 
                  ? 'border-orange-500 bg-orange-500/20 shadow-lg shadow-orange-500/40 scale-105' 
                  : 'border-emerald-500/50 bg-[#121a2c]'
              }`}
            >
              <div className="flex items-center space-x-1">
                <span className="text-xs font-bold text-white">M3</span>
                <RotateCcw className="w-3 h-3 text-emerald-400" />
              </div>
              <span className="text-[8px] font-mono text-emerald-300">CCW • PA3</span>
              <span className="text-[9px] font-mono font-bold text-white">{motorStatus?.motor_values?.m3 ?? 1000}</span>
            </div>

            {/* M1 (Rear Right - CW) */}
            <div 
              onClick={() => setSelectedMotor('m1')}
              className={`absolute bottom-4 right-4 w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
                selectedMotor === 'm1' 
                  ? 'border-orange-500 bg-orange-500/20 shadow-lg shadow-orange-500/40 scale-105' 
                  : 'border-orange-500/50 bg-[#121a2c]'
              }`}
            >
              <div className="flex items-center space-x-1">
                <span className="text-xs font-bold text-white">M1</span>
                <RotateCw className="w-3 h-3 text-orange-400" />
              </div>
              <span className="text-[8px] font-mono text-orange-300">CW • PB0</span>
              <span className="text-[9px] font-mono font-bold text-white">{motorStatus?.motor_values?.m1 ?? 1000}</span>
            </div>
          </div>

          <div className="text-[10px] text-gray-400 text-center">
            Click on any motor (M1, M2, M3, M4) to select it for single-motor diagnostic testing.
          </div>
        </div>

        {/* Single Motor Test Bench */}
        <div className="lg:col-span-6 gcs-panel p-6 rounded-lg flex flex-col justify-between space-y-4">
          <div>
            <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
              <span className="text-xs font-bold tracking-wider text-gray-200">
                DIAGNOSTIC TEST BENCH: <strong className="text-orange-400 uppercase">{selectedMotor}</strong>
              </span>
              <span className="text-[10px] font-mono text-amber-300">HARDWARE TEST: CONFIGURATOR</span>
            </div>

            <div className="mt-4 space-y-4">
              {/* Motor Selector Radio */}
              <div className="grid grid-cols-4 gap-2 text-center text-xs font-mono">
                {['m1', 'm2', 'm3', 'm4'].map((m) => (
                  <button
                    key={m}
                    onClick={() => setSelectedMotor(m)}
                    className={`py-2 rounded font-bold uppercase transition-all ${
                      selectedMotor === m
                        ? 'bg-orange-600 text-white shadow-md shadow-orange-600/30'
                        : 'bg-[#121929] text-gray-400 hover:text-white border border-[#1f293d]'
                    }`}
                  >
                    {m.toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">Motor test power</span>
                  <span className="font-mono font-bold text-orange-300">{throttlePct}% (max 15%)</span>
                </div>
                <input aria-label="Motor test power" type="range" min="1" max="15" step="1" value={throttlePct} disabled={!canTest || isTesting} onChange={e => setThrottlePct(Number(e.target.value))} className="w-full accent-orange-500 disabled:opacity-40" />
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">Automatic stop timer</span>
                  <span className="font-mono text-white">{durationSec.toFixed(1)} s (max 3 s)</span>
                </div>
                <input aria-label="Motor test duration" type="range" min="0.5" max="3" step="0.5" value={durationSec} disabled={!canTest || isTesting} onChange={e => setDurationSec(Number(e.target.value))} className="w-full accent-sky-500 disabled:opacity-40" />
                <button onClick={handleRunMotor} disabled={!canTest || isTesting} className="w-full py-3 rounded bg-orange-600 hover:bg-orange-500 disabled:bg-gray-700 disabled:text-gray-400 text-white text-xs font-bold flex items-center justify-center gap-2">
                  <Play className="w-4 h-4" />
                  {isTesting ? `TESTING ${selectedMotor.toUpperCase()}…` : `TEST ${selectedMotor.toUpperCase()} FOR ${durationSec.toFixed(1)}s`}
                </button>
                {isArmed && <p className="text-xs text-rose-300">Disarm the FC before a bench test.</p>}
                {!hardwareConnected && <p className="text-xs text-amber-300">Connect the SpeedyBee by BLE or USB serial first.</p>}
                {testResult?.success && <p className="text-xs text-emerald-300">Flight controller acknowledged {selectedMotor.toUpperCase()}. Physical motor rotation still needs visual confirmation.</p>}
                {testResult?.error && <p className="text-xs text-rose-300">{testResult.error}</p>}
                <p className="text-[10px] leading-relaxed text-amber-200">Remove every propeller and secure the frame before testing. If the BLE link drops during a test, the stop command may not reach the FC; stay clear and disconnect the battery if the motor continues.</p>
              </div>
            </div>
          </div>

          {/* ESC Telemetry Hardware limitation explanation */}
          <div className="bg-[#0b101c] p-3 rounded border border-[#1f2d47] text-[11px] text-gray-300 space-y-1">
            <div className="flex items-center space-x-1.5 font-bold text-amber-400 text-xs">
              <Info className="w-4 h-4" />
              <span>SpeedyBee F405 AIO Hardware Limitation</span>
            </div>
            <p className="text-gray-400 leading-relaxed">
              Official board documentation confirms hardware ESC telemetry circuitry is omitted on this AIO version. Therefore per-motor real-time RPM, ESC temperatures, and ESC current are permanently reported as <strong>NOT AVAILABLE</strong>, not fake 0.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

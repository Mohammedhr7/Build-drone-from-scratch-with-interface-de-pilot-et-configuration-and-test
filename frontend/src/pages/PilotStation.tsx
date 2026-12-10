import React, { useRef, useEffect, useState } from 'react';
import { useGCS } from '../context/GCSContext';
import {
  ShieldAlert,
  ShieldCheck,
  OctagonAlert,
  Play,
  Square,
  CheckCircle2,
  XCircle,
  Lock,
  Unlock,
  RotateCw,
  RotateCcw,
  Fan,
  Compass,
  Info,
  Unplug,
  ArrowRight,
  PlaneTakeoff
} from 'lucide-react';

type MotorId = 'm1' | 'm2' | 'm3' | 'm4';
type MotorTestState = 'pending' | 'pass' | 'fail';
type FlightModeId = 'ANGLE' | 'HORIZON' | 'ACRO' | 'AIRMODE';

interface MissionItem {
  id: string;
  title: string;
  title_fr: string;
  description: string;
  duration_seconds: number;
  badge: string;
  color: string;
  stages: string[];
}

interface MissionStatus {
  is_running: boolean;
  active_mission_id: string | null;
  current_stage: string;
  progress_percent: number;
  elapsed_seconds: number;
  estimated_duration: number;
  catalog: MissionItem[];
}

const MOTOR_SPECS: { id: MotorId; label: string; pos: string; dir: 'CW' | 'CCW'; pin: string }[] = [
  { id: 'm1', label: 'M1', pos: 'Rear Right', dir: 'CW', pin: 'PB0' },
  { id: 'm2', label: 'M2', pos: 'Front Right', dir: 'CCW', pin: 'PB1' },
  { id: 'm3', label: 'M3', pos: 'Rear Left', dir: 'CCW', pin: 'PA3' },
  { id: 'm4', label: 'M4', pos: 'Front Left', dir: 'CW', pin: 'PA2' },
];

const FLIGHT_MODES: { id: FlightModeId; name: string; desc: string; auxHint: string }[] = [
  { id: 'ANGLE', name: 'ANGLE MODE', desc: 'Self-leveling with bank angle limit. Best for stable indoor/outdoor hover.', auxHint: 'AUX2: 1000' },
  { id: 'HORIZON', name: 'HORIZON MODE', desc: 'Self-levels near stick center, allows smooth flips at full stick deflection.', auxHint: 'AUX2: 1500' },
  { id: 'ACRO', name: 'ACRO (RATE)', desc: 'Full manual angular rate control with zero auto-leveling.', auxHint: 'AUX2: 2000' },
  { id: 'AIRMODE', name: 'AIRMODE', desc: 'Full PID authority even at zero throttle for crisp maneuvers.', auxHint: 'AUX2: 2000 • AUX3: 1800' },
];

export const PilotStation: React.FC = () => {
  const { telemetry, sendStickInputs, emergencyStopMotors, setActivePage } = useGCS();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Workflow Stage: 1 = Individual Motor Tests, 2 = All Motors & Flight Modes
  const [stage, setStage] = useState<1 | 2>(1);
  const [manualUnlockStage2, setManualUnlockStage2] = useState<boolean>(false);

  // Stage 1: Safety Interlock & Individual Motor Verification
  const [propsRemoved, setPropsRemoved] = useState<boolean>(false);
  const [benchSecured, setBenchSecured] = useState<boolean>(false);
  const [safetyUnlocked, setSafetyUnlocked] = useState<boolean>(false);

  const [motorPowerPct, setMotorPowerPct] = useState<number>(6.0);
  const [motorDurationSec, setMotorDurationSec] = useState<number>(2.0);
  const [spinningMotor, setSpinningMotor] = useState<string | null>(null);
  const [motorFeedback, setMotorFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [motorResults, setMotorResults] = useState<Record<MotorId, MotorTestState>>({
    m1: 'pending',
    m2: 'pending',
    m3: 'pending',
    m4: 'pending',
  });

  // Stage 2: All-Motors Synchronized Bench Spin
  const [allMotorsPct, setAllMotorsPct] = useState<number>(8.0);
  const [allMotorsDur, setAllMotorsDur] = useState<number>(3.0);

  // Stage 2: Virtual Pilot Cockpit & Flight Modes (MSP_SET_RAW_RC)
  const [flightMode, setFlightMode] = useState<FlightModeId>('ANGLE');
  const [throttle, setThrottle] = useState<number>(1000);
  const [yaw, setYaw] = useState<number>(1500);
  const [pitch, setPitch] = useState<number>(1500);
  const [roll, setRoll] = useState<number>(1500);
  const [isArmed, setIsArmed] = useState<boolean>(false);

  // Stage 2: Automated Maneuver Catalog
  const [missionStatus, setMissionStatus] = useState<MissionStatus | null>(null);

  const transport = telemetry?.transport ?? 'sim';
  const isHardwareConnected = (transport === 'ble' || transport === 'serial') && (telemetry?.connected ?? false);
  const rollDeg = telemetry?.attitude?.roll ?? 0;
  const pitchDeg = telemetry?.attitude?.pitch ?? 0;
  const yawDeg = telemetry?.attitude?.yaw ?? 0;
  const alt = telemetry?.altitude?.altitude_m ?? 0;
  const vario = telemetry?.altitude?.vario_ms ?? 0;
  const vbat = telemetry?.battery?.voltage_v ?? 0;

  const passedCount = Object.values(motorResults).filter((s) => s === 'pass').length;
  const allMotorsPassed = passedCount === 4;
  const stage2Unlocked = allMotorsPassed || manualUnlockStage2;

  // Sync motor safety state from backend on mount
  useEffect(() => {
    const syncStatus = async () => {
      try {
        const res = await fetch('/api/motors/status');
        if (res.ok) {
          const data = await res.json();
          setPropsRemoved(Boolean(data.props_removed_confirmed));
          setBenchSecured(Boolean(data.bench_secured_confirmed));
          setSafetyUnlocked(Boolean(data.safety_unlocked));
        }
      } catch (e) {
        console.error(e);
      }
    };
    syncStatus();
  }, []);

  // Poll mission catalog status
  const fetchMissionStatus = async () => {
    try {
      const res = await fetch('/api/missions/status');
      if (res.ok) {
        setMissionStatus(await res.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchMissionStatus();
    const timer = setInterval(fetchMissionStatus, 1000);
    return () => clearInterval(timer);
  }, []);

  // Send stick inputs on change AND keep alive at 5Hz when armed (prevents Betaflight RXLOSS failsafe)
  useEffect(() => {
    sendStickInputs(roll, pitch, yaw, throttle, isArmed, flightMode);
    if (!isArmed) return;
    const keepalive = setInterval(() => {
      sendStickInputs(roll, pitch, yaw, throttle, isArmed, flightMode);
    }, 200);
    return () => clearInterval(keepalive);
  }, [throttle, yaw, pitch, roll, isArmed, flightMode]);

  // Artificial Horizon PFD Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate((-rollDeg * Math.PI) / 180.0);

    const pitchOffset = pitchDeg * 3.5;

    ctx.fillStyle = '#0f3a63';
    ctx.fillRect(-width, -height * 2 + pitchOffset, width * 2, height * 2);

    ctx.fillStyle = '#4a2f13';
    ctx.fillRect(-width, pitchOffset, width * 2, height * 2);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-width, pitchOffset);
    ctx.lineTo(width, pitchOffset);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '10px monospace';
    ctx.lineWidth = 1.5;

    [-30, -20, -10, 10, 20, 30].forEach((deg) => {
      const y = pitchOffset - deg * 3.5;
      const markWidth = Math.abs(deg) % 20 === 0 ? 54 : 30;
      ctx.beginPath();
      ctx.moveTo(-markWidth / 2, y);
      ctx.lineTo(markWidth / 2, y);
      ctx.stroke();
      ctx.fillText(`${Math.abs(deg)}`, markWidth / 2 + 4, y + 3);
    });

    ctx.restore();

    // Fixed Aircraft Crosshair (#fcd535 Binance Yellow)
    ctx.strokeStyle = '#fcd535';
    ctx.fillStyle = '#fcd535';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(centerX - 40, centerY);
    ctx.lineTo(centerX - 14, centerY);
    ctx.lineTo(centerX - 14, centerY + 7);
    ctx.moveTo(centerX + 14, centerY + 7);
    ctx.lineTo(centerX + 14, centerY);
    ctx.lineTo(centerX + 40, centerY);
    ctx.stroke();

    // Heading Box
    ctx.fillStyle = 'rgba(11, 14, 17, 0.85)';
    ctx.fillRect(centerX - 52, 8, 104, 22);
    ctx.strokeStyle = '#fcd535';
    ctx.lineWidth = 1;
    ctx.strokeRect(centerX - 52, 8, 104, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`HDG: ${Math.round(yawDeg).toString().padStart(3, '0')}°`, centerX, 23);
  }, [rollDeg, pitchDeg, yawDeg]);

  // Handlers: Safety Interlock
  const handleUpdateSafety = async (nextProps: boolean, nextBench: boolean) => {
    setPropsRemoved(nextProps);
    setBenchSecured(nextBench);
    try {
      const res = await fetch('/api/motors/safety', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ props_removed: nextProps, bench_secured: nextBench }),
      });
      if (res.ok) {
        const data = await res.json();
        setSafetyUnlocked(Boolean(data.safety_unlocked));
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Spin single motor (Stage 1)
  const handleSpinSingleMotor = async (motorId: MotorId) => {
    if (!safetyUnlocked) {
      setMotorFeedback({ ok: false, msg: 'Check both safety boxes (Props Removed + Bench Secured) first.' });
      return;
    }
    setSpinningMotor(motorId);
    setMotorFeedback(null);
    try {
      const res = await fetch('/api/motors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          motor: motorId,
          throttle_percent: motorPowerPct,
          duration_seconds: motorDurationSec,
          props_removed: propsRemoved,
          bench_secured: benchSecured,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMotorFeedback({
          ok: true,
          msg: `${motorId.toUpperCase()} spinning at ${motorPowerPct}% (DShot ${data.target_value}) for ${motorDurationSec}s. Verify rotation direction and mark PASS or FAIL.`,
        });
        setTimeout(() => setSpinningMotor(null), motorDurationSec * 1000 + 200);
      } else {
        setSpinningMotor(null);
        setMotorFeedback({ ok: false, msg: data.error || 'Motor command failed.' });
      }
    } catch (e) {
      setSpinningMotor(null);
      setMotorFeedback({ ok: false, msg: 'Backend connection error while commanding motor.' });
    }
  };

  // Handler: Spin ALL 4 motors simultaneously (Stage 2)
  const handleSpinAllMotors = async () => {
    if (!safetyUnlocked) {
      setMotorFeedback({ ok: false, msg: 'Check both safety boxes (Props Removed + Bench Secured) first.' });
      return;
    }
    setSpinningMotor('all');
    setMotorFeedback(null);
    try {
      const res = await fetch('/api/motors/test_all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          throttle_percent: allMotorsPct,
          duration_seconds: allMotorsDur,
          props_removed: propsRemoved,
          bench_secured: benchSecured,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMotorFeedback({
          ok: true,
          msg: `ALL 4 MOTORS (M1–M4) spinning at ${allMotorsPct}% (DShot ${data.target_value}) for ${allMotorsDur}s.`,
        });
        setTimeout(() => setSpinningMotor(null), allMotorsDur * 1000 + 200);
      } else {
        setSpinningMotor(null);
        setMotorFeedback({ ok: false, msg: data.error || 'All-motors command failed.' });
      }
    } catch (e) {
      setSpinningMotor(null);
      setMotorFeedback({ ok: false, msg: 'Backend connection error while commanding all motors.' });
    }
  };

  const handleEmergencyStop = async () => {
    setSpinningMotor(null);
    setIsArmed(false);
    setThrottle(1000);
    await emergencyStopMotors();
    setMotorFeedback({ ok: false, msg: 'EMERGENCY ALL-STOP EXECUTED — All motor outputs set to minimum (1000).' });
  };

  const markMotorResult = (id: MotorId, result: MotorTestState) => {
    setMotorResults((prev) => ({ ...prev, [id]: result }));
  };

  // Handlers: Virtual Joysticks
  const handleLeftStickMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setYaw(Math.max(1000, Math.min(2000, Math.round(1000 + (x / rect.width) * 1000))));
    setThrottle(Math.max(1000, Math.min(2000, Math.round(2000 - (y / rect.height) * 1000))));
  };

  const handleRightStickMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setRoll(Math.max(1000, Math.min(2000, Math.round(1000 + (x / rect.width) * 1000))));
    setPitch(Math.max(1000, Math.min(2000, Math.round(2000 - (y / rect.height) * 1000))));
  };

  const handleStartMission = async (missionId: string) => {
    await fetch('/api/missions/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mission_id: missionId }),
    });
    fetchMissionStatus();
  };

  const handleAbortMission = async () => {
    await fetch('/api/missions/abort', { method: 'POST' });
    setIsArmed(false);
    setThrottle(1000);
    fetchMissionStatus();
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-[#2b3139] gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-wider text-white">PILOT STATION &amp; MOTOR FLIGHT WORKFLOW</h1>
            <span className={`px-2.5 py-0.5 text-xs font-mono font-bold rounded border ${
              isHardwareConnected
                ? 'bg-[#0ecb81]/15 text-[#0ecb81] border-[#0ecb81]/40'
                : 'bg-[#fcd535]/15 text-[#fcd535] border-[#fcd535]/40'
            }`}>
              {isHardwareConnected ? `HARDWARE LIVE (${transport.toUpperCase()})` : 'SIMULATION MODE'}
            </span>
          </div>
          <p className="text-xs text-[#929aa5] mt-1">
            Step 1: Verify M1–M4 spin &amp; direction individually over BLE/USB. Step 2: Unlock All-Motors control &amp; all Betaflight Flight Modes.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {!isHardwareConnected && (
            <button
              onClick={() => setActivePage('connections')}
              className="btn-binance-secondary text-xs"
            >
              <Unplug className="w-4 h-4 text-[#fcd535]" />
              <span>Connect BLE / USB</span>
            </button>
          )}
          <button
            onClick={handleEmergencyStop}
            className="btn-trading-down flex items-center space-x-2 px-4 py-2 shadow-lg"
          >
            <OctagonAlert className="w-4 h-4" />
            <span>EMERGENCY ALL-STOP</span>
          </button>
        </div>
      </div>

      {/* Stage Stepper Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={() => setStage(1)}
          className={`p-4 rounded-lg border text-left transition-all flex items-center justify-between ${
            stage === 1
              ? 'bg-[#1e2329] border-[#fcd535] shadow-md'
              : 'bg-[#1e2329]/60 border-[#2b3139] hover:border-[#474d57]'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
              allMotorsPassed ? 'bg-[#0ecb81] text-[#181a20]' : 'bg-[#fcd535] text-[#181a20]'
            }`}>
              1
            </div>
            <div>
              <div className="text-xs font-bold text-white uppercase tracking-wider">
                STAGE 1: INDIVIDUAL MOTOR TESTS (M1–M4)
              </div>
              <div className="text-[11px] text-[#929aa5]">
                Test each motor power &amp; direction one-by-one ({passedCount}/4 Verified)
              </div>
            </div>
          </div>
          <span className={`px-2 py-1 rounded text-[10px] font-bold ${
            allMotorsPassed
              ? 'bg-[#0ecb81]/20 text-[#0ecb81]'
              : 'bg-[#fcd535]/15 text-[#fcd535]'
          }`}>
            {allMotorsPassed ? '4/4 PASSED' : `${passedCount}/4 DONE`}
          </span>
        </button>

        <button
          onClick={() => stage2Unlocked && setStage(2)}
          disabled={!stage2Unlocked}
          className={`p-4 rounded-lg border text-left transition-all flex items-center justify-between ${
            stage === 2
              ? 'bg-[#1e2329] border-[#fcd535] shadow-md'
              : stage2Unlocked
              ? 'bg-[#1e2329]/60 border-[#2b3139] hover:border-[#474d57]'
              : 'bg-[#1e2329]/30 border-[#2b3139] opacity-70 cursor-not-allowed'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
              stage2Unlocked ? 'bg-[#fcd535] text-[#181a20]' : 'bg-[#2b3139] text-[#707a8a]'
            }`}>
              2
            </div>
            <div>
              <div className="text-xs font-bold text-white uppercase tracking-wider">
                STAGE 2: ALL-MOTORS &amp; ALL FLIGHT MODES
              </div>
              <div className="text-[11px] text-[#929aa5]">
                {stage2Unlocked
                  ? 'Spin all 4 motors together, switch ANGLE/HORIZON/ACRO/AIRMODE & fly'
                  : 'Complete all 4 motor tests in Stage 1 to unlock'}
              </div>
            </div>
          </div>
          {stage2Unlocked ? (
            <Unlock className="w-5 h-5 text-[#0ecb81]" />
          ) : (
            <Lock className="w-5 h-5 text-[#707a8a]" />
          )}
        </button>
      </div>

      {/* Feedback Banner */}
      {motorFeedback && (
        <div className={`px-4 py-2.5 rounded text-xs flex justify-between items-center border ${
          motorFeedback.ok
            ? 'bg-[#0ecb81]/15 border-[#0ecb81]/50 text-[#0ecb81]'
            : 'bg-[#f6465d]/15 border-[#f6465d]/50 text-[#f6465d]'
        }`}>
          <span>{motorFeedback.msg}</span>
          <button onClick={() => setMotorFeedback(null)} className="font-bold text-sm px-2">×</button>
        </div>
      )}

      {/* Safety Interlock Panel (Always needed before spinning real motors) */}
      <div className={`p-4 rounded-lg border transition-all ${
        safetyUnlocked
          ? 'bg-[#0ecb81]/10 border-[#0ecb81]/40'
          : 'bg-[#f6465d]/10 border-[#f6465d]/40'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-2">
            {safetyUnlocked ? (
              <ShieldCheck className="w-5 h-5 text-[#0ecb81]" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-[#f6465d]" />
            )}
            <span className={`text-xs font-bold uppercase ${safetyUnlocked ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
              PHYSICAL SAFETY INTERLOCK: {safetyUnlocked ? 'UNLOCKED (READY TO SPIN)' : 'LOCKED — CONFIRM PROPS REMOVED'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs">
            <label className="flex items-center space-x-2 cursor-pointer text-white">
              <input
                type="checkbox"
                checked={propsRemoved}
                onChange={(e) => handleUpdateSafety(e.target.checked, benchSecured)}
                className="w-4 h-4 accent-[#fcd535]"
              />
              <span>1. All propellers are removed</span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer text-white">
              <input
                type="checkbox"
                checked={benchSecured}
                onChange={(e) => handleUpdateSafety(propsRemoved, e.target.checked)}
                className="w-4 h-4 accent-[#fcd535]"
              />
              <span>2. Drone frame is secured on bench</span>
            </label>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* STAGE 1: ORGANIZED INDIVIDUAL MOTOR VERIFICATION (M1 -> M2 -> M3 -> M4) */}
      {/* ===================================================================== */}
      {stage === 1 && (
        <div className="space-y-6">
          {/* Power & Duration Controls */}
          <div className="binance-card p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#929aa5] font-semibold">INDIVIDUAL MOTOR POWER (THROTTLE)</span>
                <span className="font-plex font-bold text-[#fcd535]">
                  {motorPowerPct.toFixed(1)}% (DShot {Math.round(1000 + motorPowerPct * 10)})
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="15"
                step="0.5"
                value={motorPowerPct}
                onChange={(e) => setMotorPowerPct(parseFloat(e.target.value))}
                className="w-full accent-[#fcd535] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#707a8a]">
                <span>1% (Minimum Spin)</span>
                <span>15% (Max Safe Bench Test)</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#929aa5] font-semibold">SPIN TEST DURATION (AUTO-STOP)</span>
                <span className="font-plex font-bold text-white">{motorDurationSec.toFixed(1)} Seconds</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="3.0"
                step="0.5"
                value={motorDurationSec}
                onChange={(e) => setMotorDurationSec(parseFloat(e.target.value))}
                className="w-full accent-[#fcd535] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#707a8a]">
                <span>0.5s Quick Pulse</span>
                <span>3.0s Auto-Cutoff</span>
              </div>
            </div>
          </div>

          {/* 4 Motor Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {MOTOR_SPECS.map((m) => {
              const status = motorResults[m.id];
              const isSpinningThis = spinningMotor === m.id;
              return (
                <div
                  key={m.id}
                  className={`p-4 rounded-lg border transition-all space-y-4 ${
                    status === 'pass'
                      ? 'bg-[#1e2329] border-[#0ecb81]'
                      : status === 'fail'
                      ? 'bg-[#1e2329] border-[#f6465d]'
                      : isSpinningThis
                      ? 'bg-[#1e2329] border-[#fcd535]'
                      : 'binance-card'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Fan className={`w-5 h-5 ${isSpinningThis ? 'text-[#fcd535] animate-spin' : 'text-[#929aa5]'}`} />
                      <div>
                        <div className="text-sm font-bold text-white">{m.label} • {m.pos}</div>
                        <div className="text-[10px] font-mono text-[#929aa5] flex items-center space-x-1">
                          {m.dir === 'CW' ? <RotateCw className="w-3 h-3 text-[#fcd535]" /> : <RotateCcw className="w-3 h-3 text-[#3b82f6]" />}
                          <span>Direction: {m.dir} • {m.pin}</span>
                        </div>
                      </div>
                    </div>

                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      status === 'pass'
                        ? 'bg-[#0ecb81]/20 text-[#0ecb81]'
                        : status === 'fail'
                        ? 'bg-[#f6465d]/20 text-[#f6465d]'
                        : 'bg-[#2b3139] text-[#929aa5]'
                    }`}>
                      {isSpinningThis ? 'SPINNING' : status}
                    </span>
                  </div>

                  <button
                    onClick={() => handleSpinSingleMotor(m.id)}
                    disabled={!safetyUnlocked || spinningMotor !== null}
                    className="btn-binance-primary w-full py-2 text-xs font-bold"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isSpinningThis ? `SPINNING ${m.label}...` : `SPIN ${m.label} (${motorPowerPct}%)`}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#2b3139]">
                    <button
                      onClick={() => markMotorResult(m.id, 'pass')}
                      className={`py-1.5 rounded text-[11px] font-bold flex items-center justify-center space-x-1 border transition-all ${
                        status === 'pass'
                          ? 'bg-[#0ecb81] text-[#181a20] border-[#0ecb81]'
                          : 'bg-[#0b0e11] text-[#0ecb81] border-[#0ecb81]/40 hover:bg-[#0ecb81]/15'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>PASS</span>
                    </button>
                    <button
                      onClick={() => markMotorResult(m.id, 'fail')}
                      className={`py-1.5 rounded text-[11px] font-bold flex items-center justify-center space-x-1 border transition-all ${
                        status === 'fail'
                          ? 'bg-[#f6465d] text-white border-[#f6465d]'
                          : 'bg-[#0b0e11] text-[#f6465d] border-[#f6465d]/40 hover:bg-[#f6465d]/15'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>FAIL</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stage 1 Completion / Proceed to Stage 2 */}
          <div className="binance-card p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs text-[#929aa5]">
              {allMotorsPassed ? (
                <span className="text-[#0ecb81] font-bold">
                  All 4 motors verified! You can now proceed to Stage 2 (All-Motors &amp; Flight Modes).
                </span>
              ) : (
                <span>
                  Spin each motor (M1 → M2 → M3 → M4) and click <strong>PASS</strong> if it spins smoothly in the right direction.
                </span>
              )}
            </div>

            <div className="flex items-center space-x-3">
              {!allMotorsPassed && (
                <button
                  onClick={() => {
                    setManualUnlockStage2(true);
                    setStage(2);
                  }}
                  className="btn-binance-secondary text-xs"
                >
                  Skip &amp; Unlock Stage 2
                </button>
              )}
              <button
                onClick={() => setStage(2)}
                disabled={!stage2Unlocked}
                className="btn-binance-primary text-xs"
              >
                <span>Proceed to Stage 2 (All Motors &amp; Flight Modes)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STAGE 2: ALL-MOTORS SYNCHRONIZED TEST & ALL BETAFLIGHT FLIGHT MODES   */}
      {/* ===================================================================== */}
      {stage === 2 && (
        <div className="space-y-6">
          {/* Section A: All 4 Motors Synchronized Power Control (MSP_SET_MOTOR) */}
          <div className="binance-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between pb-3 border-b border-[#2b3139] gap-2">
              <div className="flex items-center space-x-2">
                <Fan className={`w-5 h-5 text-[#fcd535] ${spinningMotor === 'all' ? 'animate-spin' : ''}`} />
                <span className="text-sm font-bold text-white">ALL-MOTORS SYNCHRONIZED BENCH CONTROL (M1 + M2 + M3 + M4)</span>
              </div>
              <span className="text-[11px] font-mono text-[#0ecb81] bg-[#0ecb81]/15 px-2 py-0.5 rounded">
                WORKS DIRECTLY OVER BLE / USB (MSP_SET_MOTOR)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#929aa5]">Master Power (All 4 Motors)</span>
                  <span className="font-plex font-bold text-[#fcd535]">
                    {allMotorsPct.toFixed(1)}% (DShot {Math.round(1000 + allMotorsPct * 10)})
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="20"
                  step="0.5"
                  value={allMotorsPct}
                  onChange={(e) => setAllMotorsPct(parseFloat(e.target.value))}
                  className="w-full accent-[#fcd535] cursor-pointer"
                />
              </div>

              <div className="md:col-span-3 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#929aa5]">Duration</span>
                  <span className="font-plex font-bold text-white">{allMotorsDur.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="5.0"
                  step="0.5"
                  value={allMotorsDur}
                  onChange={(e) => setAllMotorsDur(parseFloat(e.target.value))}
                  className="w-full accent-[#fcd535] cursor-pointer"
                />
              </div>

              <div className="md:col-span-4 flex space-x-2">
                <button
                  onClick={handleSpinAllMotors}
                  disabled={!safetyUnlocked || spinningMotor !== null}
                  className="btn-binance-primary flex-1 py-2.5 text-xs font-bold"
                >
                  <Play className="w-4 h-4" />
                  <span>{spinningMotor === 'all' ? 'ALL MOTORS SPINNING...' : `SPIN ALL 4 (${allMotorsPct}%)`}</span>
                </button>
                <button
                  onClick={handleEmergencyStop}
                  className="btn-trading-down px-4 py-2.5 text-xs font-bold flex items-center space-x-1"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>STOP</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section B: All Betaflight Flight Modes Selector */}
          <div className="binance-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between pb-3 border-b border-[#2b3139] gap-2">
              <div className="flex items-center space-x-2">
                <Compass className="w-5 h-5 text-[#fcd535]" />
                <span className="text-sm font-bold text-white">FLIGHT MODES SELECTOR (ANGLE • HORIZON • ACRO • AIRMODE)</span>
              </div>
              <span className="text-xs font-mono text-[#fcd535]">
                ACTIVE MODE: <strong>{flightMode}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {FLIGHT_MODES.map((m) => {
                const active = flightMode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setFlightMode(m.id)}
                    className={`p-3.5 rounded-lg border text-left transition-all ${
                      active
                        ? 'bg-[#fcd535]/10 border-[#fcd535]'
                        : 'bg-[#0b0e11] border-[#2b3139] hover:border-[#474d57]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-bold ${active ? 'text-[#fcd535]' : 'text-white'}`}>
                        {m.name}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#fcd535]" />}
                    </div>
                    <p className="text-[11px] text-[#929aa5] mt-1 leading-relaxed">{m.desc}</p>
                    <div className="text-[10px] font-mono text-[#707a8a] mt-2">{m.auxHint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section C: Pilot Cockpit (Virtual Sticks + PFD + Arm Switch) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Stick: Throttle & Yaw */}
            <div className="lg:col-span-3 binance-card p-4 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center pb-2 border-b border-[#2b3139]">
                  <span className="text-xs font-bold text-white">LEFT STICK (MODE 2)</span>
                  <span className="text-[10px] font-mono text-[#929aa5]">THR / YAW</span>
                </div>
                <div className="mt-4 flex flex-col items-center">
                  <div
                    className="w-48 h-48 rounded-lg bg-[#0b0e11] border border-[#2b3139] relative cursor-crosshair select-none"
                    onMouseMove={(e) => e.buttons === 1 && handleLeftStickMove(e)}
                    onClick={handleLeftStickMove}
                  >
                    <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#2b3139]" />
                    <div className="absolute inset-y-0 left-1/2 w-[1px] bg-[#2b3139]" />
                    <div
                      className="w-7 h-7 rounded-full bg-[#fcd535] shadow-md absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                      style={{
                        left: `${((yaw - 1000) / 1000) * 100}%`,
                        top: `${((2000 - throttle) / 1000) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="w-full flex justify-between mt-3 text-xs font-plex">
                    <span className="text-[#929aa5]">YAW: <strong className="text-white">{yaw}</strong></span>
                    <span className="text-[#929aa5]">THR: <strong className="text-[#fcd535]">{throttle}</strong></span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4">
                <button
                  onClick={() => setYaw(1500)}
                  className="btn-binance-secondary py-1.5 text-[11px]"
                >
                  Center Yaw
                </button>
                <button
                  onClick={() => setThrottle(1000)}
                  className="btn-binance-secondary py-1.5 text-[11px]"
                >
                  Zero Throttle
                </button>
              </div>
            </div>

            {/* Center: PFD + Arming */}
            <div className="lg:col-span-6 binance-card p-4 flex flex-col items-center space-y-3">
              <div className="w-full flex justify-between items-center pb-2 border-b border-[#2b3139]">
                <span className="text-xs font-bold text-white">PRIMARY FLIGHT DISPLAY ({flightMode})</span>
                <button
                  onClick={() => setIsArmed(!isArmed)}
                  className={`px-4 py-1.5 rounded text-xs font-bold transition-all ${
                    isArmed
                      ? 'bg-[#f6465d] text-white animate-pulse'
                      : 'bg-[#0ecb81] text-[#181a20]'
                  }`}
                >
                  {isArmed ? 'DISARM (AUX1: 1000)' : 'ARM RX_MSP (AUX1: 1800)'}
                </button>
              </div>

              <div className="relative">
                <canvas
                  ref={canvasRef}
                  width={340}
                  height={250}
                  className="rounded-lg border border-[#2b3139] bg-black"
                />
                <div className="absolute right-2 top-8 bottom-8 w-12 bg-black/60 rounded border border-[#2b3139] flex flex-col justify-between p-1 text-[10px] font-plex text-right pointer-events-none">
                  <div className="text-[#929aa5]">ALT</div>
                  <div className="text-[#3b82f6] font-bold">{alt.toFixed(1)}m</div>
                  <div className="text-[9px] text-[#929aa5]">{vario.toFixed(1)}</div>
                </div>
                <div className="absolute left-2 top-8 bottom-8 w-12 bg-black/60 rounded border border-[#2b3139] flex flex-col justify-between p-1 text-[10px] font-plex pointer-events-none">
                  <div className="text-[#929aa5]">BATT</div>
                  <div className="text-[#0ecb81] font-bold">{vbat.toFixed(1)}V</div>
                  <div className="text-[9px] text-[#929aa5]">LiPo</div>
                </div>
              </div>

              <div className="w-full grid grid-cols-3 gap-2 text-center font-plex text-xs">
                <div className="bg-[#0b0e11] p-2 rounded border border-[#2b3139]">
                  <div className="text-[10px] text-[#929aa5]">PITCH</div>
                  <div className="text-white font-bold">{pitchDeg.toFixed(1)}°</div>
                </div>
                <div className="bg-[#0b0e11] p-2 rounded border border-[#2b3139]">
                  <div className="text-[10px] text-[#929aa5]">ROLL</div>
                  <div className="text-white font-bold">{rollDeg.toFixed(1)}°</div>
                </div>
                <div className="bg-[#0b0e11] p-2 rounded border border-[#2b3139]">
                  <div className="text-[10px] text-[#929aa5]">HEADING</div>
                  <div className="text-white font-bold">{Math.round(yawDeg)}°</div>
                </div>
              </div>
            </div>

            {/* Right Stick: Pitch & Roll */}
            <div className="lg:col-span-3 binance-card p-4 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center pb-2 border-b border-[#2b3139]">
                  <span className="text-xs font-bold text-white">RIGHT STICK (MODE 2)</span>
                  <span className="text-[10px] font-mono text-[#929aa5]">PITCH / ROLL</span>
                </div>
                <div className="mt-4 flex flex-col items-center">
                  <div
                    className="w-48 h-48 rounded-lg bg-[#0b0e11] border border-[#2b3139] relative cursor-crosshair select-none"
                    onMouseMove={(e) => e.buttons === 1 && handleRightStickMove(e)}
                    onClick={handleRightStickMove}
                  >
                    <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#2b3139]" />
                    <div className="absolute inset-y-0 left-1/2 w-[1px] bg-[#2b3139]" />
                    <div
                      className="w-7 h-7 rounded-full bg-[#0ecb81] shadow-md absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                      style={{
                        left: `${((roll - 1000) / 1000) * 100}%`,
                        top: `${((2000 - pitch) / 1000) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="w-full flex justify-between mt-3 text-xs font-plex">
                    <span className="text-[#929aa5]">ROLL: <strong className="text-white">{roll}</strong></span>
                    <span className="text-[#929aa5]">PITCH: <strong className="text-white">{pitch}</strong></span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => { setRoll(1500); setPitch(1500); }}
                className="btn-binance-secondary w-full mt-4 py-1.5 text-[11px]"
              >
                Center Pitch / Roll (1500)
              </button>
            </div>
          </div>

          {/* Section D: Automated Flight Maneuver Catalog */}
          <div className="binance-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between pb-3 border-b border-[#2b3139] gap-2">
              <div className="flex items-center space-x-2">
                <PlaneTakeoff className="w-5 h-5 text-[#fcd535]" />
                <span className="text-sm font-bold text-white">FLIGHT MANEUVER CATALOG (TAKEOFF, CRUISE, REVERSE, 360° SCAN)</span>
              </div>
              {missionStatus?.is_running && (
                <button
                  onClick={handleAbortMission}
                  className="btn-trading-down px-3 py-1 text-xs font-bold"
                >
                  ABORT MANEUVER ({missionStatus.current_stage})
                </button>
              )}
            </div>

            {missionStatus?.is_running && (
              <div className="bg-[#0b0e11] p-3 rounded border border-[#fcd535] space-y-2">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-[#fcd535] font-bold">RUNNING: {missionStatus.current_stage}</span>
                  <span className="text-white">{missionStatus.progress_percent}%</span>
                </div>
                <div className="w-full h-2 bg-[#2b3139] rounded overflow-hidden">
                  <div
                    className="h-full bg-[#fcd535] transition-all"
                    style={{ width: `${missionStatus.progress_percent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {(missionStatus?.catalog ?? []).map((item) => (
                <div
                  key={item.id}
                  className="bg-[#0b0e11] border border-[#2b3139] rounded-lg p-3.5 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-[#2b3139] text-[#fcd535]">
                      {item.badge}
                    </span>
                    <div className="text-xs font-bold text-white pt-1">{item.title}</div>
                    <p className="text-[11px] text-[#929aa5] leading-relaxed">{item.description}</p>
                  </div>
                  <button
                    onClick={() => handleStartMission(item.id)}
                    disabled={missionStatus?.is_running}
                    className="btn-binance-primary w-full py-1.5 text-[11px]"
                  >
                    <Play className="w-3 h-3" />
                    <span>LAUNCH ({item.duration_seconds}s)</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* RX_MSP Hardware Setup Note */}
          <div className="binance-card p-4 flex items-start space-x-3 text-xs">
            <Info className="w-4 h-4 text-[#fcd535] shrink-0 mt-0.5" />
            <div className="text-[#929aa5] leading-relaxed">
              <strong className="text-white">Note on Betaflight Bluetooth Flight Modes (`ARM` + `ANGLE` / `HORIZON` / `ACRO` / `AIRMODE`):</strong>{' '}
              The <strong>All-Motors Synchronized Control</strong> (`MSP_SET_MOTOR`) works immediately without any receiver setup. To also control flight modes and virtual sticks over BLE (`MSP_SET_RAW_RC`), enable <code className="text-[#fcd535]">set receiver_type = MSP</code> in Betaflight CLI and map <code className="text-white">AUX1</code> to ARM and <code className="text-white">AUX2/AUX3</code> to Flight Modes.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

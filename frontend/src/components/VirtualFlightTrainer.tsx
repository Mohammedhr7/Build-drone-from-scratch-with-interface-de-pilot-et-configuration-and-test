import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Compass, RotateCcw, RotateCw, ShieldCheck, Wind } from 'lucide-react';
import { DroneScene3D } from './DroneScene3D';

type Action = 'forward' | 'back' | 'left' | 'right' | 'yawLeft' | 'yawRight' | 'climb' | 'descend';
type SimState = { x: number; y: number; z: number; yaw: number; roll: number; pitch: number; vx: number; vy: number; vz: number; targetZ: number };

const initialState = (): SimState => ({ x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0, vx: 0, vy: 0, vz: 0, targetZ: 0 });
const lesson = ['Take off to 1.5 m', 'Move forward 2 m', 'Turn at least 75°', 'Release controls and hover', 'Land smoothly'];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const VirtualFlightTrainer: React.FC = () => {
  const simulation = useRef<SimState>(initialState());
  const held = useRef(new Set<Action>());
  const [pose, setPose] = useState({ x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 });
  const [speed, setSpeed] = useState(0);
  const [step, setStep] = useState(0);

  useEffect(() => {
    let raf = 0;
    let previous = performance.now();
    let lastUpdate = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0, (now - previous) / 1000));
      previous = now;
      const p = simulation.current;
      const forward = Number(held.current.has('forward')) - Number(held.current.has('back'));
      const sideways = Number(held.current.has('right')) - Number(held.current.has('left'));
      const turning = Number(held.current.has('yawRight')) - Number(held.current.has('yawLeft'));
      if (held.current.has('climb')) p.targetZ += 1.2 * dt;
      if (held.current.has('descend')) p.targetZ -= 1.2 * dt;
      p.targetZ = clamp(p.targetZ, 0, 8);
      p.yaw = (p.yaw + turning * 85 * dt + 360) % 360;
      const heading = p.yaw * Math.PI / 180;
      const ax = 2.6 * (sideways * Math.cos(heading) + forward * Math.sin(heading));
      const ay = 2.6 * (sideways * Math.sin(heading) - forward * Math.cos(heading));
      p.vx = (p.vx + ax * dt) * Math.exp(-1.25 * dt);
      p.vy = (p.vy + ay * dt) * Math.exp(-1.25 * dt);
      p.x = clamp(p.x + p.vx * dt, -8, 8);
      p.y = clamp(p.y + p.vy * dt, -8, 8);
      const az = clamp((p.targetZ - p.z) * 3.2 - p.vz * 2.0, -2.8, 2.8);
      p.vz += az * dt;
      p.z = clamp(p.z + p.vz * dt, 0, 8);
      if (p.z === 0 && p.targetZ === 0) p.vz = 0;
      p.roll = sideways * 16;
      p.pitch = forward * 16;

      if (now - lastUpdate > 60) {
        lastUpdate = now;
        setPose({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, roll: p.roll, pitch: p.pitch });
        setSpeed(Math.hypot(p.vx, p.vy));
        setStep((current) => {
          if (current === 0 && p.z >= 1.5) return 1;
          if (current === 1 && p.y <= -2) return 2;
          if (current === 2 && p.yaw >= 75) return 3;
          if (current === 3 && Math.hypot(p.vx, p.vy) <= 0.45) return 4;
          if (current === 4 && p.z <= 0.12 && p.targetZ <= 0.12) return 5;
          return current;
        });
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const setAction = (action: Action, down: boolean) => {
    if (down) held.current.add(action);
    else held.current.delete(action);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, Action> = { w: 'forward', s: 'back', a: 'left', d: 'right', q: 'yawLeft', e: 'yawRight', ArrowUp: 'climb', ArrowDown: 'descend' };
    const action = keys[event.key] ?? keys[event.key.toLowerCase()];
    if (action) { event.preventDefault(); setAction(action, true); }
  };
  const onKeyUp = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, Action> = { w: 'forward', s: 'back', a: 'left', d: 'right', q: 'yawLeft', e: 'yawRight', ArrowUp: 'climb', ArrowDown: 'descend' };
    const action = keys[event.key] ?? keys[event.key.toLowerCase()];
    if (action) { event.preventDefault(); setAction(action, false); }
  };
  const clearHeld = () => held.current.clear();
  const targetAltitude = (altitude: number) => { simulation.current.targetZ = altitude; clearHeld(); };
  const hover = () => { const p = simulation.current; p.vx = 0; p.vy = 0; p.vz = 0; p.targetZ = p.z; clearHeld(); };
  const reset = () => { simulation.current = initialState(); setPose({ x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 }); setSpeed(0); setStep(0); clearHeld(); };

  const controls: Array<{ action: Action; title: string; icon: React.ReactNode }> = [
    { action: 'yawLeft', title: 'Yaw left · Q', icon: <RotateCcw /> },
    { action: 'forward', title: 'Forward · W', icon: <ArrowUp /> },
    { action: 'yawRight', title: 'Yaw right · E', icon: <RotateCw /> },
    { action: 'left', title: 'Strafe left · A', icon: <ArrowLeft /> },
    { action: 'descend', title: 'Descend · ↓', icon: <ArrowDown /> },
    { action: 'right', title: 'Strafe right · D', icon: <ArrowRight /> },
    { action: 'climb', title: 'Climb · ↑', icon: <ArrowUp className="rotate-45" /> },
    { action: 'back', title: 'Backward · S', icon: <ArrowDown /> },
  ];

  return <section className="rounded-xl border border-[#3a4046] bg-[#171a1e] p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><h2 className="font-semibold text-white">Virtual flight trainer</h2><span className="rounded border border-[#0ecb81]/40 bg-[#0ecb81]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0ecb81]">Local only · no FC commands</span></div><p className="mt-1 text-xs text-[#929aa5]">Practice a simple take-off, forward move, turn, hover, and landing course.</p></div>
      <button onClick={reset} className="flex items-center gap-2 rounded-md border border-[#444a50] bg-[#262b30] px-3 py-2 text-xs text-white hover:bg-[#30363c]"><RotateCcw className="h-3.5 w-3.5"/>Reset course</button>
    </div>
    <div className="grid gap-4 xl:grid-cols-[.9fr_1.35fr_.8fr]">
      <div className="rounded-lg border border-[#2b3139] bg-[#202429] p-3" tabIndex={0} onKeyDown={onKeyDown} onKeyUp={onKeyUp} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) clearHeld(); }}>
        <div className="mb-3 flex items-center justify-between"><span className="text-[11px] font-semibold text-white">Flight commands</span><span className="text-[9px] text-[#929aa5]">Click here, then use keys</span></div>
        <div className="grid grid-cols-3 gap-1.5">
          {controls.map(({ action, title, icon }) => <button key={action} title={title} aria-label={title} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setAction(action, true); }} onPointerUp={() => setAction(action, false)} onPointerCancel={() => setAction(action, false)} onLostPointerCapture={() => setAction(action, false)} className="flex min-h-12 flex-col items-center justify-center rounded border border-[#444a50] bg-[#272c31] text-[#dce1e5] hover:border-[#fcd535] active:bg-[#fcd535] active:text-[#181a20]"><span className="h-4 w-4">{icon}</span><span className="mt-1 text-[8px] leading-tight">{title}</span></button>)}
          <button onClick={hover} title="Stop drift and hold" className="col-span-3 flex items-center justify-center gap-2 rounded border border-[#fcd535]/50 bg-[#fcd535]/10 py-2 text-[10px] font-semibold text-[#fcd535]"><Wind className="h-3.5 w-3.5"/>HOVER / BRAKE</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2"><button onClick={() => targetAltitude(2)} className="rounded bg-[#fcd535] px-2 py-2 text-[10px] font-semibold text-[#181a20]">Take off · 2 m</button><button onClick={() => targetAltitude(0)} className="rounded border border-[#444a50] bg-[#262b30] px-2 py-2 text-[10px] font-semibold text-white">Land</button></div>
        <p className="mt-3 text-[9px] leading-relaxed text-[#929aa5]">W/S forward/back · A/D strafe · Q/E yaw · ↑/↓ climb/descend. Hold an arrow button or key to move, release to slow down.</p>
      </div>

      <div className="rounded-lg border border-[#2b3139] bg-[#101316] p-2">
        <div className="mb-2 flex items-center justify-between px-1"><span className="text-[10px] font-semibold uppercase tracking-wider text-[#c5c9cd]">Practice drone</span><span className="font-mono text-[9px] text-[#929aa5]">{speed.toFixed(1)} m/s</span></div>
        <DroneScene3D roll={pose.roll} pitch={pose.pitch} yaw={pose.yaw} altitude={pose.z} x={pose.x} y={pose.y} positionLabel="local practice" armed={pose.z > 0.1} />
        <div className="mt-2 flex justify-between px-1 font-mono text-[9px] text-[#929aa5]"><span>X {pose.x.toFixed(1)} m · Y {pose.y.toFixed(1)} m</span><span>Z {pose.z.toFixed(1)} m · HDG {Math.round(pose.yaw)}°</span></div>
      </div>

      <div className="rounded-lg border border-[#2b3139] bg-[#202429] p-3">
        <div className="mb-3 flex items-center gap-2"><Compass className="h-4 w-4 text-[#fcd535]"/><span className="text-[11px] font-semibold text-white">Maneuver lesson</span></div>
        <ol className="space-y-2">{lesson.map((item, index) => <li key={item} className={`flex items-start gap-2 text-[10px] leading-relaxed ${step > index ? 'text-[#0ecb81]' : step === index ? 'text-white' : 'text-[#707a8a]'}`}><span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] ${step > index ? 'bg-[#0ecb81]/20' : step === index ? 'bg-[#fcd535] text-[#181a20]' : 'bg-[#343a40]'}`}>{step > index ? <ShieldCheck className="h-3 w-3"/> : index + 1}</span>{item}</li>)}</ol>
        <div className="mt-4 rounded-md border border-[#343a40] bg-[#171a1e] p-2 text-[9px] leading-relaxed text-[#929aa5]">{step === lesson.length ? 'Course complete. Reset to practice again.' : `Next: ${lesson[step]}`}</div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#343a40]"><div className="h-full rounded-full bg-[#0ecb81] transition-all" style={{ width: `${step / lesson.length * 100}%` }}/></div>
      </div>
    </div>
  </section>;
};

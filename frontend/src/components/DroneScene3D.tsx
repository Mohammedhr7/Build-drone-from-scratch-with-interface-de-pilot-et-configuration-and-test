import React, { useEffect, useRef } from 'react';

interface DroneScene3DProps {
  roll: number;
  pitch: number;
  yaw: number;
  altitude: number;
  x: number;
  y: number;
  positionLabel: string;
  armed: boolean;
}

type Point3 = { x: number; y: number; z: number };

export const DroneScene3D: React.FC<DroneScene3DProps> = ({ roll, pitch, yaw, altitude, x, y, positionLabel, armed }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let raf = 0;
    const width = 900;
    const height = 500;
    const scale = 38;
    const project = (point: Point3): [number, number] => [
      width * 0.5 + (point.x - point.y) * 0.72 * scale,
      height * 0.55 + (point.x + point.y) * 0.35 * scale - point.z * 0.92 * scale,
    ];
    const drawLine = (a: Point3, b: Point3, color: string, lineWidth = 1) => {
      const p1 = project(a); const p2 = project(b);
      ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...p2);
      ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.stroke();
    };
    const rotate = (point: Point3): Point3 => {
      const rr = roll * Math.PI / 180;
      const pr = pitch * Math.PI / 180;
      const yr = yaw * Math.PI / 180;
      const x1 = point.x * Math.cos(rr) + point.z * Math.sin(rr);
      const z1 = -point.x * Math.sin(rr) + point.z * Math.cos(rr);
      const y2 = point.y * Math.cos(pr) - z1 * Math.sin(pr);
      const z2 = point.y * Math.sin(pr) + z1 * Math.cos(pr);
      return {
        x: x1 * Math.cos(yr) - y2 * Math.sin(yr) + x,
        y: x1 * Math.sin(yr) + y2 * Math.cos(yr) + y,
        z: Math.max(0, altitude) + z2,
      };
    };

    const render = () => {
      frame += 1;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const displayWidth = Math.max(1, rect.width);
      const displayHeight = Math.max(1, rect.height);
      if (canvas.width !== Math.round(displayWidth * dpr) || canvas.height !== Math.round(displayHeight * dpr)) {
        canvas.width = Math.round(displayWidth * dpr);
        canvas.height = Math.round(displayHeight * dpr);
      }
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#11161b'); sky.addColorStop(1, '#20262c');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);

      // Isometric ground grid provides visible depth and a stable reference for motion.
      for (let n = -8; n <= 8; n += 1) {
        drawLine({x:n,y:-8,z:0},{x:n,y:8,z:0}, n === 0 ? 'rgba(252,213,53,.52)' : 'rgba(201,210,219,.14)', n === 0 ? 1.6 : 0.8);
        drawLine({x:-8,y:n,z:0},{x:8,y:n,z:0}, n === 0 ? 'rgba(252,213,53,.52)' : 'rgba(201,210,219,.14)', n === 0 ? 1.6 : 0.8);
      }

      const groundCenter = project({x,y,z:0});
      const altitudeClamped = Math.max(0, Math.min(8, altitude));
      ctx.save();
      ctx.translate(groundCenter[0], groundCenter[1]);
      ctx.scale(1, 0.44);
      ctx.beginPath(); ctx.ellipse(0, 0, 43, 18, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fill();
      ctx.restore();

      // Altitude guide line.
      const pGround = project({x,y,z:0});
      const pAircraft = project({x,y,z:altitudeClamped});
      ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(252,213,53,.72)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(...pGround); ctx.lineTo(...pAircraft); ctx.stroke(); ctx.setLineDash([]);

      // Quad-X frame geometry, transformed by its current attitude and heading.
      const motors: Point3[] = [
        {x:-0.78,y:-0.78,z:0.05}, {x:0.78,y:-0.78,z:0.05},
        {x:-0.78,y:0.78,z:0.05}, {x:0.78,y:0.78,z:0.05},
      ];
      const body = rotate({x:0,y:0,z:0.1});
      const motorWorld = motors.map(rotate);
      const armColors = ['#cbd2d9','#fcd535','#cbd2d9','#fcd535'];
      motorWorld.forEach((motor, index) => drawLine(body, motor, armColors[index], 7));
      motorWorld.forEach((motor, index) => {
        const [mx,my] = project(motor);
        ctx.beginPath(); ctx.arc(mx,my,11,0,Math.PI*2);
        ctx.fillStyle = '#171c20'; ctx.fill(); ctx.strokeStyle = index % 2 ? '#fcd535' : '#dfe4e8'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(mx,my,19,6,Math.atan2(roll,pitch),0,Math.PI*2);
        ctx.strokeStyle = armed && frame % 18 < 9 ? 'rgba(252,213,53,.9)' : 'rgba(229,235,240,.56)'; ctx.lineWidth = 2; ctx.stroke();
      });
      const bodyPoints = [
        rotate({x:0,y:-0.34,z:0.16}), rotate({x:0.3,y:0.18,z:0.16}),
        rotate({x:0,y:0.34,z:0.16}), rotate({x:-0.3,y:0.18,z:0.16}),
      ].map(project);
      ctx.beginPath(); ctx.moveTo(...bodyPoints[0]); bodyPoints.slice(1).forEach((p) => ctx.lineTo(...p)); ctx.closePath();
      ctx.fillStyle = '#e8ecef'; ctx.fill(); ctx.strokeStyle = '#fcd535'; ctx.lineWidth = 2; ctx.stroke();
      const nose = project(rotate({x:0,y:-0.48,z:0.17}));
      ctx.beginPath(); ctx.arc(nose[0],nose[1],4,0,Math.PI*2); ctx.fillStyle = '#fcd535'; ctx.fill();

      // Compact axis and coordinate HUD.
      ctx.font = '13px ui-monospace, Consolas, monospace'; ctx.textAlign = 'left';
      ctx.fillStyle = '#c8d0d7'; ctx.fillText(`X ${x.toFixed(1)} m`, 22, 30);
      ctx.fillText(`Y ${y.toFixed(1)} m`, 22, 50);
      ctx.fillText(`Z ${altitudeClamped.toFixed(1)} m`, 22, 70);
      ctx.textAlign = 'right'; ctx.fillStyle = '#929aa5'; ctx.fillText(positionLabel.toUpperCase(), width-22, 30);
      ctx.fillStyle = armed ? '#fcd535' : '#aeb7bf'; ctx.fillText(armed ? 'SIM ARMED' : 'DISARMED', width-22, 51);
      ctx.textAlign = 'center'; ctx.fillStyle = '#7f8b96'; ctx.fillText('FRONT', width/2, height-16);
      const front = project(rotate({x:0,y:-1.65,z:0}));
      const center = project({x,y,z:0});
      ctx.strokeStyle = '#fcd535'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...center); ctx.lineTo(...front); ctx.stroke();
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [roll, pitch, yaw, altitude, x, y, positionLabel, armed]);

  return <canvas ref={canvasRef} aria-label="Interactive 3D quadcopter attitude and position view" className="block aspect-[9/5] w-full rounded-lg border border-[#3a4046]" />;
};

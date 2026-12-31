import { VEHICLE, localToWorld } from './config.js';
import { TRAILER } from './truckConfig.js';

function sensorColor(d) {
  if (d > 2.0) return 'rgba(34, 197, 94, 0.25)';
  if (d > 1.2) return '#22c55e';
  if (d > 0.7) return '#f59e0b';
  if (d > 0.35) return '#f97316';
  return '#ef4444';
}

export class RadarOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
  }

  render(vehicle, level, evalResult) {
    if (!this.ctx || !this.canvas || !level) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const truck = vehicle.trailer;
    const spec = vehicle.spec;
    const cy = h * (truck ? 0.43 : 0.55);
    const scale = truck ? Math.min(7.3, h / 24) : 12.8;

    ctx.clearRect(0, 0, w, h);

    // Background radar grid
    ctx.fillStyle = 'rgba(10, 15, 24, 0.90)';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    [2.5, 5, 7.5].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();

    // Transform world into heading-up car-centered radar coordinates
    const toRadar = (wx, wz) => {
      const dx = wx - vehicle.x;
      const dz = wz - vehicle.z;
      const c = Math.cos(vehicle.theta);
      const s = Math.sin(vehicle.theta);
      // Local coordinates: +X right, -Z up on screen
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      return { x: cx + lx * scale, y: cy + lz * scale };
    };

    // Draw Target Bay
    const t = level.target;
    ctx.save();
    const tp = toRadar(t.x, t.z);
    ctx.translate(tp.x, tp.y);
    ctx.rotate(vehicle.theta - t.heading);
    const aligned = evalResult && evalResult.wheelsIn && evalResult.angleOk;
    ctx.fillStyle = aligned ? 'rgba(34, 197, 94, 0.30)' : 'rgba(56, 189, 248, 0.22)';
    ctx.strokeStyle = aligned ? '#22c55e' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.fillRect(-t.width * 0.5 * scale, -t.length * 0.5 * scale, t.width * scale, t.length * scale);
    ctx.strokeRect(-t.width * 0.5 * scale, -t.length * 0.5 * scale, t.width * scale, t.length * scale);
    // Arrow inside target showing required facing
    ctx.fillStyle = aligned ? '#4ade80' : '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(6, 2);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Draw Obstacles
    (level.obstacles || []).forEach((obs) => {
      ctx.save();
      const op = toRadar(obs.x, obs.z);
      ctx.translate(op.x, op.y);
      ctx.rotate(vehicle.theta - (obs.angle || 0));
      if (obs.type === 'bollard') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2.5, (obs.radius || 0.12) * scale), 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (obs.type === 'car') {
          ctx.fillStyle = obs.isTaxi ? 'rgba(220,38,38,0.78)' : 'rgba(148,163,184,0.65)';
          ctx.strokeStyle = 'rgba(226,232,240,0.45)';
        } else if (obs.type === 'pillar') {
          ctx.fillStyle = 'rgba(245,158,11,0.85)';
          ctx.strokeStyle = '#18181b';
        } else if (obs.type === 'barrier') {
          ctx.fillStyle = 'rgba(239,68,68,0.75)';
          ctx.strokeStyle = '#f8fafc';
        } else if (obs.type === 'curb') {
          ctx.fillStyle = 'rgba(100,116,139,0.55)';
          ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        } else {
          ctx.fillStyle = 'rgba(71,85,105,0.8)';
          ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        }
        ctx.lineWidth = 1;
        ctx.fillRect(-obs.w * 0.5 * scale, -obs.l * 0.5 * scale, obs.w * scale, obs.l * scale);
        ctx.strokeRect(-obs.w * 0.5 * scale, -obs.l * 0.5 * scale, obs.w * scale, obs.l * scale);
      }
      ctx.restore();
    });

    // Predicted Ackermann path in D or R
    if (!truck && (vehicle.gear === 'D' || vehicle.gear === 'R')) {
      const dir = vehicle.gear === 'R' ? -1 : 1;
      const steer = vehicle.steerAngle;
      ctx.save();
      ctx.strokeStyle = vehicle.gear === 'R' ? 'rgba(250, 204, 21, 0.72)' : 'rgba(56, 189, 248, 0.60)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      [-VEHICLE.HALF_WIDTH, VEHICLE.HALF_WIDTH].forEach((sideX) => {
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const s = (i / 14) * 3.0;
          const ds = s * dir;
          const baseZ = dir > 0 ? VEHICLE.FRONT_Z : VEHICLE.REAR_Z;
          let lx = sideX;
          let lz = baseZ - dir * s;
          if (Math.abs(steer) > 0.015) {
            const R = VEHICLE.WHEELBASE / Math.tan(steer);
            const dTheta = ds / R;
            const rx = -R * (1 - Math.cos(dTheta));
            const rz = -R * Math.sin(dTheta);
            const c = Math.cos(dTheta);
            const sn = Math.sin(dTheta);
            lx = rx + sideX * c + baseZ * sn;
            lz = rz - sideX * sn + baseZ * c;
          }
          const px = cx + lx * scale;
          const py = cy + lz * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      ctx.restore();
    }

    // 8-zone ultrasonic proximity arcs
    if (vehicle.sensors && vehicle.sensors.zones) {
      vehicle.sensors.zones.forEach((d, idx) => {
        const sp = vehicle.getSensorPose(idx);
        const col = sensorColor(d);
        if (d > 2.2) return;
        const arcAngle = Math.atan2(sp.nz, sp.nx) + vehicle.theta - sp.theta;
        const radius = Math.max(4, Math.min(2.2, d) * scale * 0.72);
        const point = localToWorld(vehicle.x, vehicle.z, sp.theta, sp.lx, sp.lz);
        const { x: sx, y: sy } = toRadar(point.x, point.z);
        ctx.strokeStyle = col;
        ctx.lineWidth = d < 0.45 ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, arcAngle - 0.34, arcAngle + 0.34);
        ctx.stroke();
      });
    }

    if (truck) {
      const center = vehicle.getTrailerCorners().center;
      const pos = toRadar(center.x, center.z);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(vehicle.theta - truck.theta);
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#f8fafc';
      ctx.fillRect(-TRAILER.WIDTH * scale / 2, -TRAILER.LENGTH * scale / 2, TRAILER.WIDTH * scale, TRAILER.LENGTH * scale);
      ctx.strokeRect(-TRAILER.WIDTH * scale / 2, -TRAILER.LENGTH * scale / 2, TRAILER.WIDTH * scale, TRAILER.LENGTH * scale);
      ctx.restore();
    }

    // Player silhouette (rear axle at cy)
    ctx.save();
    ctx.translate(cx, cy);
    const carTop = spec.FRONT_Z * scale;
    const carBot = spec.REAR_Z * scale;
    ctx.fillStyle = truck ? '#0d9488' : '#2563eb';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-spec.HALF_WIDTH * scale, carTop, spec.WIDTH * scale, carBot - carTop, 4);
    ctx.fill();
    ctx.stroke();

    // Windshield hint
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-spec.HALF_WIDTH * scale + 2.5, (spec.FRONT_Z + 1.15) * scale, spec.WIDTH * scale - 5, 0.75 * scale);

    // 4 wheels showing actual Ackermann steering angle!
    const drawWheel = (lx, lz, ang) => {
      ctx.save();
      ctx.translate(lx * scale, lz * scale);
      ctx.rotate(-ang);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-2, -4.5, 4, 9);
      ctx.restore();
    };
    drawWheel(-spec.HALF_TRACK, spec.FRONT_AXLE_Z, vehicle.steerLeft);
    drawWheel(spec.HALF_TRACK, spec.FRONT_AXLE_Z, vehicle.steerRight);
    drawWheel(-spec.HALF_TRACK, spec.REAR_AXLE_Z, 0);
    drawWheel(spec.HALF_TRACK, spec.REAR_AXLE_Z, 0);
    ctx.restore();

    // Tiny distance readouts
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    const fMin = vehicle.sensors ? vehicle.sensors.frontMin : 2.5;
    const rMin = vehicle.sensors ? vehicle.sensors.rearMin : 2.5;
    ctx.fillStyle = sensorColor(fMin);
    ctx.fillText(`F ${fMin >= 2.45 ? '>2.4' : fMin.toFixed(1)}m`, cx, 13);
    ctx.fillStyle = sensorColor(rMin);
    ctx.fillText(`R ${rMin >= 2.45 ? '>2.4' : rMin.toFixed(1)}m`, cx, h - 6);
  }
}

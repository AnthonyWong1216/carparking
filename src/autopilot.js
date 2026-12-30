import { VEHICLE, STEERING, worldToLocal, normalizeAngle, clamp } from './config.js';

function linePts(x0, z0, x1, z1, step = 0.3) {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.ceil(dist / step));
  const pts = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
  }
  return pts;
}

// Arc in (x, z) centered at (cx, cz) with radius r from startAng to endAng (radians).
function arcPts(cx, cz, r, startAng, endAng, step = 0.28) {
  const arcLen = Math.abs(endAng - startAng) * r;
  const n = Math.max(4, Math.ceil(arcLen / step));
  const pts = [];
  for (let i = 1; i <= n; i++) {
    const a = startAng + (endAng - startAng) * (i / n);
    pts.push({ x: cx + r * Math.cos(a), z: cz + r * Math.sin(a) });
  }
  return pts;
}

// Curated, collision-free rear-axle parking plans for all 6 scenarios.
// Each segment uses real vehicle gears, turn signals, pre-steering, and closed-loop Pure Pursuit.
function buildLevelPlan(levelId) {
  switch (levelId) {
    // Level 1: Plaza Bay A-04 — Reverse Parking Demo (spawn -5.2, 1.5, -PI/2 -> target rear axle 0, -6.88, heading PI)
    case 1:
      return [
        {
          gear: 'D',
          signal: 'left',
          maxSpeed: 1.75,
          lookahead: 1.8,
          stopTol: 0.18,
          caption: '1/3 先打左燈駛過 A-04 車位，預留倒泊弧度',
          pts: linePts(-5.2, 1.5, 4.3, 1.5),
        },
        {
          gear: 'R',
          signal: 'left',
          maxSpeed: 1.05,
          lookahead: 1.65,
          stopTol: 0.18,
          preSteer: true,
          caption: '2/3 入 R 波先扭左軚，睇左右倒鏡順弧倒車入位',
          // 90° reverse arc around (4.3, -2.8), R = 4.3 -> ends at (0, -2.8) heading PI
          pts: arcPts(4.3, -2.8, 4.3, Math.PI / 2, Math.PI),
        },
        {
          gear: 'R',
          signal: 'off',
          maxSpeed: 0.85,
          lookahead: 1.5,
          stopTol: 0.14,
          caption: '3/3 車身平直後回直軚盤，直線退正入 A-04 轉 P 波',
          pts: linePts(0, -2.8, 0, -6.88),
        },
      ];

    // Level 2: Deck Reverse Bay (spawn -3.2, 0.35, -PI/2 -> target rear axle 0, -6.88, heading PI)
    case 2:
      return [
        {
          gear: 'D',
          signal: 'left',
          maxSpeed: 1.75,
          lookahead: 1.8,
          stopTol: 0.18,
          caption: '1/3 駛過 B-12 車位並留出足夠轉彎空間',
          pts: linePts(-3.2, 0.35, 4.1, 0.55),
        },
        {
          gear: 'R',
          signal: 'left',
          maxSpeed: 1.05,
          lookahead: 1.65,
          stopTol: 0.18,
          preSteer: true,
          caption: '2/3 入 R 波先扭左軚，睇左右倒鏡順弧倒車',
          pts: [
            // 90° reverse arc around (4.1, -3.55), radius 4.1 -> ends at (0, -3.55) heading PI
            ...arcPts(4.1, -3.55, 4.1, Math.PI / 2, Math.PI),
          ],
        },
        {
          gear: 'R',
          signal: 'off',
          maxSpeed: 0.85,
          lookahead: 1.5,
          stopTol: 0.14,
          caption: '3/3 車身平直後回直軚盤，退至車位中央入 P 波',
          pts: linePts(0, -3.55, 0, -6.88),
        },
      ];

    // Level 3: Echelon 45° Bay (spawn -7.5, 0.85, -PI/2 -> target rear axle 0.624, -4.224, heading -PI/4)
    case 3:
      return [
        {
          gear: 'D',
          signal: 'left',
          maxSpeed: 1.7,
          lookahead: 1.75,
          stopTol: 0.2,
          caption: '1/2 沿行車線前進，對準 C-07 入口平滑左轉 45°',
          pts: [
            ...linePts(-7.5, 0.85, -6.52, 0.85),
            // 45° left arc around (-6.52, -4.15), radius 5.0 -> ends at (-2.98, -0.61) heading -PI/4
            ...arcPts(-6.52, -4.15, 5.0, Math.PI / 2, Math.PI / 4),
          ],
        },
        {
          gear: 'D',
          signal: 'off',
          maxSpeed: 1.05,
          lookahead: 1.55,
          stopTol: 0.14,
          caption: '2/2 順斜線回直軚盤入位，停定轉 P 波',
          pts: linePts(-2.98, -0.61, 0.624, -4.224),
        },
      ];

    // Level 4: Parallel Left Curb (spawn -0.25, -10.4, theta 0 -> target rear axle -2.82, -4.68, heading 0)
    case 4:
      return [
        {
          gear: 'R',
          signal: 'left',
          maxSpeed: 0.88,
          lookahead: 1.45,
          stopTol: 0.16,
          preSteer: true,
          caption: '1/3 入 R 波先微退避開前車尾，再扭左軚斜退入位',
          // Back straight 0.85m to clear lead car corner, then first half of S-curve (R = 3.9, 47.9°)
          pts: [
            ...linePts(-0.25, -10.4, -0.25, -9.55),
            ...arcPts(-4.15, -9.55, 3.9, 0, 0.836),
          ],
        },
        {
          gear: 'R',
          signal: 'right',
          maxSpeed: 0.82,
          lookahead: 1.45,
          stopTol: 0.16,
          preSteer: true,
          caption: '2/3 反手扭右軚收車頭，令車身與路邊平行',
          // Second half of S-curve: center (1.08, -3.76), R = 3.9, angle PI + 0.836 -> PI
          pts: arcPts(1.08, -3.76, 3.9, Math.PI + 0.836, Math.PI),
        },
        {
          gear: 'D',
          signal: 'off',
          maxSpeed: 0.75,
          lookahead: 1.4,
          stopTol: 0.12,
          caption: '3/3 入 D 波輕輕向前置中調正，轉 P 波完成',
          pts: linePts(-2.82, -3.76, -2.82, -4.68),
        },
      ];

    // Level 5: Basement Pillar Bay (spawn -4.3, 0.25, -PI/2 -> target rear axle 0, -6.88, heading PI)
    case 5:
      return [
        {
          gear: 'D',
          signal: 'left',
          maxSpeed: 1.65,
          lookahead: 1.75,
          stopTol: 0.18,
          caption: '1/3 駛過石柱口至右側通道，預留倒車弧度',
          pts: linePts(-4.3, 0.25, 3.9, 0.45),
        },
        {
          gear: 'R',
          signal: 'left',
          maxSpeed: 0.92,
          lookahead: 1.55,
          stopTol: 0.16,
          preSteer: true,
          caption: '2/3 入 R 波先扭盡左軚，睇兩邊倒鏡避開黃黑石柱',
          // 90° reverse arc around (3.9, -3.45), R = 3.9 -> ends at (0, -3.45) heading PI
          pts: arcPts(3.9, -3.45, 3.9, Math.PI / 2, Math.PI),
        },
        {
          gear: 'R',
          signal: 'off',
          maxSpeed: 0.8,
          lookahead: 1.45,
          stopTol: 0.14,
          caption: '3/3 穿過石柱後回直軚盤，退正入 G-03 轉 P 波',
          pts: linePts(0, -3.45, 0, -6.88),
        },
      ];

    // Level 6: Hong Kong Narrow Lot B2-08 (spawn -4.4, 0.30, -PI/2 -> target rear axle 0, -6.73, heading PI)
    // Tight HK geometry: hug inside lane z = 0.05, then crisp 90° reverse arc R = 3.80m clearing pillars & bollards!
    case 6:
    default:
      return [
        {
          gear: 'D',
          signal: 'left',
          maxSpeed: 1.5,
          lookahead: 1.65,
          stopTol: 0.16,
          caption: '1/3 貼近柱邊前行過 B2-08，為車頭預留對面避讓空間',
          pts: linePts(-4.4, 0.30, 3.80, 0.05),
        },
        {
          gear: 'R',
          signal: 'left',
          maxSpeed: 0.78,
          lookahead: 1.5,
          stopTol: 0.16,
          preSteer: true,
          caption: '2/3 入 R 波先扭盡左軚，睇左右倒鏡慢速貼柱轉入',
          // 90° reverse arc around (3.80, -3.75), R = 3.80 -> clears pillars (>0.28m) & bollards/barriers!
          pts: arcPts(3.80, -3.75, 3.80, Math.PI / 2, Math.PI),
        },
        {
          gear: 'R',
          signal: 'off',
          maxSpeed: 0.72,
          lookahead: 1.45,
          stopTol: 0.14,
          caption: '3/3 車身平直後回直軚盤，順倒鏡直線退入 B2-08 轉 P 波',
          pts: linePts(0.0, -3.75, 0.0, -6.73),
        },
      ];
  }
}

export class AutoParkDemo {
  constructor() {
    this.active = false;
    this.plan = [];
    this.segIndex = 0;
    this.ptCursor = 0;
    this.state = 'idle'; // 'idle' | 'shifting' | 'presteer' | 'driving' | 'braking' | 'parking' | 'done'
    this.caption = '';
    this._waitTimer = 0;
  }

  start(levelId) {
    this.plan = buildLevelPlan(levelId);
    this.segIndex = 0;
    this.ptCursor = 0;
    this.state = 'shifting';
    this.active = true;
    this._waitTimer = 0.25;
    this.caption = this.plan[0]?.caption || 'AI 自動泊車示範';
  }

  stop() {
    this.active = false;
    this.state = 'idle';
    this.caption = '';
  }

  // Returns { steer, directSteer, throttle, brake }
  step(dt, vehicle, shiftGearCb) {
    if (!this.active) {
      return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
    }

    const steerToward = (desired) => {
      const diff = desired - vehicle.steerAngle;
      if (Math.abs(diff) < 0.015) return 0;
      return clamp(diff / 0.14, -1, 1);
    };

    // Final Park phase (runs after last segment completes, when segIndex === plan.length)
    if (this.state === 'parking') {
      if (Math.abs(vehicle.speed) > 0.05) {
        return { steer: steerToward(0), directSteer: null, throttle: 0, brake: 1 };
      }
      if (this._waitTimer > 0) {
        this._waitTimer -= dt;
        return { steer: steerToward(0), directSteer: null, throttle: 0, brake: 1 };
      }
      vehicle.signal = 'off';
      shiftGearCb('P');
      this.state = 'done';
      this.active = false;
      return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
    }

    if (this.segIndex >= this.plan.length) {
      return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
    }

    const seg = this.plan[this.segIndex];
    this.caption = seg.caption;
    const pts = seg.pts;
    const endPt = pts[pts.length - 1];

    // Sync turn signal authentically
    if (vehicle.signal !== seg.signal) {
      vehicle.signal = seg.signal;
      vehicle._signalTurnAccum = 0;
    }

    // Helper: compute Pure Pursuit desired road-wheel steer angle to current lookahead target
    const computeDesiredSteer = () => {
      // Advance cursor monotonically to closest point on current segment
      let bestDist = Infinity;
      let bestIdx = this.ptCursor;
      const maxSearch = Math.min(pts.length - 1, this.ptCursor + 12);
      for (let i = this.ptCursor; i <= maxSearch; i++) {
        const d = Math.hypot(pts[i].x - vehicle.x, pts[i].z - vehicle.z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      this.ptCursor = bestIdx;

      // Pick lookahead point along segment
      let target = endPt;
      const la = seg.lookahead || 1.6;
      for (let i = this.ptCursor; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - vehicle.x, pts[i].z - vehicle.z);
        if (d >= la) {
          target = pts[i];
          break;
        }
      }

      const loc = worldToLocal(target.x, target.z, vehicle.x, vehicle.z, vehicle.theta);
      const L2 = loc.x * loc.x + loc.z * loc.z;
      if (L2 < 1e-4) return 0;
      const kappa = (-2 * loc.x) / L2;
      return clamp(Math.atan(kappa * VEHICLE.WHEELBASE), -STEERING.MAX_ANGLE, STEERING.MAX_ANGLE);
    };

    // 1. Shift phase: stop completely, shift into segment gear
    if (this.state === 'shifting') {
      if (Math.abs(vehicle.speed) > 0.06) {
        return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
      }
      if (vehicle.gear !== seg.gear) {
        shiftGearCb(seg.gear);
      }
      if (vehicle.handbrake) {
        vehicle.handbrake = false;
      }
      if (this._waitTimer > 0) {
        this._waitTimer -= dt;
        return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
      }
      this.state = seg.preSteer ? 'presteer' : 'driving';
    }

    // 2. Pre-steer while holding foot brake (authentic parking technique for tight turns!)
    if (this.state === 'presteer') {
      const desired = computeDesiredSteer();
      const diff = desired - vehicle.steerAngle;
      if (Math.abs(diff) > 0.09) {
        return { steer: steerToward(desired), directSteer: null, throttle: 0, brake: 1 };
      }
      this.state = 'driving';
    }

    // 3. Braking phase at end of segment
    if (this.state === 'braking') {
      if (Math.abs(vehicle.speed) <= 0.05) {
        this.segIndex += 1;
        this.ptCursor = 0;
        if (this.segIndex >= this.plan.length) {
          this.state = 'parking';
          this._waitTimer = 0.25;
        } else {
          this.state = 'shifting';
          this._waitTimer = 0.35;
        }
      }
      return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
    }

    // 4. Driving phase: Pure Pursuit steering + smooth speed control
    const distToEnd = Math.hypot(endPt.x - vehicle.x, endPt.z - vehicle.z);
    const locEnd = worldToLocal(endPt.x, endPt.z, vehicle.x, vehicle.z, vehicle.theta);
    // Check if we passed the endpoint along travel direction
    const passedEnd =
      this.ptCursor >= pts.length - 2 &&
      ((seg.gear === 'D' && locEnd.z >= -0.05) || (seg.gear === 'R' && locEnd.z <= 0.05));

    if (distToEnd <= (seg.stopTol || 0.16) || passedEnd) {
      this.state = 'braking';
      return { steer: 0, directSteer: null, throttle: 0, brake: 1 };
    }

    const desired = computeDesiredSteer();
    const steerCmd = steerToward(desired);

    // Taper speed gently as we approach the end of the segment
    const approachFactor = clamp(distToEnd / 1.4, 0.32, 1.0);
    const targetSpeed = (seg.maxSpeed || 1.2) * approachFactor;
    const absV = Math.abs(vehicle.speed);

    let throttle = 0;
    let brake = 0;
    if (absV > targetSpeed + 0.12) {
      brake = clamp((absV - targetSpeed) * 0.9, 0.18, 0.85);
    } else if (absV < targetSpeed - 0.06) {
      throttle = clamp((targetSpeed - absV) * 0.85, 0.15, 0.85);
    }

    return {
      steer: steerCmd,
      directSteer: null,
      throttle,
      brake,
    };
  }
}

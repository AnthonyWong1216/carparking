import {
  VEHICLE,
  STEERING,
  DRIVE,
  SENSORS,
  WHEEL_LOCAL_POSITIONS,
  localToWorld,
  worldToLocal,
  normalizeAngle,
  clamp,
  radToDeg,
  computeAckermannAngles,
} from './config.js?v=16';
import { TRACTOR, TRAILER } from './truckConfig.js';

// Build 4 world-space OBB corners for a rectangle centered at (cx, cz), width w (local X), length l (local Z), angle theta.
export function getOBBCorners(cx, cz, w, l, angle) {
  const hw = w * 0.5;
  const hl = l * 0.5;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = hw * c;
  const dz = -hw * s;
  const lx = hl * s;
  const lz = hl * c;
  return [
    { x: cx - dx - lx, z: cz - dz - lz },
    { x: cx + dx - lx, z: cz + dz - lz },
    { x: cx + dx + lx, z: cz + dz + lz },
    { x: cx - dx + lx, z: cz - dz + lz },
  ];
}

function getAxes(corners) {
  const e0x = corners[1].x - corners[0].x;
  const e0z = corners[1].z - corners[0].z;
  const len0 = Math.hypot(e0x, e0z) || 1;
  const e1x = corners[3].x - corners[0].x;
  const e1z = corners[3].z - corners[0].z;
  const len1 = Math.hypot(e1x, e1z) || 1;
  return [
    { x: e0x / len0, z: e0z / len0 },
    { x: e1x / len1, z: e1z / len1 },
  ];
}

function project(corners, ax, az) {
  let min = corners[0].x * ax + corners[0].z * az;
  let max = min;
  for (let i = 1; i < corners.length; i++) {
    const p = corners[i].x * ax + corners[i].z * az;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

// 2D SAT test for two OBBs. Returns null or MTV { nx, nz, depth } pushing A out of B.
export function satOBB(cornersA, centerA, cornersB, centerB) {
  const axes = [...getAxes(cornersA), ...getAxes(cornersB)];
  let minOverlap = Infinity;
  let bestAxis = null;

  for (let i = 0; i < axes.length; i++) {
    const { x: ax, z: az } = axes[i];
    const pA = project(cornersA, ax, az);
    const pB = project(cornersB, ax, az);
    const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = { x: ax, z: az };
    }
  }

  // Ensure normal points from B toward A
  const dx = centerA.x - centerB.x;
  const dz = centerA.z - centerB.z;
  if (dx * bestAxis.x + dz * bestAxis.z < 0) {
    bestAxis.x = -bestAxis.x;
    bestAxis.z = -bestAxis.z;
  }
  return { nx: bestAxis.x, nz: bestAxis.z, depth: minOverlap };
}

// OBB (A) vs Circle (B) collision returning MTV pushing A out of B.
export function obbVsCircle(carCenter, carTheta, carW, carL, cx, cz, radius) {
  const local = worldToLocal(cx, cz, carCenter.x, carCenter.z, carTheta);
  const hw = carW * 0.5;
  const hl = carL * 0.5;
  const clampedX = clamp(local.x, -hw, hw);
  const clampedZ = clamp(local.z, -hl, hl);
  const dx = local.x - clampedX;
  const dz = local.z - clampedZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return null;

  let lnx = 0;
  let lnz = 0;
  let depth = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    // Vector from circle to OBB in local space
    lnx = -dx / dist;
    lnz = -dz / dist;
    depth = radius - dist;
  } else {
    // Circle center inside OBB
    const penX = hw - Math.abs(local.x);
    const penZ = hl - Math.abs(local.z);
    if (penX < penZ) {
      lnx = local.x >= 0 ? -1 : 1;
      depth = penX + radius;
    } else {
      lnz = local.z >= 0 ? -1 : 1;
      depth = penZ + radius;
    }
  }
  // Rotate normal to world space
  const c = Math.cos(carTheta);
  const s = Math.sin(carTheta);
  return {
    nx: lnx * c + lnz * s,
    nz: -lnx * s + lnz * c,
    depth,
  };
}

// Ray vs OBB distance in [0, maxRange]. Returns Infinity if no hit.
function rayVsOBB(ox, oz, dx, dz, obs, maxRange) {
  const ang = obs.angle || 0;
  const localO = worldToLocal(ox, oz, obs.x, obs.z, ang);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const ldx = dx * c - dz * s;
  const ldz = dx * s + dz * c;

  const hw = obs.w * 0.5;
  const hl = obs.l * 0.5;

  let tMin = 0;
  let tMax = maxRange;

  if (Math.abs(ldx) < 1e-6) {
    if (localO.x < -hw || localO.x > hw) return Infinity;
  } else {
    let t1 = (-hw - localO.x) / ldx;
    let t2 = (hw - localO.x) / ldx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return Infinity;
  }

  if (Math.abs(ldz) < 1e-6) {
    if (localO.z < -hl || localO.z > hl) return Infinity;
  } else {
    let t1 = (-hl - localO.z) / ldz;
    let t2 = (hl - localO.z) / ldz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return Infinity;
  }

  return tMin >= 0 && tMin <= maxRange ? tMin : Infinity;
}

// Signed/shortest distance from point (px, pz) to obstacle (OBB or circle).
function pointToObstacleDist(px, pz, obs) {
  if (obs.type === 'bollard') {
    return Math.hypot(px - obs.x, pz - obs.z) - (obs.radius || obs.w * 0.5);
  }
  const ang = obs.angle || 0;
  const local = worldToLocal(px, pz, obs.x, obs.z, ang);
  const dx = Math.max(0, Math.abs(local.x) - obs.w * 0.5);
  const dz = Math.max(0, Math.abs(local.z) - obs.l * 0.5);
  return Math.hypot(dx, dz);
}

export class VehiclePhysics {
  constructor() {
    this.reset({ x: 0, z: 0, theta: 0 });
  }

  reset(spawn, articulated = false) {
    this.x = spawn.x;
    this.z = spawn.z;
    this.theta = spawn.theta || 0;
    this.spec = articulated ? TRACTOR : VEHICLE;
    this.trailer = articulated ? { theta: spawn.trailerTheta ?? this.theta } : null;
    this.speed = 0;
    this.steerAngle = 0;
    this.steerLeft = 0;
    this.steerRight = 0;
    this.gear = 'P';
    this.handbrake = true;
    this.rpm = 820;
    this.signal = 'off'; // 'off' | 'left' | 'right'
    this._signalTurnAccum = 0;
    this.braking = false;
    this.reversing = false;
    this._creepBlend = 0;

    this.integrity = 100;
    this.collisions = 0;
    this.collisionCooldown = 0;
    this.jolt = { x: 0, y: 0, roll: 0 };

    this.sensors = {
      zones: new Array(8).fill(SENSORS.MAX_RANGE),
      frontMin: SENSORS.MAX_RANGE,
      rearMin: SENSORS.MAX_RANGE,
    };
  }

  setGear(nextGear) {
    if (nextGear === this.gear) return { ok: true };
    if (!['P', 'R', 'N', 'D'].includes(nextGear)) return { ok: false };

    const absV = Math.abs(this.speed);
    const needsStop =
      nextGear === 'P' ||
      (this.gear === 'D' && nextGear === 'R') ||
      (this.gear === 'R' && nextGear === 'D');

    if (needsStop && absV > DRIVE.SHIFT_MAX_SPEED) {
      return { ok: false, reason: 'Slow down below 3 km/h before shifting' };
    }

    this.gear = nextGear;
    if (nextGear === 'P') {
      this.speed = 0;
      this.handbrake = true;
    } else if (nextGear === 'D' || nextGear === 'R') {
      // Auto-release parking brake when user actively shifts into drive/reverse? Keep explicit?
      // Better UX: release handbrake automatically only if transitioning out of P
      if (this.handbrake && absV < 0.05) {
        this.handbrake = false;
      }
      if (absV < 0.05) {
        this._creepBlend = 0;
      }
    }
    this.reversing = this.gear === 'R';
    return { ok: true };
  }

  getCenterWorld() {
    return localToWorld(this.x, this.z, this.theta, 0, this.spec.CENTER_Z);
  }

  getWheelPositionsWorld() {
    return WHEEL_LOCAL_POSITIONS.map((w) => ({
      id: w.id,
      ...localToWorld(this.x, this.z, this.theta, w.lx, w.lz),
    }));
  }

  getCarCorners() {
    const center = this.getCenterWorld();
    return {
      center,
      corners: getOBBCorners(center.x, center.z, this.spec.WIDTH, this.spec.LENGTH, this.theta),
    };
  }

  getTrailerCorners() {
    const { theta } = this.trailer;
    const center = localToWorld(this.x, this.z, theta, 0, TRAILER.CENTER_Z);
    return { center, corners: getOBBCorners(center.x, center.z, TRAILER.WIDTH, TRAILER.LENGTH, theta) };
  }

  getSensorPose(index) {
    const sp = SENSORS.POINTS[index];
    if (!this.trailer) return { ...sp, theta: this.theta };
    const rear = sp.group === 'rear';
    return {
      ...sp, lx: sp.lx * (rear ? TRAILER.WIDTH : TRACTOR.WIDTH) / VEHICLE.WIDTH,
      lz: rear ? TRAILER.REAR_Z : TRACTOR.FRONT_Z,
      theta: rear ? this.trailer.theta : this.theta,
    };
  }

  step(dt, input, obstacles) {
    const events = [];
    if (this.collisionCooldown > 0) this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);

    // Handbrake override from input
    if (typeof input.handbrake === 'boolean') {
      this.handbrake = input.handbrake;
    }

    // 1. Steering (direct drag, preset target, keyboard rate, or hold / self-centering)
    if (input.directSteer !== null && input.directSteer !== undefined) {
      const target = clamp(input.directSteer, -1, 1) * STEERING.MAX_ANGLE;
      const diff = target - this.steerAngle;
      const maxDelta = STEERING.DIRECT_RATE * dt;
      this.steerAngle += clamp(diff, -maxDelta, maxDelta);
    } else if (Math.abs(input.steer) > 0.01) {
      this.steerAngle = clamp(
        this.steerAngle + input.steer * STEERING.RATE * dt,
        -STEERING.MAX_ANGLE,
        STEERING.MAX_ANGLE
      );
    } else if (input.steerTarget !== null && input.steerTarget !== undefined) {
      const target = clamp(input.steerTarget, -1, 1) * STEERING.MAX_ANGLE;
      const diff = target - this.steerAngle;
      const maxDelta = STEERING.RATE * 1.45 * dt;
      this.steerAngle += clamp(diff, -maxDelta, maxDelta);
    } else if (!input.steerHold) {
      const speedFactor = clamp(Math.abs(this.speed) / 2.2, 0, 1);
      const returnRate = STEERING.CENTER_RATE_IDLE + speedFactor * STEERING.CENTER_RATE_MOVING;
      if (Math.abs(this.steerAngle) <= returnRate * dt) {
        this.steerAngle = 0;
      } else {
        this.steerAngle -= Math.sign(this.steerAngle) * returnRate * dt;
      }
    }

    const ack = computeAckermannAngles(this.steerAngle, this.spec);
    this.steerLeft = ack.left;
    this.steerRight = ack.right;

    // 2. Longitudinal automatic transmission physics with idle creep
    const throttle = clamp(input.throttle || 0, 0, 1);
    const brake = clamp(input.brake || 0, 0, 1);
    this.braking = brake > 0.05 || this.handbrake;

    let targetRpm = 800;

    if (this.gear === 'P') {
      this.speed = 0;
      targetRpm = 800 + throttle * 2600;
    } else if (this.gear === 'N') {
      this._applyDecel(DRIVE.ROLLING_DRAG + brake * DRIVE.BRAKE_DECEL + (this.handbrake ? DRIVE.HANDBRAKE_DECEL : 0), dt);
      targetRpm = 800 + throttle * 3000;
    } else if (this.gear === 'D') {
      if (this.handbrake) {
        this._creepBlend = 0;
        this._applyDecel(DRIVE.HANDBRAKE_DECEL, dt);
        targetRpm = 820 + throttle * 900;
      } else if (brake > 0.05) {
        this._creepBlend = 0;
        this._applyDecel(DRIVE.BRAKE_DECEL * brake + DRIVE.ROLLING_DRAG, dt);
        targetRpm = 780;
      } else if (throttle > 0.05) {
        this._creepBlend = 1;
        if (this.speed < 0) {
          this._applyDecel(DRIVE.BRAKE_DECEL * 0.85, dt);
        } else {
          this.speed = Math.min(DRIVE.MAX_SPEED_D, this.speed + DRIVE.ACCEL_D * throttle * dt);
        }
        targetRpm = 1050 + (Math.abs(this.speed) / DRIVE.MAX_SPEED_D) * 2800 + throttle * 750;
      } else {
        // Gentle ease-in automatic transmission creep forward (no sudden lunge after releasing brake)
        if (this.speed < DRIVE.CREEP_D) {
          this._creepBlend = Math.min(1, this._creepBlend + dt / DRIVE.CREEP_RAMP_SEC);
          const creepEase = this._creepBlend * this._creepBlend;
          this.speed = Math.min(DRIVE.CREEP_D, this.speed + DRIVE.CREEP_ACCEL * creepEase * dt);
        } else {
          this._creepBlend = 1;
          this.speed = Math.max(DRIVE.CREEP_D, this.speed - DRIVE.ROLLING_DRAG * 1.15 * dt);
        }
        targetRpm = 860 + (Math.abs(this.speed) / DRIVE.MAX_SPEED_D) * 800;
      }
    } else if (this.gear === 'R') {
      if (this.handbrake) {
        this._creepBlend = 0;
        this._applyDecel(DRIVE.HANDBRAKE_DECEL, dt);
        targetRpm = 820 + throttle * 850;
      } else if (brake > 0.05) {
        this._creepBlend = 0;
        this._applyDecel(DRIVE.BRAKE_DECEL * brake + DRIVE.ROLLING_DRAG, dt);
        targetRpm = 780;
      } else if (throttle > 0.05) {
        this._creepBlend = 1;
        if (this.speed > 0) {
          this._applyDecel(DRIVE.BRAKE_DECEL * 0.85, dt);
        } else {
          this.speed = Math.max(DRIVE.MAX_SPEED_R, this.speed - DRIVE.ACCEL_R * throttle * dt);
        }
        targetRpm = 1050 + (Math.abs(this.speed) / Math.abs(DRIVE.MAX_SPEED_R)) * 2200 + throttle * 650;
      } else {
        // Gentle ease-in automatic transmission creep backward (no sudden lunge after releasing brake)
        if (this.speed > DRIVE.CREEP_R) {
          this._creepBlend = Math.min(1, this._creepBlend + dt / DRIVE.CREEP_RAMP_SEC);
          const creepEase = this._creepBlend * this._creepBlend;
          this.speed = Math.max(DRIVE.CREEP_R, this.speed - DRIVE.CREEP_ACCEL * 0.9 * creepEase * dt);
        } else {
          this._creepBlend = 1;
          this.speed = Math.min(DRIVE.CREEP_R, this.speed + DRIVE.ROLLING_DRAG * 1.15 * dt);
        }
        targetRpm = 850 + (Math.abs(this.speed) / Math.abs(DRIVE.MAX_SPEED_R)) * 650;
      }
    }

    // Smooth RPM needle
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 7.5);

    // 3. Kinematic Ackermann bicycle integration around rear axle
    const prevTheta = this.theta;
    const prevX = this.x, prevZ = this.z, prevTrailer = this.trailer?.theta;
    const restoreRig = () => {
      this.x = prevX;
      this.z = prevZ;
      this.theta = prevTheta;
      this.trailer.theta = prevTrailer;
    };
    if (this.trailer) this.speed = clamp(this.speed, -1.05, 2.35);
    const ds = this.speed * dt;
    if (Math.abs(ds) > 1e-6) {
      const kappa = Math.tan(this.steerAngle) / this.spec.WHEELBASE;
      const dTheta = ds * kappa;
      const midTheta = this.theta + dTheta * 0.5;
      this.x += -Math.sin(midTheta) * ds;
      this.z += -Math.cos(midTheta) * ds;
      this.theta = normalizeAngle(this.theta + dTheta);
      if (this.trailer) {
        // The trailer axle rolls along its own heading. Signed hitch travel
        // straightens the trailer going forward and amplifies the angle in reverse.
        this.trailer.theta = normalizeAngle(prevTrailer + ds * Math.sin(midTheta - prevTrailer) / TRAILER.AXLE_Z);
        if (Math.abs(normalizeAngle(this.theta - this.trailer.theta)) > TRAILER.MAX_ARTICULATION) {
          restoreRig();
          if (this.speed < -0.08 && this.collisionCooldown <= 0) {
            this.collisionCooldown = 0.6;
            events.push({ type: 'jackknife' });
          }
          this.speed = 0;
        }
      }
    }

    // Auto-cancel turn signal after completing a significant turn and straightening
    if (this.signal !== 'off' && Math.abs(this.speed) > 0.35) {
      const dHeading = normalizeAngle(this.theta - prevTheta);
      if ((this.signal === 'left' && dHeading > 0) || (this.signal === 'right' && dHeading < 0)) {
        this._signalTurnAccum += Math.abs(dHeading);
      }
      if (this._signalTurnAccum > 0.72 && Math.abs(this.steerAngle) < 0.14) {
        this.signal = 'off';
        this._signalTurnAccum = 0;
      }
    }

    // 4. SAT Collision resolution with gentle bounce & cooldown-gated damage
    const fwdX = -Math.sin(this.theta);
    const fwdZ = -Math.cos(this.theta);

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.nonSolid) continue;

      const hitBody = ({ center, corners }, theta, spec) => obs.type === 'bollard'
        ? obbVsCircle(center, theta, spec.WIDTH, spec.LENGTH, obs.x, obs.z, obs.radius || obs.w * 0.5)
        : satOBB(corners, center, getOBBCorners(obs.x, obs.z, obs.w, obs.l, obs.angle || 0), obs);
      const hit = hitBody(this.getCarCorners(), this.theta, this.spec) ||
        (this.trailer && hitBody(this.getTrailerCorners(), this.trailer.theta, TRAILER));

      if (hit) {
        // Push out completely so car never gets stuck inside geometry
        if (this.trailer) {
          restoreRig();
        } else {
          const push = hit.depth + 0.004;
          this.x += hit.nx * push;
          this.z += hit.nz * push;
        }

        const vx = fwdX * this.speed;
        const vz = fwdZ * this.speed;
        const vDotN = vx * hit.nx + vz * hit.nz;
        const impactSpeed = Math.abs(vDotN);

        if (this.trailer) {
          this.speed = 0;
        } else if (vDotN < 0) {
          // Gentle bounce + scrape damping along obstacle surface
          const restitution = obs.type === 'curb' ? 0.18 : 0.28;
          const newSpeed = -this.speed * restitution;
          this.speed = Math.abs(newSpeed) < 0.06 ? 0 : clamp(newSpeed, -1.5, 1.5);
        } else {
          // Grazing contact
          this.speed *= 0.85;
        }

        const isCurb = obs.type === 'curb';
        if (this.collisionCooldown <= 0 && (impactSpeed > 0.18 || hit.depth > 0.025)) {
          this.collisionCooldown = 0.55;
          const rawDmg = isCurb
            ? clamp(2 + impactSpeed * 2.5, 2, 8)
            : clamp(6 + impactSpeed * 6.5, 5, 26);
          this.integrity = Math.max(0, this.integrity - Math.round(rawDmg));
          this.collisions += 1;

          const intensity = clamp(impactSpeed / 3.0, 0.25, 1.0);
          // Camera impulse
          this.jolt.x += (Math.random() - 0.5) * 0.06 * intensity;
          this.jolt.y -= 0.045 * intensity;
          this.jolt.roll += (Math.random() - 0.5) * 0.03 * intensity;

          events.push({
            type: 'collision',
            obstacleType: obs.type,
            isCurb,
            intensity,
            damage: Math.round(rawDmg),
            integrity: this.integrity,
          });
        }
      }
    }

    // Decay camera collision jolt
    const joltDecay = Math.exp(-12 * dt);
    this.jolt.x *= joltDecay;
    this.jolt.y *= joltDecay;
    this.jolt.roll *= joltDecay;

    // 5. Update 8-zone ultrasonic parking sensors
    this._updateSensors(obstacles);

    return events;
  }

  _applyDecel(decel, dt) {
    if (Math.abs(this.speed) <= decel * dt) {
      this.speed = 0;
    } else {
      this.speed -= Math.sign(this.speed) * decel * dt;
    }
  }

  _updateSensors(obstacles) {
    let frontMin = SENSORS.MAX_RANGE;
    let rearMin = SENSORS.MAX_RANGE;

    for (let i = 0; i < SENSORS.POINTS.length; i++) {
      const sp = this.getSensorPose(i);
      const c = Math.cos(sp.theta);
      const s = Math.sin(sp.theta);
      const ox = this.x + sp.lx * c + sp.lz * s;
      const oz = this.z - sp.lx * s + sp.lz * c;

      // Cast 3 fanned rays per sensor to emulate realistic ultrasonic cone
      let best = SENSORS.MAX_RANGE;
      const baseDx = sp.nx * c + sp.nz * s;
      const baseDz = -sp.nx * s + sp.nz * c;
      const coneAngles = [-0.28, 0, 0.28];

      for (let j = 0; j < obstacles.length; j++) {
        const obs = obstacles[j];
        if (obs.nonSolid) continue;

        // Direct proximity check for very close sideways obstacles
        const pd = pointToObstacleDist(ox, oz, obs);
        if (pd < best) {
          // Only weight proximity strongly if obstacle is within front/rear hemisphere
          const dirX = obs.x - ox;
          const dirZ = obs.z - oz;
          if (obs.type === 'wall' || obs.type === 'curb' || dirX * baseDx + dirZ * baseDz > -0.6) {
            best = Math.max(0, pd);
          }
        }

        if (obs.type === 'bollard') continue;

        for (let k = 0; k < coneAngles.length; k++) {
          const a = coneAngles[k];
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const rdx = baseDx * ca + baseDz * sa;
          const rdz = -baseDx * sa + baseDz * ca;
          const hit = rayVsOBB(ox, oz, rdx, rdz, obs, best);
          if (hit < best) best = hit;
        }
      }

      this.sensors.zones[i] = best;
      if (sp.group === 'front' && best < frontMin) frontMin = best;
      if (sp.group === 'rear' && best < rearMin) rearMin = best;
    }

    this.sensors.frontMin = frontMin;
    this.sensors.rearMin = rearMin;
  }
}

export function evaluateParking(vehicle, target) {
  const trailer = vehicle.trailer;
  const points = trailer
    ? [...vehicle.getCarCorners().corners, ...vehicle.getTrailerCorners().corners]
    : vehicle.getWheelPositionsWorld();
  const hw = target.width * 0.5;
  const hl = target.length * 0.5;
  const margin = 0.04; // slight visual line tolerance

  const wheelStates = points.map((w) => {
    const local = worldToLocal(w.x, w.z, target.x, target.z, target.heading);
    return Math.abs(local.x) <= hw + margin && Math.abs(local.z) <= hl + margin;
  });

  const wheelsIn = wheelStates.every(Boolean);

  let angleDiff = Math.abs(normalizeAngle(vehicle.theta - target.heading));
  if (target.direction !== 'strict') {
    const opp = Math.abs(normalizeAngle(vehicle.theta - (target.heading + Math.PI)));
    angleDiff = Math.min(angleDiff, opp);
  }
  if (trailer) {
    angleDiff = Math.max(angleDiff, Math.abs(normalizeAngle(trailer.theta - target.heading)),
      Math.abs(normalizeAngle(vehicle.theta - trailer.theta)));
  }
  const angleErrorDeg = radToDeg(angleDiff);
  const angleOk = angleErrorDeg <= (trailer ? target.angleTolDeg : Math.max(target.angleTolDeg, 12));
  const stopped = Math.abs(vehicle.speed) < DRIVE.STOP_SPEED_EPS;
  const inPark = vehicle.gear === 'P';

  const allReadyToPark = wheelsIn && angleOk && stopped;
  const won = allReadyToPark && inPark;

  return {
    wheelsIn,
    wheelStates,
    angleOk,
    angleErrorDeg,
    stopped,
    inPark,
    allReadyToPark,
    won,
  };
}

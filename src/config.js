// Shared constants and coordinate utilities for ApexPark.
// Coordinate system: Three.js right-handed Y-up.
// theta = 0 faces -Z. Positive theta rotates counter-clockwise viewed from above (turns LEFT).
// Local frame has rear-axle center at (0, 0), front bumper at -Z, right side at +X.

export const VEHICLE = {
  LENGTH: 4.40,
  WIDTH: 1.82,
  HALF_WIDTH: 0.91,
  WHEELBASE: 2.68,
  TRACK: 1.54,
  HALF_TRACK: 0.77,
  REAR_OVERHANG: 0.82,
  FRONT_OVERHANG: 0.90,
  FRONT_Z: -3.58,      // -(WHEELBASE + FRONT_OVERHANG)
  REAR_Z: 0.82,        // +REAR_OVERHANG
  FRONT_AXLE_Z: -2.68,
  REAR_AXLE_Z: 0.0,
  CENTER_Z: -1.38,     // (REAR_Z + FRONT_Z) / 2
  WHEEL_RADIUS: 0.32,
  WHEEL_WIDTH: 0.22,
  HEIGHT: 1.48,
};

export const STEERING = {
  MAX_ANGLE: 0.628,          // ~36 deg max inner/avg road wheel angle
  WHEEL_RATIO: 12.5,         // steering wheel lock-to-lock ~ +/- 450 deg
  RATE: 0.62,                // rad/s key steering speed (~1.0s center-to-lock)
  DIRECT_RATE: 1.8,          // rad/s max follow rate when dragging touch wheel
  CENTER_RATE_IDLE: 0.16,    // gentle natural return when stationary
  CENTER_RATE_MOVING: 0.72,  // calm speed-assisted self-centering
};

export const DRIVE = {
  CREEP_D: 0.68,             // m/s (~2.4 km/h) very gentle idle creep in D (0.8x)
  CREEP_R: -0.52,            // m/s (~1.9 km/h) very gentle idle creep in R (0.8x)
  MAX_SPEED_D: 2.72,         // m/s (~9.8 km/h) (0.8x)
  MAX_SPEED_R: -1.36,        // m/s (~4.9 km/h) (0.8x)
  ACCEL_D: 1.08,             // m/s^2 gentle throttle accel (0.8x)
  ACCEL_R: 0.80,             // m/s^2 gentle reverse throttle accel (0.8x)
  BRAKE_DECEL: 6.8,          // m/s^2 foot brake
  HANDBRAKE_DECEL: 10.5,     // m/s^2 handbrake
  ROLLING_DRAG: 0.95,        // m/s^2 neutral/off-throttle coast drag
  CREEP_ACCEL: 0.38,         // m/s^2 silky torque-converter creep ramp after releasing brake
  CREEP_RAMP_SEC: 1.25,      // seconds to ease-in creep after brake/handbrake release
  SHIFT_MAX_SPEED: 0.85,     // m/s max speed allowed for P or D<->R shift
  STOP_SPEED_EPS: 0.08,      // m/s considered stopped
};

export const SENSORS = {
  MAX_RANGE: 2.5,
  // Sensor origin points in vehicle local space (lx, lz) and outward normal (nx, nz)
  POINTS: [
    { id: 'FL',  group: 'front', lx: -0.78, lz: -3.50, nx: -0.45, nz: -0.89 },
    { id: 'FLC', group: 'front', lx: -0.32, lz: -3.58, nx: -0.10, nz: -0.99 },
    { id: 'FRC', group: 'front', lx:  0.32, lz: -3.58, nx:  0.10, nz: -0.99 },
    { id: 'FR',  group: 'front', lx:  0.78, lz: -3.50, nx:  0.45, nz: -0.89 },
    { id: 'RL',  group: 'rear',  lx: -0.78, lz:  0.74, nx: -0.45, nz:  0.89 },
    { id: 'RLC', group: 'rear',  lx: -0.32, lz:  0.82, nx: -0.10, nz:  0.99 },
    { id: 'RRC', group: 'rear',  lx:  0.32, lz:  0.82, nx:  0.10, nz:  0.99 },
    { id: 'RR',  group: 'rear',  lx:  0.78, lz:  0.74, nx:  0.45, nz:  0.89 },
  ],
};

// Transform local (lx, lz) on vehicle at rear axle (x, z) with heading theta to world (wx, wz).
export function localToWorld(x, z, theta, lx, lz) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: x + lx * c + lz * s,
    z: z - lx * s + lz * c,
  };
}

// Transform world (wx, wz) into local frame centered at (ox, oz) with heading theta.
export function worldToLocal(wx, wz, ox, oz, theta) {
  const dx = wx - ox;
  const dz = wz - oz;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: dx * c - dz * s,
    z: dx * s + dz * c,
  };
}

export function normalizeAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function degToRad(d) {
  return (d * Math.PI) / 180;
}

export function radToDeg(r) {
  return (r * 180) / Math.PI;
}

// Compute Ackermann individual left and right front wheel angles for a center-equivalent steerAngle.
// Positive steerAngle = turning LEFT (left wheel is inner and steers sharper).
export function computeAckermannAngles(steerAngle, vehicle = VEHICLE) {
  if (Math.abs(steerAngle) < 1e-4) {
    return { left: 0, right: 0 };
  }
  const L = vehicle.WHEELBASE;
  const W = vehicle.TRACK;
  const tanS = Math.tan(steerAngle);
  const R = L / tanS; // signed turning radius to rear-axle center (+ left, - right)
  const left = Math.atan(L / (R - W * 0.5));
  const right = Math.atan(L / (R + W * 0.5));
  return { left, right };
}

// Return 4 wheel contact positions in local space: [FL, FR, RL, RR]
export const WHEEL_LOCAL_POSITIONS = [
  { id: 'FL', lx: -VEHICLE.HALF_TRACK, lz: VEHICLE.FRONT_AXLE_Z },
  { id: 'FR', lx:  VEHICLE.HALF_TRACK, lz: VEHICLE.FRONT_AXLE_Z },
  { id: 'RL', lx: -VEHICLE.HALF_TRACK, lz: VEHICLE.REAR_AXLE_Z },
  { id: 'RR', lx:  VEHICLE.HALF_TRACK, lz: VEHICLE.REAR_AXLE_Z },
];

export const STORAGE_KEY = 'parksim_progress_v1';

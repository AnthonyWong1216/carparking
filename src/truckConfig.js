// Metres; the tractor's rear axle is also the fifth-wheel pivot.
export const TRACTOR = {
  WIDTH: 2.46, HALF_WIDTH: 1.23, WHEELBASE: 3.8, TRACK: 2.0,
  FRONT_Z: -4.85, REAR_Z: 1.0, FRONT_AXLE_Z: -3.8, REAR_AXLE_Z: 0,
  CENTER_Z: -1.925, LENGTH: 5.85, HALF_TRACK: 1.0,
};

// The trailer's local origin is its kingpin, not its axle.
export const TRAILER = {
  WIDTH: 2.55, FRONT_Z: -1.25, REAR_Z: 8.25, CENTER_Z: 3.5,
  LENGTH: 9.5, AXLE_Z: 6.4, MAX_ARTICULATION: Math.PI / 3,
};

export const RIG_CENTER_Z = (TRACTOR.FRONT_Z + TRAILER.REAR_Z) * 0.5;
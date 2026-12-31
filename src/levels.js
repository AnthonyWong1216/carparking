// 6 progressive, mathematically verified parking scenarios.
// All obstacles share local convention: center (x, z), width w (local X), length l (local Z), angle (Y rotation).
// Spawn (x, z, theta) specifies REAR AXLE position and heading (theta = 0 faces -Z; -PI/2 faces +X; +PI/2 faces -X).

const CAR_COLORS = {
  white: '#e5e7eb',
  silver: '#9ca3af',
  slate: '#475569',
  navy: '#1e3a5f',
  blue: '#2563eb',
  red: '#b91c1c',
  taxiRed: '#c81e1e',
  green: '#1f6f54',
  charcoal: '#272c35',
  beige: '#c4b89f',
};

export const LEVELS = [
  {
    id: 1,
    name: 'Plaza Forward Bay',
    subtitle: '90° Forward Parking',
    difficulty: 'Easy',
    theme: 'outdoor',
    parTime: 45,
    hint: 'Drive forward along the aisle, swing left into the bay, straighten up, and shift to P.',
    spawn: { x: -5.2, z: 1.5, theta: -Math.PI / 2 },
    target: {
      x: 0,
      z: -5.5,
      width: 2.68,
      length: 5.25,
      heading: 0,
      angleTolDeg: 12,
      direction: 'any',
      label: 'A-04',
    },
    bounds: { minX: -14, maxX: 14, minZ: -10.5, maxZ: 7.5 },
    markings: [
      { type: 'bay', x: -5.4, z: -5.5, w: 2.68, l: 5.25, angle: 0 },
      { type: 'bay', x: -2.7, z: -5.5, w: 2.68, l: 5.25, angle: 0 },
      { type: 'bay', x: 2.7, z: -5.5, w: 2.68, l: 5.25, angle: 0 },
      { type: 'bay', x: 5.4, z: -5.5, w: 2.68, l: 5.25, angle: 0 },
      { type: 'label', x: 0, z: -1.6, text: 'FORWARD', sub: 'A-04', angle: 0 },
      { type: 'lane_dash', x1: -12, z1: 1.5, x2: 12, z2: 1.5 },
    ],
    obstacles: [
      // Flanking parked cars
      { type: 'car', x: -5.4, z: -5.5, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.silver },
      { type: 'car', x: -2.7, z: -5.5, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.navy },
      { type: 'car', x: 2.7, z: -5.5, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.white },
      { type: 'car', x: 5.4, z: -5.5, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.charcoal },
      // Far wheel stops & curbs
      { type: 'curb', x: 0, z: -8.55, w: 16.5, l: 0.45, angle: 0, height: 0.16 },
      { type: 'curb', x: 0, z: 5.8, w: 24.0, l: 0.45, angle: 0, height: 0.16 },
      // Outer fences / walls
      { type: 'wall', x: 0, z: -10.5, w: 28, l: 0.6, angle: 0, height: 1.2 },
      { type: 'wall', x: 0, z: 7.5, w: 28, l: 0.6, angle: 0, height: 1.2 },
      { type: 'wall', x: -14, z: -1.5, w: 0.6, l: 18, angle: 0, height: 1.2 },
      { type: 'wall', x: 14, z: -1.5, w: 0.6, l: 18, angle: 0, height: 1.2 },
      // Far parked cars for depth
      { type: 'car', x: -4.0, z: 5.0, w: 1.82, l: 4.40, angle: Math.PI / 2, color: CAR_COLORS.red, nonSolid: false },
      { type: 'car', x: 5.0, z: 5.0, w: 1.82, l: 4.40, angle: Math.PI / 2, color: CAR_COLORS.beige, nonSolid: false },
    ],
    signs: [
      { x: 0, z: -9.8, angle: 0, title: 'LOT A · 廣場', subtitle: 'FORWARD IN · A-04', bg: '#0f172a', accent: '#38bdf8' },
    ],
  },

  {
    id: 2,
    name: 'Deck Reverse Bay',
    subtitle: '90° Reverse Parking',
    difficulty: 'Normal',
    theme: 'garage',
    parTime: 55,
    hint: 'Pull slightly ahead, angle your tail toward bay B-12, shift to R, and use wing mirrors + backup cam.',
    spawn: { x: -3.2, z: 0.35, theta: -Math.PI / 2 },
    target: {
      x: 0,
      z: -5.5,
      width: 2.58,
      length: 5.15,
      heading: Math.PI, // facing +Z (reversed in)
      angleTolDeg: 10,
      direction: 'any',
      label: 'B-12',
    },
    bounds: { minX: -12.5, maxX: 12.5, minZ: -9.2, maxZ: 4.5 },
    markings: [
      { type: 'bay', x: -5.24, z: -5.5, w: 2.58, l: 5.15, angle: 0 },
      { type: 'bay', x: -2.62, z: -5.5, w: 2.58, l: 5.15, angle: 0 },
      { type: 'bay', x: 2.62, z: -5.5, w: 2.58, l: 5.15, angle: 0 },
      { type: 'bay', x: 5.24, z: -5.5, w: 2.58, l: 5.15, angle: 0 },
      { type: 'label', x: 0, z: -1.65, text: 'REVERSE', sub: 'B-12', angle: 0 },
      { type: 'lane_dash', x1: -10.5, z1: 0.45, x2: 10.5, z2: 0.45 },
    ],
    obstacles: [
      { type: 'car', x: -5.24, z: -5.5, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.slate },
      { type: 'car', x: -2.62, z: -5.5, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.white },
      { type: 'car', x: 2.62, z: -5.5, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.blue },
      { type: 'car', x: 5.24, z: -5.5, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.silver },
      // Rear wheel stop behind bay edge (-8.075)
      { type: 'curb', x: 0, z: -8.35, w: 16.0, l: 0.35, angle: 0, height: 0.16 },
      // Garage walls
      { type: 'wall', x: 0, z: -9.2, w: 25.0, l: 0.6, angle: 0, height: 3.4 },
      { type: 'wall', x: 0, z: 4.15, w: 25.0, l: 0.6, angle: 0, height: 3.4 },
      { type: 'wall', x: -12.5, z: -2.5, w: 0.6, l: 14.0, angle: 0, height: 3.4 },
      { type: 'wall', x: 12.5, z: -2.5, w: 0.6, l: 14.0, angle: 0, height: 3.4 },
    ],
    signs: [
      { x: 0, z: -8.78, angle: 0, title: '只准倒車', subtitle: 'REVERSE IN · B-12', bg: '#1e293b', accent: '#f59e0b' },
      { x: 7.5, z: -8.78, angle: 0, title: '出口 EXIT →', subtitle: 'DECK B', bg: '#064e3b', accent: '#34d399' },
    ],
  },

  {
    id: 3,
    name: 'Echelon 45° Bay',
    subtitle: 'Angled Street-Side Bay',
    difficulty: 'Normal',
    theme: 'outdoor',
    parTime: 50,
    hint: 'Follow the one-way lane, turn smoothly 45° left into bay C-07, and keep parallel with the white lines.',
    spawn: { x: -7.5, z: 0.85, theta: -Math.PI / 2 },
    target: {
      x: 1.6,
      z: -5.2,
      width: 2.62,
      length: 5.25,
      heading: -Math.PI / 4, // angled forward-left (+X, -Z)
      angleTolDeg: 10,
      direction: 'any',
      label: 'C-07',
    },
    bounds: { minX: -14, maxX: 15, minZ: -10.5, maxZ: 6.0 },
    markings: [
      { type: 'bay', x: -5.90, z: -5.2, w: 2.62, l: 5.25, angle: -Math.PI / 4 },
      { type: 'bay', x: -2.15, z: -5.2, w: 2.62, l: 5.25, angle: -Math.PI / 4 },
      { type: 'bay', x: 5.35, z: -5.2, w: 2.62, l: 5.25, angle: -Math.PI / 4 },
      { type: 'bay', x: 9.10, z: -5.2, w: 2.62, l: 5.25, angle: -Math.PI / 4 },
      { type: 'label', x: -1.4, z: -1.6, text: '45°', sub: 'C-07', angle: -Math.PI / 4 },
      { type: 'lane_dash', x1: -12, z1: 0.85, x2: 13, z2: 0.85 },
    ],
    obstacles: [
      { type: 'car', x: -5.90, z: -5.2, w: 1.82, l: 4.40, angle: -Math.PI / 4, color: CAR_COLORS.white },
      { type: 'car', x: -2.15, z: -5.2, w: 1.82, l: 4.40, angle: -Math.PI / 4, color: CAR_COLORS.green },
      { type: 'car', x: 5.35, z: -5.2, w: 1.82, l: 4.40, angle: -Math.PI / 4, color: CAR_COLORS.red },
      { type: 'car', x: 9.10, z: -5.2, w: 1.82, l: 4.40, angle: -Math.PI / 4, color: CAR_COLORS.silver },
      // Curb behind angled bays
      { type: 'curb', x: 0.5, z: -8.6, w: 26, l: 0.5, angle: 0, height: 0.16 },
      { type: 'curb', x: 0.5, z: 3.9, w: 26, l: 0.5, angle: 0, height: 0.16 },
      // Perimeter walls
      { type: 'wall', x: 0.5, z: -10.5, w: 29, l: 0.6, angle: 0, height: 1.2 },
      { type: 'wall', x: 0.5, z: 6.0, w: 29, l: 0.6, angle: 0, height: 1.2 },
      { type: 'wall', x: -14, z: -2.25, w: 0.6, l: 17, angle: 0, height: 1.2 },
      { type: 'wall', x: 15, z: -2.25, w: 0.6, l: 17, angle: 0, height: 1.2 },
    ],
    signs: [
      { x: 1.6, z: -9.8, angle: 0, title: '45° ECHELON', subtitle: 'ONE WAY → C-07', bg: '#0f172a', accent: '#22c55e' },
    ],
  },

  {
    id: 4,
    name: 'Parallel Left Curb',
    subtitle: 'Street-Side Curb Park',
    difficulty: 'Tricky',
    theme: 'outdoor',
    parTime: 75,
    hint: 'Shift to R beside the lead car, steer left into the left curb gap, then counter-steer right to tuck the nose in.',
    spawn: { x: -0.25, z: -10.4, theta: 0 },
    target: {
      x: -2.82,
      z: -6.0,
      width: 2.38,
      length: 6.30,
      heading: 0, // facing -Z along left curb
      angleTolDeg: 8,
      direction: 'any',
      label: 'CURB',
    },
    bounds: { minX: -5.2, maxX: 4.5, minZ: -18.5, maxZ: 5.5 },
    markings: [
      { type: 'bay', x: -2.82, z: -11.65, w: 2.38, l: 4.9, angle: 0 },
      { type: 'bay', x: -2.82, z: -0.35, w: 2.38, l: 4.9, angle: 0 },
      { type: 'label', x: -2.82, z: -6.0, text: 'PARALLEL', sub: 'LEFT', angle: 0 },
      { type: 'lane_dash', x1: -1.1, z1: -17, x2: -1.1, z2: 4 },
    ],
    obstacles: [
      // Lead parked car (front of gap) and rear parked car (back of gap)
      { type: 'car', x: -2.82, z: -11.65, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.blue },
      { type: 'car', x: -2.82, z: -0.35, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.charcoal },
      // Far parked cars down the street for realism
      { type: 'car', x: -2.82, z: -17.0, w: 1.82, l: 4.40, angle: 0, color: CAR_COLORS.white },
      // Left curb along x = -4.35 (inner edge -4.10)
      { type: 'curb', x: -4.35, z: -6.5, w: 0.5, l: 24.0, angle: 0, height: 0.18 },
      // Opposite side curb
      { type: 'curb', x: 3.15, z: -6.5, w: 0.5, l: 24.0, angle: 0, height: 0.18 },
      // Bollards along far sidewalk
      { type: 'bollard', x: -4.75, z: -9.5, w: 0.24, l: 0.24, radius: 0.12, height: 0.85 },
      { type: 'bollard', x: -4.75, z: -2.6, w: 0.24, l: 0.24, radius: 0.12, height: 0.85 },
      // Street perimeter walls
      { type: 'wall', x: -5.2, z: -6.5, w: 0.5, l: 25.0, angle: 0, height: 1.6 },
      { type: 'wall', x: 4.2, z: -6.5, w: 0.5, l: 25.0, angle: 0, height: 1.6 },
      { type: 'wall', x: -0.5, z: -19.2, w: 10.0, l: 0.5, angle: 0, height: 1.6 },
      { type: 'wall', x: -0.5, z: 5.5, w: 10.0, l: 0.5, angle: 0, height: 1.6 },
    ],
    signs: [
      { x: -4.85, z: -6.0, angle: -Math.PI / 2, title: '路邊泊車', subtitle: 'PARALLEL PARK', bg: '#1e293b', accent: '#38bdf8' },
    ],
  },

  {
    id: 5,
    name: 'Basement Pillar Bay',
    subtitle: 'Underground Column Squeeze',
    difficulty: 'Hard',
    theme: 'garage',
    parTime: 75,
    hint: 'Watch the yellow/black structural pillars tightly framing the mouth of bay G-03. Keep it slow and use shoulder checks.',
    spawn: { x: -4.3, z: 0.25, theta: -Math.PI / 2 },
    target: {
      x: 0,
      z: -5.5,
      width: 2.48,
      length: 5.12,
      heading: Math.PI, // reverse in
      angleTolDeg: 9,
      direction: 'any',
      label: 'G-03',
    },
    bounds: { minX: -11.5, maxX: 11.5, minZ: -9.0, maxZ: 3.5 },
    markings: [
      { type: 'bay', x: -3.05, z: -5.55, w: 2.48, l: 5.12, angle: 0 },
      { type: 'bay', x: 3.05, z: -5.55, w: 2.48, l: 5.12, angle: 0 },
      { type: 'label', x: 0, z: -1.65, text: 'REVERSE', sub: 'G-03', angle: 0 },
      { type: 'lane_dash', x1: -9.5, z1: 0.15, x2: 9.5, z2: 0.15 },
    ],
    obstacles: [
      // Structural concrete pillars tightly framing the bay mouth
      { type: 'pillar', x: -1.62, z: -3.55, w: 0.55, l: 0.55, angle: 0, height: 3.5 },
      { type: 'pillar', x: 1.62, z: -3.55, w: 0.55, l: 0.55, angle: 0, height: 3.5 },
      { type: 'pillar', x: -4.65, z: -3.55, w: 0.55, l: 0.55, angle: 0, height: 3.5 },
      { type: 'pillar', x: 4.65, z: -3.55, w: 0.55, l: 0.55, angle: 0, height: 3.5 },
      // Parked cars beside the bay
      { type: 'car', x: -3.05, z: -5.55, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.silver },
      { type: 'car', x: 3.05, z: -5.55, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.navy },
      { type: 'car', x: -6.10, z: -5.55, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.red },
      { type: 'car', x: 6.10, z: -5.55, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.white },
      // Wheel stop behind bay
      { type: 'curb', x: 0, z: -8.32, w: 16.0, l: 0.35, angle: 0, height: 0.16 },
      // Tight aisle walls
      { type: 'wall', x: 0, z: -8.9, w: 23.0, l: 0.6, angle: 0, height: 3.5 },
      { type: 'wall', x: 0, z: 3.35, w: 23.0, l: 0.6, angle: 0, height: 3.5 },
      { type: 'wall', x: -11.5, z: -2.75, w: 0.6, l: 13.0, angle: 0, height: 3.5 },
      { type: 'wall', x: 11.5, z: -2.75, w: 0.6, l: 13.0, angle: 0, height: 3.5 },
    ],
    signs: [
      { x: 0, z: -8.52, angle: 0, title: '小心石柱', subtitle: 'MIND PILLARS · G-03', bg: '#18181b', accent: '#facc15' },
      { x: -6.5, z: -8.52, angle: 0, title: '高度限制 2.0M', subtitle: 'LOW CLEARANCE', bg: '#7f1d1d', accent: '#fef08a' },
    ],
  },

  {
    id: 6,
    name: 'Hong Kong Narrow Lot',
    subtitle: 'B2-08 · Congested Garage',
    difficulty: 'Master',
    theme: 'hk_garage',
    parTime: 90,
    hint: 'Tight Mong Kok garage! Swing wide against the wall, creep in R between the pillar & red taxi, then tuck straight into B2-08.',
    spawn: { x: -4.4, z: 0.30, theta: -Math.PI / 2 },
    target: {
      x: 0,
      z: -5.35,
      width: 2.40,
      length: 5.05,
      heading: Math.PI, // reverse in
      angleTolDeg: 7.5,
      direction: 'any',
      label: 'B2-08',
    },
    bounds: { minX: -11.0, maxX: 11.0, minZ: -8.7, maxZ: 3.3 },
    markings: [
      { type: 'bay', x: -2.90, z: -5.45, w: 2.40, l: 5.05, angle: 0 },
      { type: 'bay', x: 2.90, z: -5.45, w: 2.40, l: 5.05, angle: 0 },
      { type: 'label', x: 0, z: -1.55, text: '慢駛', sub: 'SLOW', angle: 0, color: 'rgba(250, 204, 21, 0.88)' },
      { type: 'lane_dash', x1: -9.5, z1: 0.20, x2: 9.5, z2: 0.20 },
    ],
    obstacles: [
      // Tight Hong Kong structural columns at bay entrance (2.62m clear gap for 1.82m car!)
      { type: 'pillar', x: -1.55, z: -3.20, w: 0.48, l: 0.48, angle: 0, height: 3.2 },
      { type: 'pillar', x: 1.55, z: -3.20, w: 0.48, l: 0.48, angle: 0, height: 3.2 },
      // Hong Kong red taxis & white MPVs tightly parked
      { type: 'car', x: -2.90, z: -5.45, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.taxiRed, isTaxi: true },
      { type: 'car', x: 2.90, z: -5.45, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.white, isMpv: true },
      { type: 'car', x: -5.45, z: -5.45, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.silver },
      { type: 'car', x: 5.45, z: -5.45, w: 1.82, l: 4.40, angle: Math.PI, color: CAR_COLORS.taxiRed, isTaxi: true },
      // Red/white construction barrier & bollards along opposite wall edge for authentic HK clutter
      { type: 'barrier', x: 5.2, z: 2.38, w: 2.6, l: 0.34, angle: 0, height: 0.95 },
      { type: 'barrier', x: -5.8, z: 2.38, w: 2.2, l: 0.34, angle: 0, height: 0.95 },
      { type: 'bollard', x: -2.3, z: 2.40, w: 0.24, l: 0.24, radius: 0.12, height: 0.85 },
      { type: 'bollard', x: 2.3, z: 2.40, w: 0.24, l: 0.24, radius: 0.12, height: 0.85 },
      // Rear curb stop
      { type: 'curb', x: 0, z: -8.12, w: 15.5, l: 0.32, angle: 0, height: 0.16 },
      // Very narrow HK garage walls (inner face z = +2.75 => 5.57m corridor)
      { type: 'wall', x: 0, z: -8.65, w: 22.0, l: 0.6, angle: 0, height: 3.2 },
      { type: 'wall', x: 0, z: 3.05, w: 22.0, l: 0.6, angle: 0, height: 3.2 },
      { type: 'wall', x: -11.0, z: -2.8, w: 0.6, l: 12.2, angle: 0, height: 3.2 },
      { type: 'wall', x: 11.0, z: -2.8, w: 0.6, l: 12.2, angle: 0, height: 3.2 },
    ],
    signs: [
      { x: 0, z: -8.28, angle: 0, title: '只准倒車', subtitle: 'REVERSE ONLY · B2-08', bg: '#064e3b', accent: '#facc15' },
      { x: -5.8, z: -8.28, angle: 0, title: '慢駛 SLOW', subtitle: '高度限制 2.0M', bg: '#7f1d1d', accent: '#fef08a' },
      { x: 5.8, z: -8.28, angle: 0, title: '出口 EXIT →', subtitle: '旺角 MONG KOK', bg: '#0f172a', accent: '#34d399' },
    ],
  },
];

function truckLevel(id, name, subtitle, difficulty, spawn, width, heading, hint) {
  const label = `T-0${id - 6}`;
  const z = 8;
  return {
    id, series: 'truck', name, subtitle, difficulty, spawn, hint,
    theme: 'outdoor', parTime: id === 7 ? 40 : 100,
    target: { x: 0, z, width, length: 15.8, heading, angleTolDeg: 8, direction: 'strict', label },
    bounds: { minX: -22, maxX: 22, minZ: -25, maxZ: 22 },
    obstacles: [
      { type: 'wall', x: 0, z: 22, w: 44, l: 0.5, height: 3.3 },
      { type: 'wall', x: 0, z: -25, w: 44, l: 0.5, height: 1.2 },
      ...[-22, 22].map((x) => ({ type: 'wall', x, z: -1.5, w: 0.5, l: 47, height: 1.2 })),
      ...[-1, 1].map((side) => {
        const lx = side * (width / 2 + 0.25), lz = 7.5;
        return { type: 'barrier', x: lx * Math.cos(heading) + lz * Math.sin(heading),
          z: z - lx * Math.sin(heading) + lz * Math.cos(heading),
          w: 0.45, l: 2.1, angle: heading, height: 0.85 };
      }),
    ],
    markings: [{ type: 'label', x: 0, z: -1.3, text: 'LOADING', sub: label }],
    signs: [{ x: 0, z: 21.65, angle: Math.PI, title: 'FREIGHT YARD', subtitle: `REVERSE ONLY · ${label}`, bg: '#172554', accent: '#fbbf24' }],
  };
}

LEVELS.push(
  truckLevel(7, '直線倒車 · Straight Back', '寬闊貨台 · Straight-in practice', 'Easy',
    { x: 0, z: -9, theta: 0 }, 5.5, 0, '掛 R 直線倒入 T-01。車頭同拖卡都入線後，停定再掛 P。'),
  truckLevel(8, '偏移入位 · Offset Dock', '修正拖卡角度 · Offset approach', 'Normal',
    { x: 4.40352, z: -10.84357, theta: -0.32418, trailerTheta: -0.31924 }, 4.8, 0,
    '慢慢倒車修正拖卡方向，先對準 T-02，再回軚。偏得太多就掛 D 拉前重試。'),
  truckLevel(9, '斜角貨台 · Angled Dock', '斜角窄位 · Angled reverse', 'Master',
    { x: -5.67827, z: -11.89135, theta: 0.32531, trailerTheta: 0.20717 }, 4.2, Math.PI / 6,
    '跟 T-03 斜線對正車頭同拖卡。角度太大時掛 D 拉直，再倒車。'),
);

// Tractor starts across the loading lane, with the trailer already tipped toward the bay.
const perpendicularDock = truckLevel(10, '90° 倒車入庫 · Perpendicular Dock', '橫向通道倒入垂直貨台 · 90° reverse', 'Master',
  { x: -13.8, z: -11.5, theta: Math.PI / 2, trailerTheta: 1.27371 }, 4.8, 0,
  '沿橫向通道慢慢倒車，用側鏡睇實拖卡尾。反軚跟入 T-04，兩截車都對正後停定掛 P。');
perpendicularDock.parTime = 115;
perpendicularDock.markings.push({ type: 'lane_dash', x1: -20, z1: -13.8, x2: 20, z2: -13.8 });
perpendicularDock.obstacles.push({ type: 'wall', x: 0, z: 16.6, w: 8.0, l: 0.55, height: 2.3 });
perpendicularDock.signs = [{ x: 0, z: 16.23, angle: Math.PI, title: 'DOCK 04 · 貨台', subtitle: '90° REVERSE ONLY', bg: '#172554', accent: '#fbbf24' }];
LEVELS.push(perpendicularDock);

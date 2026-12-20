// Ember Reef Patrol: shared constants, palette and the mission script.
// One sortie, four jobs: thread the survey rings, drop supplies to a buoy,
// hold a low pass over a rescue raft, then bring the seaplane home to the
// island strip before fuel or hull runs out.

export const VIEW = { width: 1280, height: 800, focal: 920 };

export const PLANE = {
  minSpeed: 26,        // m/s, below this the wing stalls
  stallSpeed: 40,
  cruiseSpeed: 78,
  maxSpeed: 128,
  maxThrottle: 1,
  turnRate: 0.62,      // rad/s at full bank
  pitchRate: 0.5,
  climbRate: 26,       // m/s at full pitch and cruise
  fuelBurn: 0.55,      // units/s at full throttle
  startFuel: 100,
  startHull: 100,
};

export const PALETTE = {
  skyTop: '#2e7fb8', skyMid: '#7fc4e8', skyLow: '#f6d9a8',
  seaDeep: '#14607e', seaShallow: '#2fa3a0', foam: '#eafaf4',
  sand: '#eed9a4', grass: '#5da653', grassDark: '#3d7a44',
  rock: '#8a6f5c', rockDark: '#5f4a3e', ember: '#e4572e',
  hullRed: '#c93b2e', cream: '#f7ead2', ink: '#17303e',
  gold: '#ffc53d', teal: '#2ee6c8', panel: '#1c2b33',
};

export const MISSIONS = [
  {
    id: 'rings', title: 'JOB 1 · SURVEY RINGS',
    brief: 'Thread all 3 glowing rings over the reef',
    hint: 'W/S throttle · ↑/↓ pitch (stick) · A/D or ←/→ bank',
  },
  {
    id: 'drop', title: 'JOB 2 · SUPPLY DROP',
    brief: 'Drop the crate on the orange buoy — press SPACE above it',
    hint: 'Slow down and line up early — crates drift forward',
  },
  {
    id: 'rescue', title: 'JOB 3 · RESCUE PASS',
    brief: 'Hold a low pass over the raft beacon for 3 seconds',
    hint: 'Below 220 m, inside the circle, until the bar fills',
  },
  {
    id: 'land', title: 'JOB 4 · BRING HER HOME',
    brief: 'Land on the island runway, heading north, gently',
    hint: 'Under 55 m/s, level, aligned with the strip',
  },
];

export const CONTROLS = [
  ['W / S', 'throttle up / down'],
  ['↑ / ↓', 'pitch nose down / up (stick)'],
  ['A D or ← →', 'bank and turn'],
  ['Mouse', 'gentle steer while held down'],
  ['SPACE', 'drop supply crate'],
  ['F', 'flaps (more lift, more drag)'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'], ['R', 'restart sortie'], ['M', 'mute'],
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDeg(h) {
  const d = Math.round(((h * 180 / Math.PI) % 360 + 360) % 360);
  return d === 0 ? 360 : d;
}
export function compassPoint(h) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round((((h * 180 / Math.PI) % 360) + 360) % 360 / 45) % 8];
}

// The archipelago: a height field of volcanic islands in a reef sea, the
// home runway flattened into the largest island, and every fixed landmark
// the renderer and missions share (rings, buoy, raft, lighthouse, village).

import { clamp } from './config.js';

// x east, z north, heights in metres above the sea.
export const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 210, name: 'Ember Isle' },       // home, runway + volcano
  { x: -2100, z: 1500, r: 950, h: 150, name: 'Turtleback' },
  { x: 2300, z: 1900, r: 1100, h: 185, name: 'Cinder Peak' },
  { x: 1700, z: -1900, r: 900, h: 120, name: 'Palm Shoal' },
  { x: -1900, z: -1700, r: 1050, h: 165, name: 'Gull Rock' },
  { x: 200, z: 3400, r: 800, h: 95, name: 'Far Reef' },
  { x: -3400, z: -200, r: 750, h: 110, name: 'West Cay' },
  { x: 3600, z: 200, r: 820, h: 130, name: 'East Cay' },
];

export const VOLCANO = { x: -520, z: -420, r: 620, h: 330 };

// Runway runs north along x=260 on Ember Isle; threshold at z=-520.
export const RUNWAY = { x: 260, z0: -560, z1: 640, width: 64, alt: 14 };

export const RINGS = [
  { x: 420, y: 300, z: 1500, r: 62, heading: 0.15 },
  { x: -750, y: 380, z: 2650, r: 62, heading: -0.7 },
  { x: -2050, y: 300, z: 1850, r: 62, heading: -1.9 },
];

export const BUOY = { x: 1750, z: -1650 };          // supply drop target, Palm Shoal lagoon
export const RAFT = { x: -1850, z: -1350 };         // rescue beacon, Gull Rock shallows
export const LIGHTHOUSE = { x: 640, z: 980 };
export const VILLAGE = { x: 520, z: 240 };

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0041 + z * 0.0023) * 14
       + Math.sin(x * 0.011 - z * 0.0077) * 7
       + Math.sin((x + z) * 0.021) * 3;
}

export function terrainHeight(x, z) {
  let h = -26; // sea floor
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.r;
    if (d < 1.6) {
      const dome = Math.pow(Math.max(0, 1 - d * d), 1.35) * isle.h;
      h = Math.max(h, dome - 18 + (dome > 4 ? ridgeNoise(x, z) * Math.min(1, dome / 60) : 0));
    }
  }
  // The volcano cone with a crater dip.
  const vx = x - VOLCANO.x, vz = z - VOLCANO.z;
  const vd = Math.sqrt(vx * vx + vz * vz) / VOLCANO.r;
  if (vd < 1.3) {
    let cone = Math.pow(Math.max(0, 1 - vd), 1.15) * VOLCANO.h;
    if (vd < 0.16) cone -= (0.16 - vd) * 260; // crater bowl
    h = Math.max(h, cone + ridgeNoise(x * 1.4, z * 1.4) * 0.7);
  }
  // Flatten the runway bench and its approach aprons.
  const rx = Math.abs(x - RUNWAY.x);
  if (rx < 220 && z > RUNWAY.z0 - 420 && z < RUNWAY.z1 + 420) {
    const t = clamp(1 - Math.max(0, rx - 70) / 150, 0, 1)
            * clamp(1 - Math.max(0, Math.abs(z - 40) - 700) / 320, 0, 1);
    h = h * (1 - t) + RUNWAY.alt * t;
  }
  return h;
}

export function groundColour(h, slope, shade) {
  // Returns an rgb string; shade is a 0..1 sun-facing factor.
  let r, g, b;
  if (h < 1.5) { r = 238; g = 217; b = 164; }              // sand
  else if (h < 46) { r = 93; g = 166; b = 83; }            // grass
  else if (h < 120) { r = 61; g = 122; b = 68; }           // forest
  else if (h < 210) { r = 138; g = 111; b = 92; }          // rock
  else { r = 95; g = 74; b = 62; }                         // cinder
  if (slope > 0.55 && h > 20) { r = 122; g = 96; b = 80; } // steep faces bare
  const s = 0.72 + shade * 0.42;
  return `rgb(${Math.min(255, r * s) | 0},${Math.min(255, g * s) | 0},${Math.min(255, b * s) | 0})`;
}

// Deterministic scatter: palms and pines on land, rocks in the shallows.
function seeded(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

export const TREES = [];
export const ROCKS = [];
export const HOUSES = [];
for (let i = 0; i < 900; i++) {
  const isle = ISLANDS[i % ISLANDS.length];
  const a = seeded(i * 3 + 1) * Math.PI * 2;
  const d = Math.sqrt(seeded(i * 3 + 2)) * isle.r * 0.92;
  const x = isle.x + Math.cos(a) * d, z = isle.z + Math.sin(a) * d;
  const h = terrainHeight(x, z);
  if (h > 4 && h < 130 && Math.abs(x - RUNWAY.x) > 130) {
    TREES.push({ x, z, h, s: 0.8 + seeded(i * 3 + 3) * 0.9, palm: h < 34 });
  } else if (h > -14 && h < 3) {
    ROCKS.push({ x, z, s: 0.7 + seeded(i * 5 + 1) * 1.6 });
  }
}
for (let i = 0; i < 26; i++) {
  const x = VILLAGE.x + (seeded(i * 7 + 1) - 0.5) * 420;
  const z = VILLAGE.z + (seeded(i * 7 + 2) - 0.5) * 520;
  const h = terrainHeight(x, z);
  if (h > 3 && Math.abs(x - RUNWAY.x) > 110) {
    HOUSES.push({ x, z, h, s: 0.85 + seeded(i * 7 + 3) * 0.7, hue: seeded(i * 7 + 4) });
  }
}

export const BOATS = [
  { x: 900, z: -900, heading: 0.8 }, { x: -1100, z: 700, heading: -0.5 },
  { x: 2600, z: 600, heading: 2.4 }, { x: -2600, z: -600, heading: 1.2 },
  { x: 600, z: 2300, heading: -2.0 },
];

export function distance2D(ax, az, bx, bz) {
  const dx = ax - bx, dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

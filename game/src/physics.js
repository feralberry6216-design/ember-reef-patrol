// Flight model: throttle, pitch, banked turns, stall, wind, fuel and hull.
// Deliberately arcade-true: speed bleeds in climbs and hard turns, flaps
// trade drag for lift, and the sea and hillsides both bite.

import { PLANE, clamp, wrapAngle } from './config.js';
import { terrainHeight, RUNWAY } from './terrain.js';

export function newFlight() {
  return {
    x: 260, z: -1500, y: 330,          // south of Ember Isle, lined up on the reef
    heading: 0.06, pitch: 0.02, roll: 0,
    speed: 82, throttle: 0.72, vy: 0,
    fuel: PLANE.startFuel, hull: PLANE.startHull,
    flaps: false, stalled: false, grounded: false,
    windX: 3.5, windZ: -1.5, time: 0,
  };
}

export function stepFlight(f, input, dt) {
  f.time += dt;
  if (f.grounded) { f.speed = Math.max(0, f.speed - 22 * dt); return { event: null }; }

  // Throttle and pitch inputs ease toward their targets.
  f.throttle = clamp(f.throttle + input.throttle * 0.55 * dt, 0, 1);
  const pitchTarget = clamp(input.pitch, -1, 1) * 0.42;
  f.pitch += (pitchTarget - f.pitch) * Math.min(1, dt * 3.2);
  const rollTarget = clamp(input.roll, -1, 1) * 0.95;
  f.roll += (rollTarget - f.roll) * Math.min(1, dt * 4.2);

  // Speed: thrust against drag, gravity along the flight path, turn bleed.
  const flapDrag = f.flaps ? 9 : 0;
  const thrust = f.throttle * 34;
  const drag = (f.speed - 30) * 0.16 + flapDrag + Math.abs(f.roll) * 6;
  const gravity = -Math.sin(f.pitch) * 30;
  f.speed = clamp(f.speed + (thrust - drag + gravity) * dt, 8, PLANE.maxSpeed + 22);

  // Stall: too slow and the nose drops whether you like it or not.
  const stallAt = PLANE.stallSpeed - (f.flaps ? 9 : 0);
  f.stalled = f.speed < stallAt;
  if (f.stalled) f.pitch += (-0.34 - f.pitch) * Math.min(1, dt * 2.4);

  // Banked turn: heading follows roll, weaker when slow.
  const authority = clamp(f.speed / PLANE.cruiseSpeed, 0.35, 1.15);
  f.heading = wrapAngle(f.heading + Math.sin(f.roll) * PLANE.turnRate * authority * dt * 1.55);

  // Vertical speed from pitch and speed, minus stall sink.
  const lift = f.stalled ? -13 : 0;
  f.vy = Math.sin(f.pitch) * f.speed * 0.62 + lift + (f.flaps ? 2.2 : 0);
  f.y += f.vy * dt;

  // Ground track plus a steady trade wind that matters on the drop.
  const vx = Math.sin(f.heading) * f.speed + f.windX;
  const vz = Math.cos(f.heading) * f.speed + f.windZ;
  f.x += vx * dt;
  f.z += vz * dt;

  // Fuel burns with throttle; an empty tank is a glider with opinions.
  f.fuel = Math.max(0, f.fuel - (0.06 + f.throttle * PLANE.fuelBurn) * dt);
  if (f.fuel <= 0) f.throttle = Math.max(0, f.throttle - dt * 0.8);

  // Ceiling and the world edge: gentle pushes back into the play area.
  f.y = Math.min(f.y, 1150);
  const edge = 4600;
  if (Math.abs(f.x) > edge || Math.abs(f.z) > edge) {
    f.heading = wrapAngle(f.heading + wrapAngle(Math.atan2(-f.x, -f.z) - f.heading) * dt * 0.5);
  }

  // Terrain and sea contact.
  const ground = Math.max(0, terrainHeight(f.x, f.z));
  const clearance = f.y - ground;
  let event = null;
  if (clearance < 3) {
    const onRunway = Math.abs(f.x - RUNWAY.x) < RUNWAY.width / 2 + 8
      && f.z > RUNWAY.z0 - 30 && f.z < RUNWAY.z1 + 30 && ground > 2;
    const aligned = Math.abs(wrapAngle(f.heading)) < 0.45 || Math.abs(wrapAngle(f.heading - Math.PI)) < 0.45;
    if (onRunway && aligned && f.speed < 58 && f.vy > -9) {
      f.y = ground + 3; f.grounded = true; event = 'landed';
    } else if (ground <= 0.5 && f.speed < 52 && f.vy > -7 && Math.abs(f.roll) < 0.35) {
      // A seaplane can put down on the lagoon — rough, costly, survivable.
      f.y = 4; f.hull -= 12; f.speed *= 0.55; f.pitch = 0.12; event = 'splash';
    } else {
      const impact = clamp((f.speed - 40) / 3 + Math.max(0, -f.vy) * 1.6, 8, 70);
      f.hull -= impact;
      f.y = ground + 26; f.pitch = Math.max(f.pitch, 0.18); f.speed *= 0.72;
      event = f.hull <= 0 ? 'crashed' : 'scrape';
    }
  }
  return { event, clearance };
}

export function airspeedKnots(f) { return Math.round(f.speed * 1.944); }
export function altitudeFeet(f) { return Math.round(f.y * 3.281); }

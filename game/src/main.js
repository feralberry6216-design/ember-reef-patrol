// Ember Reef Patrol — main loop and mission director.
// Four jobs in one sortie over a volcanic archipelago: survey rings, a
// supply drop, a low rescue pass, and a northbound landing on the strip.

import { VIEW, clamp } from './config.js';
import { RINGS, BUOY, RAFT, RUNWAY, distance2D } from './terrain.js';
import { newFlight, stepFlight } from './physics.js';
import { createRenderer } from './render.js';
import { drawHud, drawTitle, drawEnd, drawPaused } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const renderer = createRenderer(ctx);
const input = createInput(canvas);
const audio = createAudio();

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = Math.floor(VIEW.width * scale) + 'px';
  canvas.style.height = Math.floor(VIEW.height * scale) + 'px';
  canvas.style.left = Math.floor((window.innerWidth - VIEW.width * scale) / 2) + 'px';
  canvas.style.top = Math.floor((window.innerHeight - VIEW.height * scale) / 2) + 'px';
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function newState() {
  return {
    mode: 'title',           // title | flying | paused | ended
    flight: newFlight(),
    stage: 0, ringIndex: 0,
    crate: null, crateReload: 0, rescueHold: 0,
    score: 0, elapsed: 0, time: 0,
    camera: 'chase', dusk: false, flash: 0,
    toast: null, won: false, endReason: '', rating: '',
    target: RINGS[0],
  };
}

let state = newState();

function toast(text, seconds = 2.6) {
  state.toast = { text, until: state.time + seconds };
  statusEl.textContent = text;
}

function currentTarget() {
  if (state.stage === 0) return RINGS[state.ringIndex];
  if (state.stage === 1) return BUOY;
  if (state.stage === 2) return RAFT;
  if (state.stage === 3) return { x: RUNWAY.x, z: RUNWAY.z0 + 160 };
  return null;
}

function finishJob(points, message, chime) {
  state.score += points;
  state.flight.fuel = Math.min(100, state.flight.fuel + 14);
  state.stage += 1;
  state.target = currentTarget();
  toast(message, 3.2);
  audio.chime(chime);
}

function endSortie(won, reason) {
  state.mode = 'ended';
  state.won = won;
  state.endReason = reason;
  const f = state.flight;
  if (won) state.score += Math.round(f.fuel * 4 + f.hull * 6);
  state.rating = !won ? 'Grounded — debrief and retry'
    : state.score >= 2600 ? '★★★ Reef Ace'
    : state.score >= 2000 ? '★★ Seasoned Patrol Pilot'
    : state.score >= 1400 ? '★ Steady Hand' : 'Licensed, barely';
  audio.chime(won ? 'land' : 'bad');
  statusEl.textContent = reason;
}

function dropCrate() {
  const f = state.flight;
  if (state.stage !== 1) { toast('No cargo aboard for this job', 1.6); return; }
  if (state.crate || state.crateReload > 0) { toast('Crate still being rigged…', 1.4); return; }
  state.crate = {
    x: f.x, y: f.y - 4, z: f.z,
    vx: Math.sin(f.heading) * f.speed * 0.82,
    vz: Math.cos(f.heading) * f.speed * 0.82,
    vy: f.vy * 0.5,
  };
  toast('Crate away!', 1.6);
  audio.chime('drop');
}

function updateCrate(dt) {
  const crate = state.crate;
  if (!crate) { state.crateReload = Math.max(0, state.crateReload - dt); return; }
  crate.vy = Math.max(-15, crate.vy - 22 * dt);       // parachute terminal rate
  crate.vx += (state.flight.windX * 1.6 - crate.vx) * dt * 0.35;
  crate.vz += (state.flight.windZ * 1.6 - crate.vz) * dt * 0.35;
  crate.x += crate.vx * dt;
  crate.z += crate.vz * dt;
  crate.y += crate.vy * dt;
  if (crate.y <= 3) {
    const miss = distance2D(crate.x, crate.z, BUOY.x, BUOY.z);
    state.crate = null;
    if (miss < 200) {
      const points = Math.round(650 - miss * 1.8);
      finishJob(points, `Supplies delivered — ${Math.round(miss)} m from the buoy!`, 'drop');
    } else {
      state.crateReload = 4;
      toast(`Splash — ${Math.round(miss)} m off. Another crate in 4 s`, 2.8);
      audio.chime('bad');
    }
  }
}

function updateMissions(dt) {
  const f = state.flight;
  state.target = currentTarget();
  if (state.stage === 0) {
    const ring = RINGS[state.ringIndex];
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (d < ring.r + 16) {
      state.score += 300 + Math.round(clamp(f.speed - 60, 0, 60) * 2);
      state.ringIndex += 1;
      audio.chime('ring');
      if (state.ringIndex >= RINGS.length) {
        finishJob(150, 'Survey complete — head for the supply buoy', 'ring');
      } else {
        toast(`Ring ${state.ringIndex} of 3 — clean through!`, 2.2);
      }
      state.target = currentTarget();
    }
  } else if (state.stage === 2) {
    const d = distance2D(f.x, f.z, RAFT.x, RAFT.z);
    if (d < 330 && f.y < 225) {
      state.rescueHold += dt;
      if (state.rescueHold >= 3) {
        finishJob(520, 'Raft marked — rescue boat is on its way!', 'rescue');
      }
    } else {
      state.rescueHold = Math.max(0, state.rescueHold - dt * 1.6);
    }
  }
}

function handleActions() {
  for (const action of input.takeActions()) {
    audio.unlock();
    if (action === 'mute') { toast(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.2); continue; }
    if (state.mode === 'title' && (action === 'confirm')) {
      state.mode = 'flying';
      toast('Job 1: thread the gold ring', 2.6);
      continue;
    }
    if (state.mode === 'ended' && (action === 'restart' || action === 'confirm')) {
      state = newState();
      state.mode = 'flying';
      continue;
    }
    if (action === 'restart' && state.mode !== 'title') {
      state = newState();
      state.mode = 'flying';
      continue;
    }
    if (action === 'pause') {
      if (state.mode === 'flying') state.mode = 'paused';
      else if (state.mode === 'paused') state.mode = 'flying';
      continue;
    }
    if (state.mode !== 'flying') continue;
    if (action === 'drop') dropCrate();
    if (action === 'flaps') {
      state.flight.flaps = !state.flight.flaps;
      toast(state.flight.flaps ? 'Flaps down — slower, more lift' : 'Flaps up', 1.4);
    }
    if (action === 'camera') {
      state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
      toast(state.camera === 'cockpit' ? 'Cockpit camera' : 'Chase camera', 1.2);
    }
  }
}

function update(dt) {
  state.time += dt;
  state.flash = Math.max(0, state.flash - dt * 2.2);
  handleActions();
  if (state.mode === 'title') {
    // Gentle attract flight behind the title card.
    const f = state.flight;
    f.heading += dt * 0.045;
    f.roll = Math.sin(state.time * 0.5) * 0.3;
    f.x += Math.sin(f.heading) * 46 * dt;
    f.z += Math.cos(f.heading) * 46 * dt;
    f.y = 340 + Math.sin(state.time * 0.4) * 26;
    return;
  }
  if (state.mode !== 'flying') return;
  state.elapsed += dt;
  const controls = input.poll();
  const { event } = stepFlight(state.flight, controls, dt);
  updateCrate(dt);
  updateMissions(dt);
  const f = state.flight;
  if (event === 'scrape') { state.flash = 1; toast('You clipped the terrain — hull damaged!', 2.2); audio.chime('bad'); }
  if (event === 'splash') { state.flash = 0.7; toast('Lagoon touchdown — rough on the floats!', 2.4); }
  if (event === 'crashed' || f.hull <= 0) { endSortie(false, 'The seaplane broke up on impact.'); return; }
  if (event === 'landed') {
    if (state.stage === 3) {
      const smoothness = Math.round(clamp(520 - Math.abs(f.vy) * 38 - Math.max(0, f.speed - 42) * 6, 180, 520));
      state.stage = 4;
      finishLanding(smoothness);
    } else {
      endSortie(false, 'You landed before finishing the jobs.');
    }
    return;
  }
  if (f.fuel <= 0 && f.y < 46) { endSortie(false, 'Out of fuel and down in the reef.'); return; }
  audio.update(f.throttle, f.speed, true);
}

function finishLanding(points) {
  state.score += points;
  toast('Touchdown — welcome home, pilot', 3.4);
  endSortie(true, 'All four jobs done and home before dark.');
}

// Deterministic screenshot poses: ?shot=1..4 freezes a composed moment.
function applyShot(n) {
  state = newState();
  state.mode = 'flying';
  state.time = 12.4;
  const f = state.flight;
  if (n === 1) {
    Object.assign(f, { x: 235, y: 268, z: 980, heading: 0.34, pitch: 0.05, roll: -0.3, speed: 92, throttle: 0.8, fuel: 88, hull: 100 });
    state.stage = 0; state.ringIndex = 0; state.score = 0; state.elapsed = 74;
  } else if (n === 2) {
    Object.assign(f, { x: 1290, y: 218, z: -1880, heading: 1.12, pitch: -0.04, roll: 0.34, speed: 64, throttle: 0.52, fuel: 71, hull: 96 });
    state.stage = 1; state.score = 1080; state.elapsed = 238;
    state.crate = { x: 1510, y: 132, z: -1755, vx: 30, vz: 18, vy: -14 };
  } else if (n === 3) {
    Object.assign(f, { x: -2520, y: 178, z: -2020, heading: 0.8, pitch: 0.03, roll: -0.38, speed: 71, throttle: 0.58, fuel: 54, hull: 88 });
    state.stage = 2; state.score = 1740; state.elapsed = 402; state.rescueHold = 1.9; state.dusk = true;
  } else if (n === 4) {
    Object.assign(f, { x: 258, y: 104, z: -1180, heading: 0.01, pitch: -0.07, roll: 0.05, speed: 49, throttle: 0.34, fuel: 38, hull: 88, flaps: true, vy: -4 });
    state.stage = 3; state.score = 2260; state.elapsed = 531; state.camera = 'cockpit';
  }
  state.target = currentTarget();
  state.toast = null;
}

const params = new URLSearchParams(window.location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) applyShot(shot);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!shot) update(dt);
  else { state.time += dt * 0.25; }
  renderer.draw(state);
  drawHud(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'paused') drawPaused(ctx);
  if (state.mode === 'ended') drawEnd(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

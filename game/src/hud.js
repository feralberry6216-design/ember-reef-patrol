// HUD and cockpit instruments: altitude, airspeed and heading tapes, a
// compass ribbon, artificial horizon, fuel and hull gauges, mission card,
// target arrow and a minimap of the archipelago.

import { VIEW, PALETTE, MISSIONS, CONTROLS, clamp, headingDeg, compassPoint, wrapAngle } from './config.js';
import { airspeedKnots, altitudeFeet } from './physics.js';
import { ISLANDS, RUNWAY, RINGS, BUOY, RAFT, distance2D } from './terrain.js';

const W = VIEW.width, H = VIEW.height;

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(16,34,44,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(160,220,235,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function gauge(ctx, x, y, r, value, min, max, label, unit, colour, warnAt) {
  ctx.fillStyle = 'rgba(12,26,34,0.88)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,240,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  const start = Math.PI * 0.78, sweep = Math.PI * 1.44;
  for (let i = 0; i <= 10; i++) {
    const a = start + (i / 10) * sweep;
    const inner = i % 5 === 0 ? r - 13 : r - 8;
    ctx.strokeStyle = warnAt !== undefined && min + (i / 10) * (max - min) <= warnAt ? '#ff6a4a' : '#cfe8ef';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const a = start + t * sweep;
  ctx.strokeStyle = colour; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12)); ctx.stroke();
  ctx.fillStyle = '#f2f7f8'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(String(Math.round(value)), x, y + r * 0.52);
  ctx.font = 'bold 10px system-ui, sans-serif'; ctx.fillStyle = '#9fc6d4';
  ctx.fillText(label + (unit ? ' ' + unit : ''), x, y + r * 0.52 + 14);
}

function horizonBall(ctx, x, y, r, f) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-f.roll);
  const pitchPx = f.pitch * r * 1.5;
  ctx.fillStyle = '#3d94c9'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  for (const deg of [-20, -10, 10, 20]) {
    const yy = pitchPx - deg * r * 0.026;
    ctx.beginPath(); ctx.moveTo(-r * 0.32, yy); ctx.lineTo(r * 0.32, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(190,230,240,0.8)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + 7);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + 7);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#9fc6d4';
  ctx.fillText('ATTITUDE', x, y + r + 15);
}

function compassRibbon(ctx, f) {
  const w = 430, x = W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 46, 0.55);
  const deg = headingDeg(f.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 4, w - 12, 38, 8); ctx.clip();
  ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const value = ((deg + d) % 360 + 360) % 360;
    const sx = W / 2 + d * 3.4;
    const label = value === 0 || value === 360 ? 'N' : value === 90 ? 'E' : value === 180 ? 'S' : value === 270 ? 'W'
      : String(Math.round(value / 10) % 36).padStart(2, '0');
    ctx.fillStyle = d === 0 ? PALETTE.gold : 'rgba(230,245,248,0.85)';
    ctx.fillText(label, sx, y + 30);
    ctx.fillRect(sx - 1, y + 34, 2, 6);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.moveTo(W / 2, y + 46); ctx.lineTo(W / 2 - 8, y + 58); ctx.lineTo(W / 2 + 8, y + 58); ctx.closePath(); ctx.fill();
  ctx.font = 'bold 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
  ctx.fillText(`${String(deg).padStart(3, '0')}° ${compassPoint(f.heading)}`, W / 2, y + 82);
}

function bar(ctx, x, y, w, label, value, colour) {
  ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#cfe8ef';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5); ctx.fill();
  ctx.fillStyle = value < 25 ? '#ff6a4a' : colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * clamp(value, 0, 100) / 100), 11, 5); ctx.fill();
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
  ctx.fillText(Math.round(value) + '', x + w, y - 5);
}

function minimap(ctx, state) {
  const size = 168, x = W - size - 20, y = 84;
  panel(ctx, x - 8, y - 8, size + 16, size + 34, 0.58);
  const scale = size / 8200;
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wz) => y + size / 2 - wz * scale;
  ctx.fillStyle = '#155e7d';
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 9); ctx.fill();
  for (const isle of ISLANDS) {
    ctx.fillStyle = '#5da653';
    ctx.beginPath(); ctx.ellipse(mx(isle.x), my(isle.z), isle.r * scale, isle.r * scale * 0.86, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eed9a4';
    ctx.beginPath(); ctx.ellipse(mx(isle.x), my(isle.z), isle.r * scale * 0.55, isle.r * scale * 0.46, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#3c454c';
  ctx.fillRect(mx(RUNWAY.x) - 2, my(RUNWAY.z1), 4, (RUNWAY.z1 - RUNWAY.z0) * scale);
  const target = state.target;
  if (target) {
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(mx(target.x), my(target.z), 8 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(mx(target.x), my(target.z), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Plane wedge.
  const f = state.flight;
  ctx.save();
  ctx.translate(mx(f.x), my(f.z)); ctx.rotate(f.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.hullRed; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#cfe8ef';
  ctx.fillText('EMBER REEF · N ↑', x + size / 2, y + size + 20);
}

function targetArrow(ctx, state) {
  if (!state.target) return;
  const f = state.flight;
  const bearing = Math.atan2(state.target.x - f.x, state.target.z - f.z);
  const rel = wrapAngle(bearing - f.heading);
  const dist = distance2D(f.x, f.z, state.target.x, state.target.z);
  const cx = W / 2, cy = 128;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rel);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 9); ctx.lineTo(0, 3); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
  ctx.fillText(dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m', cx, cy + 34);
}

export function drawHud(ctx, state) {
  const f = state.flight;
  compassRibbon(ctx, f);
  targetArrow(ctx, state);
  minimap(ctx, state);

  // Mission card, top left.
  const mission = MISSIONS[Math.min(state.stage, MISSIONS.length - 1)];
  panel(ctx, 20, 20, 372, state.stage >= 4 ? 92 : 118, 0.62);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = PALETTE.gold;
  ctx.fillText(state.stage >= 4 ? 'SORTIE COMPLETE' : mission.title, 38, 48);
  ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  wrapText(ctx, state.stage >= 4 ? 'All four jobs done. The reef is safe tonight.' : mission.brief, 38, 74, 338, 20, 2);
  ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#a9cfdd';
  if (state.stage < 4) wrapText(ctx, mission.hint, 38, 116, 338, 17, 1);
  // Job pips.
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < state.stage ? '#37e08a' : i === state.stage ? PALETTE.gold : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(348 + i * 0, 40, 0, 0, 0); ctx.fill();
    ctx.beginPath(); ctx.roundRect(286 + i * 24, 33, 17, 8, 4); ctx.fill();
  }

  // Score and clock, under the minimap.
  panel(ctx, W - 196, 292, 176, 66, 0.55);
  ctx.textAlign = 'left'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillStyle = '#9fc6d4';
  ctx.fillText('SCORE', W - 180, 318); ctx.fillText('TIME', W - 180, 344);
  ctx.textAlign = 'right'; ctx.font = 'bold 19px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(String(state.score), W - 38, 320);
  const mm = String(Math.floor(state.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.elapsed % 60)).padStart(2, '0');
  ctx.fillText(`${mm}:${ss}`, W - 38, 346);

  // Instrument cluster along the bottom, lit like a real panel.
  const panelY = H - 148;
  const grad = ctx.createLinearGradient(0, panelY, 0, H);
  grad.addColorStop(0, 'rgba(24,40,48,0.88)'); grad.addColorStop(1, 'rgba(12,24,31,0.94)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(14, panelY, W - 28, 134, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,240,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  gauge(ctx, 104, panelY + 66, 54, airspeedKnots(f), 0, 260, 'AIRSPEED', 'KT', '#7fe3ff', 78);
  gauge(ctx, 238, panelY + 66, 54, altitudeFeet(f) / 100, 0, 40, 'ALTITUDE', '×100 FT', '#ffd76a');
  horizonBall(ctx, 378, panelY + 62, 52, f);
  gauge(ctx, 512, panelY + 66, 54, f.vy * 196.85 / 100, -20, 20, 'VERT SPEED', '×100 FPM', '#9fe8b0');
  // Throttle quadrant.
  ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#9fc6d4';
  ctx.fillText('THROTTLE', 622, panelY + 22);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(606, panelY + 32, 32, 82, 8); ctx.fill();
  ctx.fillStyle = f.fuel > 0 ? PALETTE.ember : '#7a7a7a';
  const th = 82 * f.throttle;
  ctx.beginPath(); ctx.roundRect(606, panelY + 32 + 82 - th, 32, th, 8); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(Math.round(f.throttle * 100) + '%', 622, panelY + 132);
  bar(ctx, 676, panelY + 44, 250, 'FUEL', f.fuel, '#ffb03c');
  bar(ctx, 676, panelY + 82, 250, 'HULL', f.hull, '#37e08a');
  ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = f.flaps ? PALETTE.gold : '#7d9aa6';
  ctx.fillText(f.flaps ? 'FLAPS DOWN' : 'FLAPS UP  (F)', 676, panelY + 122);
  ctx.fillStyle = '#7d9aa6';
  ctx.fillText(`WIND ${Math.round(Math.hypot(f.windX, f.windZ) * 1.944)} KT`, 820, panelY + 122);
  // Big digital readouts, right of the panel.
  ctx.textAlign = 'right';
  ctx.font = 'bold 30px ui-monospace, monospace'; ctx.fillStyle = '#ffffff';
  ctx.fillText(`${altitudeFeet(f)} FT`, W - 42, panelY + 52);
  ctx.font = 'bold 22px ui-monospace, monospace'; ctx.fillStyle = '#7fe3ff';
  ctx.fillText(`${airspeedKnots(f)} KT · HDG ${String(headingDeg(f.heading)).padStart(3, '0')}°`, W - 42, panelY + 84);
  ctx.font = '600 14px system-ui, sans-serif'; ctx.fillStyle = '#a9cfdd';
  ctx.fillText(state.camera === 'cockpit' ? 'COCKPIT CAM (C)' : 'CHASE CAM (C)', W - 42, panelY + 112);

  // Warnings.
  const warnings = [];
  if (f.stalled && !f.grounded) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff5a3c']);
  if (f.fuel <= 18 && f.fuel > 0) warnings.push(['LOW FUEL', '#ffb03c']);
  if (f.fuel <= 0) warnings.push(['FUEL EMPTY — GLIDE HOME', '#ff5a3c']);
  if (f.hull <= 30 && f.hull > 0) warnings.push(['HULL CRITICAL', '#ff5a3c']);
  warnings.forEach(([text, colour], i) => {
    if (Math.sin(state.time * 7) < -0.35) return;
    ctx.font = 'bold 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 44;
    ctx.fillStyle = 'rgba(60,14,8,0.72)';
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 168 + i * 42, w, 36, 9); ctx.fill();
    ctx.fillStyle = colour; ctx.fillText(text, W / 2, 193 + i * 42);
  });

  // Rescue hold progress.
  if (state.stage === 2 && state.rescueHold > 0) {
    ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
    ctx.fillText('HOLD THE PASS…', W / 2, 226);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.roundRect(W / 2 - 150, 236, 300, 14, 7); ctx.fill();
    ctx.fillStyle = '#37e08a';
    ctx.beginPath(); ctx.roundRect(W / 2 - 150, 236, 300 * clamp(state.rescueHold / 3, 0, 1), 14, 7); ctx.fill();
  }

  // Centre message toast.
  if (state.toast && state.toast.until > state.time) {
    ctx.font = 'bold 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(state.toast.text).width + 56;
    ctx.fillStyle = 'rgba(14,38,30,0.78)';
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 258, w, 52, 13); ctx.fill();
    ctx.strokeStyle = '#37e08a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#d9ffe9'; ctx.fillText(state.toast.text, W / 2, 293);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8,26,38,0.44)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(10,30,42,0.55)'; ctx.fillText('EMBER REEF PATROL', W / 2 + 4, 154);
  ctx.fillStyle = '#ffffff'; ctx.fillText('EMBER REEF PATROL', W / 2, 150);
  ctx.font = '600 24px system-ui, sans-serif'; ctx.fillStyle = '#ffe1a8';
  ctx.fillText('One seaplane. Four jobs. A volcanic reef at golden hour.', W / 2, 192);
  panel(ctx, W / 2 - 330, 226, 660, 300, 0.72);
  ctx.textAlign = 'left'; ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = '#eaf6f8';
  const jobs = [
    '1 · Thread 3 survey rings over the reef',
    '2 · Drop supplies on the orange buoy (SPACE)',
    '3 · Hold a low rescue pass over the raft',
    '4 · Land northbound on the island runway',
  ];
  jobs.forEach((line, i) => ctx.fillText(line, W / 2 - 290, 272 + i * 36));
  ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#a9cfdd';
  ctx.fillText('Watch fuel, hull and the stall. Flaps (F) help you fly slow.', W / 2 - 290, 432);
  ctx.fillText('The trade wind pushes every crate east — aim west of the buoy.', W / 2 - 290, 458);
  ctx.textAlign = 'center';
  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillStyle = `rgba(255,197,61,${pulse})`;
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, 592);
  ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = 'rgba(230,245,248,0.9)';
  ctx.fillText(CONTROLS.map(([k, v]) => `${k} ${v}`).join('   ·   '), W / 2, 640);
}

export function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(8,26,38,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 320, 168, 640, 400, 0.82);
  ctx.textAlign = 'center';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillStyle = state.won ? '#37e08a' : '#ff7a5c';
  ctx.fillText(state.won ? 'SORTIE COMPLETE' : 'SORTIE OVER', W / 2, 252);
  ctx.font = '600 21px system-ui, sans-serif'; ctx.fillStyle = '#eaf6f8';
  ctx.fillText(state.endReason, W / 2, 296);
  const mins = Math.floor(state.elapsed / 60), secs = Math.floor(state.elapsed % 60);
  const rows = [
    ['Jobs finished', `${Math.min(state.stage, 4)} / 4`],
    ['Score', String(state.score)],
    ['Flight time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Fuel remaining', Math.round(state.flight.fuel) + '%'],
    ['Hull remaining', Math.max(0, Math.round(state.flight.hull)) + '%'],
    ['Pilot rating', state.rating],
  ];
  ctx.font = '600 20px system-ui, sans-serif';
  rows.forEach(([k, v], i) => {
    ctx.textAlign = 'left'; ctx.fillStyle = '#a9cfdd'; ctx.fillText(k, W / 2 - 240, 348 + i * 36);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff'; ctx.fillText(v, W / 2 + 240, 348 + i * 36);
  });
  ctx.textAlign = 'center';
  ctx.font = '900 28px system-ui, sans-serif'; ctx.fillStyle = PALETTE.gold;
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', W / 2, 622);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,26,38,0.5)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 64px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.font = '600 22px system-ui, sans-serif'; ctx.fillStyle = '#ffe1a8';
  ctx.fillText('Press P to resume · R to restart', W / 2, H / 2 + 38);
  ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#cfe8ef';
  CONTROLS.forEach(([k, v], i) => ctx.fillText(`${k} — ${v}`, W / 2, H / 2 + 84 + i * 24));
}

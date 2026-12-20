// Renderer: a hand-rolled perspective projection over the height field.
// Chase or cockpit camera, sorted terrain quads, billboarded palms, houses
// and boats, glowing mission rings, and a detailed seaplane in frame.

import { VIEW, PALETTE, clamp, lerp } from './config.js';
import { terrainHeight, groundColour, TREES, ROCKS, HOUSES, BOATS, RUNWAY, RINGS, BUOY, RAFT, LIGHTHOUSE, VOLCANO } from './terrain.js';

export function createRenderer(ctx) {
  const W = VIEW.width, H = VIEW.height;

  function makeCamera(f, mode) {
    const back = mode === 'cockpit' ? 0 : 46;
    const up = mode === 'cockpit' ? 3 : 14;
    return {
      x: f.x - Math.sin(f.heading) * back,
      z: f.z - Math.cos(f.heading) * back,
      y: f.y + up,
      heading: f.heading,
      pitch: f.pitch * 0.55,
      roll: f.roll * (mode === 'cockpit' ? 0.85 : 0.42),
      mode,
    };
  }

  function projector(cam) {
    const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
    const horizon = H * 0.46 + cam.pitch * 340;
    const cosR = Math.cos(-cam.roll), sinR = Math.sin(-cam.roll);
    return function project(x, y, z) {
      const dx = x - cam.x, dz = z - cam.z;
      const fwd = dx * sinH + dz * cosH;
      if (fwd < 4) return null;
      const right = dx * cosH - dz * sinH;
      let sx = W / 2 + (right / fwd) * VIEW.focal;
      let sy = horizon - ((y - cam.y) / fwd) * VIEW.focal;
      const ox = sx - W / 2, oy = sy - H / 2;
      sx = W / 2 + ox * cosR - oy * sinR;
      sy = H / 2 + ox * sinR + oy * cosR;
      return { x: sx, y: sy, fwd, scale: VIEW.focal / fwd };
    };
  }

  function drawSky(cam, t, dusk) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (dusk) { g.addColorStop(0, '#3a4a8a'); g.addColorStop(0.45, '#c96f4a'); g.addColorStop(0.62, '#f2b879'); }
    else { g.addColorStop(0, PALETTE.skyTop); g.addColorStop(0.42, PALETTE.skyMid); g.addColorStop(0.6, PALETTE.skyLow); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun disc with halo, fixed in the west so turns sweep it across.
    const sun = projector(cam)(cam.x - 6000, cam.y + (dusk ? 260 : 1500), cam.z + 2600);
    if (sun) {
      const halo = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 240);
      halo.addColorStop(0, dusk ? 'rgba(255,190,110,0.95)' : 'rgba(255,246,200,0.95)');
      halo.addColorStop(0.25, 'rgba(255,220,150,0.35)');
      halo.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = halo; ctx.fillRect(sun.x - 240, sun.y - 240, 480, 480);
      ctx.fillStyle = dusk ? '#ffb35c' : '#fff3c4';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, dusk ? 44 : 34, 0, Math.PI * 2); ctx.fill();
    }
    drawClouds(cam, t, dusk);
  }

  function drawClouds(cam, t, dusk) {
    const project = projector(cam);
    ctx.fillStyle = dusk ? 'rgba(255,205,170,0.75)' : 'rgba(255,255,255,0.82)';
    for (let i = 0; i < 42; i++) {
      const seed = Math.sin(i * 91.7) * 43758.5;
      const frac = seed - Math.floor(seed);
      const wx = cam.x + ((i * 1730 + t * 6) % 9000) - 4500;
      const wz = cam.z + ((i * 2610) % 9000) - 4500;
      const p = project(wx, 620 + frac * 260, wz);
      if (!p || p.fwd > 5200) continue;
      const s = Math.min(190, 26 * p.scale * 2.2);
      if (s < 6) continue;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, s, s * 0.32, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x - s * 0.45, p.y + s * 0.08, s * 0.6, s * 0.24, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + s * 0.5, p.y + s * 0.05, s * 0.66, s * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTerrain(cam, f, dusk) {
    const project = projector(cam);
    // Distant sea to the horizon.
    ctx.fillStyle = dusk ? '#7a5a6e' : PALETTE.seaDeep;
    const horizonY = H * 0.46 + cam.pitch * 340;
    ctx.fillRect(-80, horizonY - 30, W + 160, H - horizonY + 110);

    const cell = 115, radius = 2650;
    const gx = Math.round(f.x / cell), gz = Math.round(f.z / cell);
    const span = Math.ceil(radius / cell);
    const heights = new Map();
    const heightAt = (ix, iz) => {
      const key = ix + ':' + iz;
      let h = heights.get(key);
      if (h === undefined) { h = terrainHeight(ix * cell, iz * cell); heights.set(key, h); }
      return h;
    };
    const quads = [];
    for (let ix = gx - span; ix < gx + span; ix++) {
      for (let iz = gz - span; iz < gz + span; iz++) {
        const cx = ix * cell + cell / 2, cz = iz * cell + cell / 2;
        const dx = cx - cam.x, dz = cz - cam.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > radius) continue;
        const fwd = dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
        if (fwd < -cell) continue;
        quads.push({ ix, iz, dist });
      }
    }
    quads.sort((a, b) => b.dist - a.dist);
    for (const q of quads) {
      const x0 = q.ix * cell, z0 = q.iz * cell, x1 = x0 + cell, z1 = z0 + cell;
      const h00 = heightAt(q.ix, q.iz), h10 = heightAt(q.ix + 1, q.iz);
      const h11 = heightAt(q.ix + 1, q.iz + 1), h01 = heightAt(q.ix, q.iz + 1);
      const avg = (h00 + h10 + h11 + h01) / 4;
      const pts = [
        project(x0, Math.max(0, h00), z0), project(x1, Math.max(0, h10), z0),
        project(x1, Math.max(0, h11), z1), project(x0, Math.max(0, h01), z1),
      ];
      if (pts.some((p) => !p)) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      if (avg <= 0.4) {
        const depth = clamp(-avg / 26, 0, 1);
        ctx.fillStyle = dusk
          ? `rgb(${110 + depth * 30 | 0},${86 - depth * 18 | 0},${104 - depth * 10 | 0})`
          : `rgb(${47 - depth * 27 | 0},${163 - depth * 67 | 0},${160 - depth * 34 | 0})`;
      } else {
        const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / cell;
        const shade = clamp(0.55 + (h10 - h00) / 90 + (h01 - h00) / 140, 0, 1);
        ctx.fillStyle = groundColour(avg, slope, dusk ? shade * 0.72 : shade);
      }
      ctx.fill();
      if (avg > -2 && avg < 2.2) { // foam fringe at the waterline
        ctx.strokeStyle = 'rgba(234,250,244,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
  }

  function poly(project, points, fill) {
    const pts = points.map(([x, y, z]) => project(x, y, z));
    if (pts.some((p) => !p)) return false;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    return true;
  }

  function drawRunway(project, t) {
    const { x, z0, z1, width, alt } = RUNWAY;
    const y = alt + 0.6;
    poly(project, [[x - width / 2 - 14, y - 0.4, z0 - 60], [x + width / 2 + 14, y - 0.4, z0 - 60],
      [x + width / 2 + 14, y - 0.4, z1 + 60], [x - width / 2 - 14, y - 0.4, z1 + 60]], '#c9b489');
    poly(project, [[x - width / 2, y, z0], [x + width / 2, y, z0], [x + width / 2, y, z1], [x - width / 2, y, z1]], '#3c454c');
    // Threshold piano keys and centreline dashes.
    for (let i = -2; i <= 2; i++) {
      poly(project, [[x + i * 11 - 3, y + 0.3, z0 + 8], [x + i * 11 + 3, y + 0.3, z0 + 8],
        [x + i * 11 + 3, y + 0.3, z0 + 62], [x + i * 11 - 3, y + 0.3, z0 + 62]], '#f4f6f2');
    }
    for (let z = z0 + 110; z < z1 - 60; z += 92) {
      poly(project, [[x - 2.2, y + 0.3, z], [x + 2.2, y + 0.3, z], [x + 2.2, y + 0.3, z + 46], [x - 2.2, y + 0.3, z + 46]], '#f7ead2');
    }
    // Edge lights, blinking in sequence toward the threshold.
    for (let z = z0; z <= z1; z += 100) {
      for (const side of [-1, 1]) {
        const p = project(x + side * (width / 2 + 7), y + 2, z);
        if (!p) continue;
        const on = Math.sin(t * 4 - z * 0.02) > 0;
        ctx.fillStyle = on ? '#ffd76a' : '#9a8a5a';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.6 * p.scale, 1.2, 6), 0, Math.PI * 2); ctx.fill();
      }
    }
    // Windsack and hangar beside the strip.
    const sock = project(x + 95, alt + 16, z0 + 180);
    if (sock) {
      ctx.strokeStyle = '#e8e2d4'; ctx.lineWidth = Math.max(1.5, sock.scale);
      ctx.beginPath(); ctx.moveTo(sock.x, sock.y + 16 * sock.scale); ctx.lineTo(sock.x, sock.y); ctx.stroke();
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.moveTo(sock.x, sock.y);
      ctx.lineTo(sock.x + 22 * sock.scale, sock.y + 3 * sock.scale + Math.sin(t * 3) * 2);
      ctx.lineTo(sock.x, sock.y + 7 * sock.scale);
      ctx.closePath(); ctx.fill();
    }
    poly(project, [[x + 120, alt, 420], [x + 260, alt, 420], [x + 260, alt + 34, 420], [x + 120, alt + 34, 420]], '#7a4a3a');
    poly(project, [[x + 112, alt + 34, 412], [x + 268, alt + 34, 412], [x + 190, alt + 56, 412]], '#a33b2a');
  }

  function billboard(project, x, y, z) { return project(x, y, z); }

  function drawObjects(cam, f, t, dusk) {
    const project = projector(cam);
    const items = [];
    const push = (x, z, draw) => {
      const dx = x - cam.x, dz = z - cam.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 2400) items.push({ dist, draw });
    };
    for (const tree of TREES) push(tree.x, tree.z, () => drawTree(project, tree));
    for (const rock of ROCKS) push(rock.x, rock.z, () => drawRock(project, rock));
    for (const house of HOUSES) push(house.x, house.z, () => drawHouse(project, house));
    for (const boat of BOATS) push(boat.x, boat.z, () => drawBoat(project, boat, t));
    push(LIGHTHOUSE.x, LIGHTHOUSE.z, () => drawLighthouse(project, t, dusk));
    push(BUOY.x, BUOY.z, () => drawBuoy(project, t));
    push(RAFT.x, RAFT.z, () => drawRaft(project, t));
    push(VOLCANO.x, VOLCANO.z, () => drawVolcanoSmoke(project, t));
    items.sort((a, b) => b.dist - a.dist);
    for (const item of items) item.draw();
  }

  function drawTree(project, tree) {
    const base = billboard(project, tree.x, tree.h, tree.z);
    if (!base || base.scale < 0.05) return;
    const s = base.scale * tree.s;
    ctx.strokeStyle = '#6b4a33'; ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath(); ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + 3 * s, base.y - 14 * s, base.x + (tree.palm ? 6 : 0) * s, base.y - 24 * s);
    ctx.stroke();
    if (tree.palm) {
      ctx.strokeStyle = '#2f8f4e'; ctx.lineWidth = Math.max(1, 2 * s);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + tree.x * 0.01;
        ctx.beginPath();
        ctx.moveTo(base.x + 6 * s, base.y - 24 * s);
        ctx.quadraticCurveTo(base.x + 6 * s + Math.cos(a) * 13 * s, base.y - 30 * s,
          base.x + 6 * s + Math.cos(a) * 19 * s, base.y - 20 * s);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#2e6b3e';
      ctx.beginPath();
      ctx.moveTo(base.x - 11 * s, base.y - 12 * s);
      ctx.lineTo(base.x, base.y - 40 * s);
      ctx.lineTo(base.x + 11 * s, base.y - 12 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d8a52';
      ctx.beginPath();
      ctx.moveTo(base.x - 8 * s, base.y - 24 * s);
      ctx.lineTo(base.x, base.y - 48 * s);
      ctx.lineTo(base.x + 8 * s, base.y - 24 * s);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawRock(project, rock) {
    const p = billboard(project, rock.x, 0, rock.z);
    if (!p || p.scale < 0.05) return;
    const s = p.scale * rock.s;
    ctx.fillStyle = '#6e5a4c';
    ctx.beginPath();
    ctx.moveTo(p.x - 14 * s, p.y); ctx.lineTo(p.x - 5 * s, p.y - 10 * s);
    ctx.lineTo(p.x + 6 * s, p.y - 13 * s); ctx.lineTo(p.x + 15 * s, p.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(234,250,244,0.7)'; ctx.lineWidth = Math.max(1, s);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 18 * s, 3.4 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }

  function drawHouse(project, house) {
    const p = billboard(project, house.x, house.h, house.z);
    if (!p || p.scale < 0.04) return;
    const s = p.scale * house.s;
    const walls = ['#f2e3c2', '#f6cf9f', '#cfe3ee', '#f3d7d7'][Math.floor(house.hue * 4) % 4];
    ctx.fillStyle = walls;
    ctx.fillRect(p.x - 13 * s, p.y - 15 * s, 26 * s, 15 * s);
    ctx.fillStyle = house.hue > 0.5 ? '#b84a32' : '#7a5a44';
    ctx.beginPath();
    ctx.moveTo(p.x - 16 * s, p.y - 15 * s); ctx.lineTo(p.x, p.y - 27 * s); ctx.lineTo(p.x + 16 * s, p.y - 15 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(p.x - 8 * s, p.y - 11 * s, 5 * s, 6 * s);
    ctx.fillRect(p.x + 4 * s, p.y - 11 * s, 5 * s, 6 * s);
  }

  function drawBoat(project, boat, t) {
    const bob = Math.sin(t * 1.3 + boat.x) * 1.2;
    const p = billboard(project, boat.x, bob, boat.z);
    if (!p || p.scale < 0.04) return;
    const s = p.scale;
    ctx.fillStyle = '#8a4a34';
    ctx.beginPath();
    ctx.moveTo(p.x - 26 * s, p.y); ctx.lineTo(p.x + 26 * s, p.y);
    ctx.lineTo(p.x + 16 * s, p.y + 9 * s); ctx.lineTo(p.x - 16 * s, p.y + 9 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a4033'; ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 44 * s); ctx.stroke();
    ctx.fillStyle = 'rgba(247,234,210,0.95)';
    ctx.beginPath();
    ctx.moveTo(p.x + 2 * s, p.y - 43 * s); ctx.lineTo(p.x + 24 * s, p.y - 3 * s); ctx.lineTo(p.x + 2 * s, p.y - 3 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(234,250,244,0.65)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 10 * s, 32 * s, 4 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }

  function drawLighthouse(project, t, dusk) {
    const baseH = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
    const p = billboard(project, LIGHTHOUSE.x, baseH, LIGHTHOUSE.z);
    if (!p) return;
    const s = p.scale;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f4f0e6' : '#c93b2e';
      const w0 = (15 - i * 1.6) * s, w1 = (15 - (i + 1) * 1.6) * s;
      ctx.beginPath();
      ctx.moveTo(p.x - w0, p.y - i * 17 * s); ctx.lineTo(p.x + w0, p.y - i * 17 * s);
      ctx.lineTo(p.x + w1, p.y - (i + 1) * 17 * s); ctx.lineTo(p.x - w1, p.y - (i + 1) * 17 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#22303a';
    ctx.fillRect(p.x - 8 * s, p.y - 96 * s, 16 * s, 12 * s);
    const lampY = p.y - 90 * s;
    const beam = 0.5 + 0.5 * Math.sin(t * 0.9);
    const grad = ctx.createRadialGradient(p.x, lampY, 2, p.x, lampY, 90 * s + 30);
    grad.addColorStop(0, `rgba(255,224,130,${0.35 + beam * (dusk ? 0.55 : 0.25)})`);
    grad.addColorStop(1, 'rgba(255,224,130,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 120 * s - 30, lampY - 120 * s - 30, 240 * s + 60, 240 * s + 60);
    ctx.fillStyle = '#ffe082';
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2, 5 * s), 0, Math.PI * 2); ctx.fill();
  }

  function targetMarker(project, x, y, z, t, colour, label) {
    const p = project(x, y, z);
    if (!p) return;
    const pulse = 1 + Math.sin(t * 4) * 0.12;
    const r = clamp(46 * p.scale, 14, 90) * pulse;
    ctx.strokeStyle = colour; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.62, r * 0.21, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r * 0.9 - 16); ctx.lineTo(p.x - 8, p.y - r * 0.9 - 30); ctx.lineTo(p.x + 8, p.y - r * 0.9 - 30);
    ctx.closePath(); ctx.fill();
    if (label && p.scale > 0.12) {
      ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,30,40,0.65)';
      const w = ctx.measureText(label).width + 16;
      ctx.fillRect(p.x - w / 2, p.y - r * 0.9 - 58, w, 22);
      ctx.fillStyle = '#fff'; ctx.fillText(label, p.x, p.y - r * 0.9 - 42);
    }
  }

  function drawBuoy(project, t) {
    const p = billboard(project, BUOY.x, 0, BUOY.z);
    if (!p) return;
    const s = p.scale, bob = Math.sin(t * 2) * 2 * s;
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * s, p.y + bob); ctx.lineTo(p.x + 13 * s, p.y + bob);
    ctx.lineTo(p.x + 7 * s, p.y - 20 * s + bob); ctx.lineTo(p.x - 7 * s, p.y - 20 * s + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7ead2'; ctx.fillRect(p.x - 10 * s, p.y - 12 * s + bob, 20 * s, 5 * s);
    ctx.fillStyle = Math.sin(t * 5) > 0 ? '#ffd76a' : '#8a6a2a';
    ctx.beginPath(); ctx.arc(p.x, p.y - 26 * s + bob, Math.max(2, 4 * s), 0, Math.PI * 2); ctx.fill();
  }

  function drawRaft(project, t) {
    const p = billboard(project, RAFT.x, 0, RAFT.z);
    if (!p) return;
    const s = p.scale, bob = Math.sin(t * 1.7 + 2) * 2 * s;
    ctx.fillStyle = '#e8b13c';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + bob, 30 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c93b2e';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 4 * s + bob, 24 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f7ead2'; ctx.lineWidth = Math.max(1.4, 2.4 * s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 6 * s + bob); ctx.lineTo(p.x, p.y - 42 * s + bob); ctx.stroke();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 42 * s + bob);
    ctx.lineTo(p.x + 26 * s, p.y - 36 * s + bob + Math.sin(t * 6) * 2 * s);
    ctx.lineTo(p.x, p.y - 30 * s + bob);
    ctx.closePath(); ctx.fill();
    // Flare smoke rising from the raft.
    for (let i = 0; i < 5; i++) {
      const rise = ((t * 14 + i * 26) % 130);
      ctx.fillStyle = `rgba(255,110,70,${0.34 - rise / 420})`;
      ctx.beginPath();
      ctx.arc(p.x + Math.sin(t + i) * 6 * s + rise * 0.12 * s, p.y - (16 + rise) * s, (5 + rise * 0.16) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawVolcanoSmoke(project, t) {
    const topY = terrainHeight(VOLCANO.x, VOLCANO.z);
    const p = project(VOLCANO.x, topY, VOLCANO.z);
    if (!p) return;
    const s = p.scale;
    ctx.fillStyle = 'rgba(255,120,50,0.85)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 42 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const rise = ((t * 22 + i * 47) % 420);
      ctx.fillStyle = `rgba(240,238,235,${0.42 - rise / 1100})`;
      ctx.beginPath();
      ctx.arc(p.x + rise * 0.34 * s + Math.sin(i * 2.1 + t * 0.4) * 12 * s,
        p.y - rise * s, (16 + rise * 0.22) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRings(project, state, t) {
    RINGS.forEach((ring, i) => {
      const isNext = state.stage === 0 && state.ringIndex === i;
      const done = state.stage > 0 || state.ringIndex > i;
      if (done && state.stage !== 0) return;
      const rightX = Math.cos(ring.heading), rightZ = -Math.sin(ring.heading);
      const pts = [];
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        const p = project(
          ring.x + rightX * Math.cos(a) * ring.r,
          ring.y + Math.sin(a) * ring.r,
          ring.z + rightZ * Math.cos(a) * ring.r,
        );
        if (!p) return;
        pts.push(p);
      }
      const width = clamp(7 * pts[0].scale, 2, 15);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = done ? 'rgba(120,220,190,0.35)' : isNext ? 'rgba(255,197,61,0.32)' : 'rgba(46,230,200,0.28)';
      ctx.lineWidth = width * 2.6;
      ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
      ctx.strokeStyle = done ? '#7ddcbe' : isNext ? PALETTE.gold : PALETTE.teal;
      ctx.lineWidth = width;
      ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
      if (isNext) {
        const c = project(ring.x, ring.y, ring.z);
        if (c) {
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(`RING ${i + 1}`, c.x, c.y - ring.r * c.scale - 14);
          const bob = Math.sin(t * 4) * 5;
          ctx.fillStyle = PALETTE.gold;
          ctx.beginPath();
          ctx.moveTo(c.x, c.y - 12 + bob); ctx.lineTo(c.x - 10, c.y - 28 + bob); ctx.lineTo(c.x + 10, c.y - 28 + bob);
          ctx.closePath(); ctx.fill();
        }
      }
    });
  }

  function drawCrate(project, crate) {
    if (!crate) return;
    const p = project(crate.x, crate.y, crate.z);
    if (!p) return;
    const s = clamp(p.scale, 0.2, 2.4);
    ctx.strokeStyle = 'rgba(247,234,210,0.9)'; ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - 20 * s, p.y - 30 * s); ctx.lineTo(p.x, p.y - 6 * s);
    ctx.moveTo(p.x + 20 * s, p.y - 30 * s); ctx.lineTo(p.x, p.y - 6 * s);
    ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 30 * s, 24 * s, 10 * s, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(p.x - 11 * s, p.y - 7 * s, 22 * s, 17 * s);
    ctx.strokeStyle = '#5f3d22'; ctx.strokeRect(p.x - 11 * s, p.y - 7 * s, 22 * s, 17 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - 11 * s, p.y - 7 * s); ctx.lineTo(p.x + 11 * s, p.y + 10 * s);
    ctx.moveTo(p.x + 11 * s, p.y - 7 * s); ctx.lineTo(p.x - 11 * s, p.y + 10 * s);
    ctx.stroke();
  }

  // The seaplane, drawn large in chase view: cream fuselage, red wing,
  // twin floats, spinning prop disc, lit nav lights.
  function drawPlane(f, t, mode) {
    if (mode === 'cockpit') { drawCockpitNose(f, t); return; }
    const cx = W / 2, cy = H * 0.60 - f.pitch * 90;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(f.roll * 0.92);
    const squash = 1 - Math.abs(f.pitch) * 0.35;
    ctx.scale(1, squash);
    // Soft shadow blob is skipped in the air; exhaust puffs instead.
    for (let i = 0; i < 4; i++) {
      const drift = ((t * 90 + i * 34) % 136);
      ctx.fillStyle = `rgba(240,244,246,${0.20 - drift / 800})`;
      ctx.beginPath(); ctx.arc(-drift * 0.4, 26 + drift * 0.32, 5 + drift * 0.12, 0, Math.PI * 2); ctx.fill();
    }
    // Tailplane and fin.
    ctx.fillStyle = PALETTE.hullRed;
    ctx.beginPath();
    ctx.moveTo(-86, 34); ctx.lineTo(86, 34); ctx.lineTo(64, 52); ctx.lineTo(-64, 52);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, 40); ctx.lineTo(0, -34); ctx.lineTo(13, 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath(); ctx.arc(2, 8, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath(); ctx.arc(2, 8, 5, 0, Math.PI * 2); ctx.fill();
    // Main wing with red tips and cream stripes.
    const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
    wingGrad.addColorStop(0, '#a52f24'); wingGrad.addColorStop(0.18, PALETTE.hullRed);
    wingGrad.addColorStop(0.5, '#e0523f'); wingGrad.addColorStop(0.82, PALETTE.hullRed);
    wingGrad.addColorStop(1, '#a52f24');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-262, -6); ctx.quadraticCurveTo(-120, -30, 0, -28);
    ctx.quadraticCurveTo(120, -30, 262, -6); ctx.lineTo(246, 16);
    ctx.quadraticCurveTo(110, 2, 0, 4); ctx.quadraticCurveTo(-110, 2, -246, 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(247,234,210,0.9)';
    ctx.fillRect(-196, -17, 34, 9); ctx.fillRect(162, -17, 34, 9);
    // Aileron hint lines.
    ctx.strokeStyle = 'rgba(90,25,18,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-238, 8); ctx.lineTo(-150, -2); ctx.moveTo(238, 8); ctx.lineTo(150, -2); ctx.stroke();
    // Fuselage.
    const bodyGrad = ctx.createLinearGradient(0, -44, 0, 62);
    bodyGrad.addColorStop(0, '#fff6e0'); bodyGrad.addColorStop(0.55, PALETTE.cream); bodyGrad.addColorStop(1, '#d9bd8f');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.bezierCurveTo(34, -52, 42, -8, 34, 34);
    ctx.bezierCurveTo(28, 58, 14, 68, 0, 68);
    ctx.bezierCurveTo(-14, 68, -28, 58, -34, 34);
    ctx.bezierCurveTo(-42, -8, -34, -52, 0, -58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.hullRed;
    ctx.fillRect(-35, 30, 70, 9);
    // Canopy glass with sky reflection.
    const glass = ctx.createLinearGradient(0, -46, 0, 6);
    glass.addColorStop(0, '#bfe9ff'); glass.addColorStop(0.6, '#4d94c4'); glass.addColorStop(1, '#2c5f86');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.bezierCurveTo(22, -42, 26, -14, 20, 4);
    ctx.lineTo(-20, 4);
    ctx.bezierCurveTo(-26, -14, -22, -42, 0, -46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-8, -30, 6, 15, 0.35, 0, Math.PI * 2); ctx.fill();
    // Engine cowling and prop disc ahead of the nose.
    ctx.fillStyle = '#31424e';
    ctx.beginPath(); ctx.ellipse(0, -56, 21, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,235,242,0.20)';
    ctx.beginPath(); ctx.ellipse(0, -58, 86, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,58,0.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    const blade = t * (14 + f.throttle * 46);
    for (let i = 0; i < 3; i++) {
      const a = blade + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, -58 + Math.sin(a) * 3);
      ctx.lineTo(Math.cos(a) * 82, -58 + Math.sin(a) * 28);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(0, -58, 7, 0, Math.PI * 2); ctx.fill();
    // Floats and struts.
    ctx.strokeStyle = '#5a6a72'; ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 24, 44); ctx.lineTo(side * 62, 86);
      ctx.moveTo(side * 10, 58); ctx.lineTo(side * 62, 86);
      ctx.stroke();
      const floatGrad = ctx.createLinearGradient(0, 78, 0, 104);
      floatGrad.addColorStop(0, '#f7ead2'); floatGrad.addColorStop(1, '#c9a877');
      ctx.fillStyle = floatGrad;
      ctx.beginPath();
      ctx.moveTo(side * 62 - 52, 96);
      ctx.quadraticCurveTo(side * 62, 78, side * 62 + 54, 92);
      ctx.quadraticCurveTo(side * 62, 106, side * 62 - 40, 104);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.hullRed;
      ctx.fillRect(side * 62 - 46, 90, 92, 5);
    }
    // Nav lights: red port, green starboard, white tail strobe.
    const blink = Math.sin(t * 6) > 0.55;
    ctx.fillStyle = '#ff4a3c'; ctx.beginPath(); ctx.arc(-258, 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#37e08a'; ctx.beginPath(); ctx.arc(258, 2, 6, 0, Math.PI * 2); ctx.fill();
    if (blink) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 52, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function drawCockpitNose(f, t) {
    ctx.save();
    ctx.translate(W / 2, H);
    ctx.rotate(f.roll * 0.12);
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(-330, 0); ctx.quadraticCurveTo(-190, -118, 0, -128);
    ctx.quadraticCurveTo(190, -118, 330, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.hullRed; ctx.fillRect(-330, -34, 660, 12);
    ctx.fillStyle = 'rgba(220,235,242,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -126, 240, 64, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,58,0.6)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    const blade = t * (14 + f.throttle * 46);
    for (let i = 0; i < 3; i++) {
      const a = blade + i * Math.PI * 2 / 3;
      ctx.beginPath(); ctx.moveTo(0, -126);
      ctx.lineTo(Math.cos(a) * 232, -126 + Math.sin(a) * 60); ctx.stroke();
    }
    ctx.restore();
  }

  return {
    draw(state) {
      const f = state.flight, t = state.time, dusk = state.dusk;
      const cam = makeCamera(f, state.camera);
      const project = projector(cam);
      drawSky(cam, t, dusk);
      drawTerrain(cam, f, dusk);
      drawRunway(project, t);
      drawObjects(cam, f, t, dusk);
      if (state.stage === 0) drawRings(project, state, t);
      if (state.stage === 1) targetMarker(project, BUOY.x, 6, BUOY.z, t, '#ff8a3c', 'DROP ZONE');
      if (state.stage === 2) targetMarker(project, RAFT.x, 6, RAFT.z, t, '#ff5a3c', 'RESCUE');
      if (state.stage === 3) targetMarker(project, RUNWAY.x, RUNWAY.alt + 4, RUNWAY.z0 + 90, t, PALETTE.gold, 'RUNWAY 36');
      drawCrate(project, state.crate);
      drawPlane(f, t, state.camera);
      // Speed streaks at high velocity.
      if (f.speed > 96 && !state.paused) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + t * 0.7;
          const r0 = 330 + (i * 37) % 160;
          ctx.beginPath();
          ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
          ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 56), H / 2 + Math.sin(a) * (r0 + 56) * 0.62);
          ctx.stroke();
        }
      }
      // Vignette.
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,24,34,0.34)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      if (state.flash > 0) {
        ctx.fillStyle = `rgba(255,90,60,${state.flash * 0.28})`;
        ctx.fillRect(0, 0, W, H);
      }
    },
  };
}

export { lerp };

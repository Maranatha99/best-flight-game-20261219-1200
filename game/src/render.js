// Rendering: pseudo-3D chase view over a projected terrain mesh.
// Sky, volcano island, rice terraces, lakes, pine forest, villages,
// fire fronts with target rings, the seaplane, lit HUD instruments,
// minimap and every screen. All art is drawn in code; no assets.

import { LAKES, MISSIONS, PLANE, VIEW, WORLD } from './config.js';
import { BUOYS, HOUSES, TREES, VENT, elevation, terrainColor, terrainKind } from './world.js';
import { activeFires, dropPrediction, hullMax, tankMax, targetFire } from './state.js';
import { clamp, lerp, TAU } from './random.js';

const W = VIEW.w, H = VIEW.h;
const FOCAL = 660;
const INK = '#f4ead2';
const AMBER = '#ffb84d';
const PANEL = 'rgba(8,34,40,0.78)';
const PANEL_EDGE = 'rgba(255,184,77,0.55)';

// Clickable regions (logical px), shared with main.js input routing.
export const UI = {
  start: { x: 490, y: 596, w: 300, h: 54 },
  difficulty: [0, 1, 2].map((i) => ({ x: 340 + i * 208, y: 528, w: 192, h: 46 })),
  upgrade: [0, 1, 2].map((i) => ({ x: 190 + i * 308, y: 300, w: 284, h: 210 })),
  resume: { x: 490, y: 430, w: 300, h: 50 },
  restart: { x: 490, y: 500, w: 300, h: 50 },
};

// ---- camera ------------------------------------------------------------

function makeCamera(s) {
  const p = s.plane;
  const fx = Math.sin(p.heading), fy = -Math.cos(p.heading);
  const rx = Math.cos(p.heading), ry = Math.sin(p.heading);
  const cam = {
    x: p.x - fx * 105, y: p.y - fy * 105, alt: p.alt + 62,
    fx, fy, rx, ry,
    horizon: 318 + p.pitch * 240,
    roll: -p.bank * 0.32,
  };
  cam.project = (x, y, alt) => {
    const dx = x - cam.x, dy = y - cam.y;
    const side = dx * rx + dy * ry;
    const fwd = dx * fx + dy * fy;
    if (fwd < 24) return null;
    let sx = W / 2 + (side / fwd) * FOCAL;
    let sy = cam.horizon - ((alt - cam.alt) / fwd) * FOCAL;
    // Roll the whole world around screen centre as the plane banks.
    const cx = W / 2, cy = 400;
    const cos = Math.cos(cam.roll), sin = Math.sin(cam.roll);
    const ox = sx - cx, oy = sy - cy;
    sx = cx + ox * cos - oy * sin;
    sy = cy + ox * sin + oy * cos;
    return { x: sx, y: sy, z: fwd, scale: FOCAL / fwd };
  };
  return cam;
}

// ---- small drawing helpers ----------------------------------------------

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size = 16, color = INK, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  text(ctx, label, x, y + h / 2, 13, '#bfe3dd', 'left', 700);
  const bx = x + 52, bw = w - 52;
  ctx.beginPath(); ctx.roundRect(bx, y, bw, h, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx, y, bw * clamp(frac, 0, 1), h, 5);
  ctx.fillStyle = color; ctx.fill();
  text(ctx, value, bx + bw - 6, y + h / 2, 12, '#10222a', 'right', 800);
}

const compassName = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];

// ---- sky, sun, clouds ----------------------------------------------------

function drawSky(ctx, s, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2e7fb8');
  grad.addColorStop(0.42, '#7ec3dd');
  grad.addColorStop(0.58, '#cfe8d8');
  grad.addColorStop(0.66, '#f6d9a0');
  grad.addColorStop(1, '#1d6f83');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun fixed in the north-east; slides across the sky as you turn.
  const sunAz = 0.7;
  let rel = sunAz - s.plane.heading;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  if (Math.abs(rel) < 1.5) {
    const sx = W / 2 + Math.tan(rel) * FOCAL;
    const sy = cam.horizon - 235;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 190);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,214,130,0.55)');
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, TAU);
    ctx.fillStyle = '#fff3c4'; ctx.fill();
  }

  // Clouds: seeded puffs at altitude, projected like everything else.
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  for (let i = 0; i < 46; i++) {
    const cx = Math.sin(i * 127.1) * 2400;
    const cy = Math.cos(i * 311.7) * 2400 - 100;
    const pt = cam.project(cx, cy, 760 + (i % 5) * 90);
    if (!pt || pt.x < -260 || pt.x > W + 260 || pt.y < -80 || pt.y > cam.horizon + 40) continue;
    const r = clamp(40 * pt.scale * 2.0, 10, 88);
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.8, 0.18, 0.66], [0.85, 0.14, 0.72], [0.2, -0.3, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(pt.x + ox * r, pt.y + oy * r, r * rr, r * rr * 0.42, 0, 0, TAU);
      ctx.fill();
    }
  }
}

// ---- terrain mesh ---------------------------------------------------------

function drawTerrain(ctx, s, cam) {
  // Geometric row distances: dense near the plane, sparse at the horizon.
  const rows = [];
  let d = 42;
  while (d < 3400) { rows.push(d); d *= 1.16; }
  rows.push(3400);
  const COLS = 26;
  const grid = rows.map((dist) => {
    const half = dist * 1.55 + 60;
    const row = [];
    for (let c = 0; c <= COLS; c++) {
      const side = -half + (c / COLS) * half * 2;
      const x = cam.x + cam.fx * dist + cam.rx * side;
      const y = cam.y + cam.fy * dist + cam.ry * side;
      const e = elevation(x, y);
      row.push({ x, y, e, pt: cam.project(x, y, Math.max(e, 0)) });
    }
    return row;
  });

  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) {
      const a = grid[r][c], b = grid[r][c + 1], e2 = grid[r + 1][c + 1], f = grid[r + 1][c];
      if (!a.pt || !b.pt || !e2.pt || !f.pt) continue;
      const mx = (a.x + e2.x) / 2, my = (a.y + e2.y) / 2, me = (a.e + e2.e) / 2;
      // Cheap slope light: faces rising toward the camera catch the sun.
      const shade = clamp(0.86 + (f.e - a.e) / 130 + (b.e - a.e) / 260, 0.62, 1.14);
      ctx.beginPath();
      ctx.moveTo(a.pt.x, a.pt.y);
      ctx.lineTo(b.pt.x, b.pt.y);
      ctx.lineTo(e2.pt.x, e2.pt.y);
      ctx.lineTo(f.pt.x, f.pt.y);
      ctx.closePath();
      ctx.fillStyle = terrainColor(mx, my, me, shade);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.4; ctx.stroke();
      // Water sparkle: deterministic glints that crawl with time.
      const kind = terrainKind(mx, my, me);
      if ((kind === 'lake' || kind === 'sea') && r < 16) {
        const glint = Math.sin(mx * 0.11 + my * 0.07 + s.t * 2.4);
        if (glint > 0.86) {
          ctx.fillStyle = 'rgba(255,255,230,0.5)';
          const gx = (a.pt.x + e2.pt.x) / 2, gy = (a.pt.y + e2.pt.y) / 2;
          ctx.fillRect(gx - 7, gy - 1, 14, 2);
        }
      }
    }
  }
}

// ---- scenery + fires + particles -----------------------------------------

function drawObjects(ctx, s, cam) {
  const items = [];
  const add = (x, y, alt, draw) => {
    const pt = cam.project(x, y, alt);
    if (pt && pt.x > -220 && pt.x < W + 220 && pt.y > -160 && pt.y < H + 120) {
      items.push({ z: pt.z, pt, draw });
    }
  };

  for (const t of TREES) {
    add(t.x, t.y, t.e, (pt) => {
      if (pt.z < 170) return;
      const hgt = clamp(26 * t.s * pt.scale, 2, 42);
      if (hgt < 3) return;
      ctx.fillStyle = 'rgba(60,40,24,0.9)';
      ctx.fillRect(pt.x - hgt * 0.03, pt.y - hgt * 0.22, hgt * 0.06, hgt * 0.22);
      ctx.fillStyle = t.hue < 0.5 ? '#1d5c33' : '#276b3a';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - hgt);
      ctx.lineTo(pt.x - hgt * 0.3, pt.y - hgt * 0.18);
      ctx.lineTo(pt.x + hgt * 0.3, pt.y - hgt * 0.18);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(90,180,90,0.55)';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - hgt);
      ctx.lineTo(pt.x - hgt * 0.17, pt.y - hgt * 0.52);
      ctx.lineTo(pt.x + hgt * 0.17, pt.y - hgt * 0.52);
      ctx.closePath(); ctx.fill();
    });
  }

  for (const hse of HOUSES) {
    add(hse.x, hse.y, hse.e, (pt) => {
      if (pt.z < 200) return;
      const w = clamp(30 * hse.s * pt.scale, 2, 34);
      if (w < 4) return;
      ctx.fillStyle = '#e8dcc2';
      ctx.fillRect(pt.x - w / 2, pt.y - w * 0.42, w, w * 0.42);
      ctx.fillStyle = hse.roof < 0.5 ? '#a34a2e' : '#7c4a2d';
      ctx.beginPath();
      ctx.moveTo(pt.x - w * 0.62, pt.y - w * 0.42);
      ctx.lineTo(pt.x, pt.y - w * 0.78);
      ctx.lineTo(pt.x + w * 0.62, pt.y - w * 0.42);
      ctx.closePath(); ctx.fill();
    });
  }

  for (const b of BUOYS) {
    add(b.x, b.y, 10, (pt) => {
      if (pt.z < 150) return;
      const r = clamp(5 * pt.scale, 1.5, 6);
      ctx.beginPath(); ctx.arc(pt.x, pt.y - r * 0.4, r, 0, TAU);
      ctx.fillStyle = '#ff7a26'; ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(pt.x - r, pt.y - r * 0.55, r * 2, r * 0.3);
    });
  }

  // Lake name labels — the map you learn by flying it.
  for (const lake of LAKES) {
    add(lake.x, lake.y, lake.level + 6, (pt) => {
      if (pt.z > 1900 || pt.z < 520) return;
      text(ctx, lake.name, pt.x, pt.y, clamp(15 * pt.scale * 2.4, 11, 19), 'rgba(230,250,255,0.92)', 'center', 700);
    });
  }

  // Volcano smoke column, always breathing.
  add(VENT.x, VENT.y, VENT.e, (pt) => {
    for (let i = 0; i < 9; i++) {
      const rise = ((s.t * 14 + i * 34) % 300);
      const drift = rise * 0.55;
      const px = pt.x + drift * pt.scale * Math.sin(s.wind.dir - s.plane.heading);
      const py = pt.y - rise * pt.scale;
      const r = (16 + rise * 0.16) * pt.scale;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.62, 0, 0, TAU);
      ctx.fillStyle = `rgba(235,232,228,${0.34 - rise / 1100})`;
      ctx.fill();
    }
  });

  // Fire fronts.
  const target = targetFire(s);
  for (const f of s.fires) {
    const fe = elevation(f.x, f.y);
    add(f.x, f.y, fe, (pt) => drawFire(ctx, s, cam, f, fe, pt, target && target.fire === f));
  }

  // Rain cell: a grey curtain where the monsoon is already helping.
  add(s.rainCell.x, s.rainCell.y, 320, (pt) => {
    if (pt.z > 2600) return;
    const w = s.rainCell.r * pt.scale;
    const grad = ctx.createLinearGradient(0, pt.y - w * 0.5, 0, pt.y + w * 0.55);
    grad.addColorStop(0, 'rgba(70,90,110,0.26)');
    grad.addColorStop(1, 'rgba(120,160,190,0.12)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, w, w * 0.52, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,230,255,0.35)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) {
      const rx = pt.x + Math.sin(i * 39.7 + Math.floor(s.t * 9)) * w * 0.85;
      const ry = pt.y + ((i * 53 + s.t * 260) % Math.max(20, w * 0.8)) - w * 0.1;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 13); ctx.stroke();
    }
  });

  // Particles (spray, splash, steam, smoke, droplets).
  for (const ptcl of s.particles) {
    add(ptcl.x, ptcl.y, ptcl.alt, (pt) => {
      const lifeFrac = 1 - ptcl.life / ptcl.maxLife;
      const r = clamp(ptcl.size * pt.scale * (ptcl.kind === 'smoke' ? 2.6 : 1.15), 1, 30);
      const colors = {
        spray: `rgba(230,248,255,${0.75 * lifeFrac})`,
        splash: `rgba(190,235,255,${0.8 * lifeFrac})`,
        droplet: `rgba(150,220,255,${0.85 * lifeFrac})`,
        steam: `rgba(245,248,248,${0.5 * lifeFrac})`,
        smoke: `rgba(52,48,48,${0.4 * lifeFrac})`,
      };
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, TAU);
      ctx.fillStyle = colors[ptcl.kind] || colors.spray;
      ctx.fill();
    });
  }

  // Falling water load: a blue-white cascade with a bright core.
  for (const d of s.dropsInFlight) {
    add(d.x, d.y, d.alt, (pt) => {
      const w = clamp(46 * pt.scale, 6, 90);
      const grad = ctx.createLinearGradient(pt.x, pt.y - w * 1.7, pt.x, pt.y + w * 0.4);
      grad.addColorStop(0, 'rgba(170,225,255,0.15)');
      grad.addColorStop(1, 'rgba(220,245,255,0.92)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y - w * 0.55, w * 0.62, w * 1.15, 0, 0, TAU);
      ctx.fill();
    });
  }

  items.sort((a, b) => b.z - a.z);
  for (const item of items) item.draw(item.pt);
}

function drawFire(ctx, s, cam, f, fe, pt, isTarget) {
  const r = f.radius * pt.scale;
  // Scorched earth.
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, r * 0.95, r * 0.34, 0, 0, TAU);
  ctx.fillStyle = f.out ? 'rgba(40,36,32,0.6)' : 'rgba(26,18,14,0.72)';
  ctx.fill();
  if (f.out) {
    text(ctx, '✓ ' + f.name, pt.x, pt.y - r * 0.5 - 8, 13, '#9fe8b0', 'center', 700);
    return;
  }
  // Target ring on the ground + light beam for the tracked front.
  if (isTarget) {
    const pulse = 1 + Math.sin(s.t * 4) * 0.06;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, r * 1.55 * pulse, r * 0.55 * pulse, 0, 0, TAU);
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = -s.t * 46;
    ctx.stroke();
    ctx.setLineDash([]);
    const beam = ctx.createLinearGradient(0, pt.y - 340 * pt.scale, 0, pt.y);
    beam.addColorStop(0, 'rgba(255,211,77,0)');
    beam.addColorStop(1, 'rgba(255,211,77,0.16)');
    ctx.fillStyle = beam;
    ctx.fillRect(pt.x - r * 0.22, pt.y - 300 * pt.scale, r * 0.44, 300 * pt.scale);
  }
  // Flame wall: layered animated tongues.
  const flameH = clamp((46 + f.intensity * 0.85) * pt.scale, 6, 190);
  for (let layer = 0; layer < 3; layer++) {
    const colors = ['rgba(214,64,16,0.92)', 'rgba(244,124,24,0.95)', 'rgba(255,196,64,0.97)'];
    ctx.fillStyle = colors[layer];
    ctx.beginPath();
    const width = r * (1.05 - layer * 0.24);
    const height = flameH * (1 - layer * 0.24);
    ctx.moveTo(pt.x - width, pt.y);
    const tongues = 9;
    for (let i = 0; i <= tongues; i++) {
      const tx = pt.x - width + (i / tongues) * width * 2;
      const flicker = 0.72 + 0.38 * Math.sin(s.t * 11 + f.phase + i * 1.7 + layer * 2.1);
      const edge = 1 - Math.abs(i / tongues - 0.5) * 1.15;
      ctx.lineTo(tx, pt.y - height * flicker * Math.max(0.25, edge));
      if (i < tongues) ctx.lineTo(tx + width / tongues, pt.y - height * 0.32);
    }
    ctx.lineTo(pt.x + width, pt.y);
    ctx.closePath(); ctx.fill();
  }
  // Label + intensity.
  if (pt.z < 2300) {
    const labelY = pt.y - flameH - 26;
    text(ctx, `${isTarget ? '◎ ' : ''}${f.name}`, pt.x, labelY, 14, isTarget ? '#ffd34d' : '#ffd9b0', 'center', 800);
    const bw = 104;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(pt.x - bw / 2, labelY + 11, bw, 7);
    ctx.fillStyle = f.intensity > 78 ? '#ff4444' : '#ff8a2a';
    ctx.fillRect(pt.x - bw / 2, labelY + 11, bw * (f.intensity / 100), 7);
  }
}

// ---- the seaplane ----------------------------------------------------------
// Detailed rear-chase sprite drawn in code: high wing with orange tips,
// twin pontoons on struts, riveted fuselage, canopy with pilot, tail
// feathers, spinning prop blur at the nose, belly tank gauge, nav lights.

function drawPlane(ctx, s) {
  const p = s.plane;
  const cx = W / 2 + Math.sin(s.t * 1.7) * 3;
  const cy = 508 - p.pitch * 110 + Math.sin(s.t * 2.3) * 2.5;
  const scale = 0.84;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.bank * 0.62);
  ctx.scale(scale, scale * 0.66);

  // Soft shadow blob on the ground far below is handled by terrain;
  // here: prop wash shimmer behind the tail.
  if (p.throttle > 0.25) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.ellipse(0, 118, 58 + p.throttle * 40, 26, 0, 0, TAU);
    ctx.fill();
  }

  // Pontoons + struts (drawn first, behind wing).
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#5a6a72';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 52, 6); ctx.lineTo(side * 88, 66);
    ctx.moveTo(side * 118, -6); ctx.lineTo(side * 92, 66);
    ctx.stroke();
    // Pontoon body: long teardrop, orange top, white hull.
    const grad = ctx.createLinearGradient(side * 88 - 17, 0, side * 88 + 17, 0);
    grad.addColorStop(0, '#c8d4d8'); grad.addColorStop(0.5, '#ffffff'); grad.addColorStop(1, '#9fb2ba');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(side * 88, 82, 17, 52, side * 0.06, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f26d21';
    ctx.beginPath();
    ctx.ellipse(side * 88, 52, 16, 26, side * 0.06, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#20404c';
    ctx.fillRect(side * 88 - 15, 96, 30, 5); // step
  }
  // Cross struts between pontoons.
  ctx.strokeStyle = '#5a6a72'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-88, 70); ctx.lineTo(88, 70); ctx.stroke();

  // Main wing: long tapered high wing, orange tips, panel lines.
  const wingGrad = ctx.createLinearGradient(0, -58, 0, -8);
  wingGrad.addColorStop(0, '#ffffff'); wingGrad.addColorStop(0.55, '#e9f0f2'); wingGrad.addColorStop(1, '#b9c9cf');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-252, -34); ctx.lineTo(-236, -58); ctx.lineTo(236, -58); ctx.lineTo(252, -34);
  ctx.lineTo(120, -14); ctx.lineTo(-120, -14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(32,64,76,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#f26d21';
    ctx.beginPath();
    ctx.moveTo(side * 252, -34); ctx.lineTo(side * 236, -58); ctx.lineTo(side * 196, -58); ctx.lineTo(side * 208, -22);
    ctx.closePath(); ctx.fill();
    // Aileron + flap hinge lines, rivet rows.
    ctx.strokeStyle = 'rgba(32,64,76,0.4)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(side * 128, -20); ctx.lineTo(side * 228, -30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 60, -17); ctx.lineTo(side * 124, -19); ctx.stroke();
    ctx.fillStyle = 'rgba(32,64,76,0.35)';
    for (let i = 0; i < 7; i++) ctx.fillRect(side * (70 + i * 24) - 1, -50, 2, 2);
  }
  text(ctx, 'TIRTA-1', -150, -38, 19, '#20404c', 'center', 900);
  text(ctx, 'PK-TIR', 150, -38, 15, '#20404c', 'center', 800);
  // Nav lights: port red, starboard green, blinking strobe.
  const blink = (s.t % 1.1) < 0.12;
  ctx.beginPath(); ctx.arc(-250, -36, blink ? 7 : 4.5, 0, TAU);
  ctx.fillStyle = '#ff3b30'; ctx.fill();
  ctx.beginPath(); ctx.arc(250, -36, blink ? 7 : 4.5, 0, TAU);
  ctx.fillStyle = '#2ee66b'; ctx.fill();

  // Fuselage receding to the nose.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, '#aebec5'); bodyGrad.addColorStop(0.32, '#ffffff');
  bodyGrad.addColorStop(0.62, '#f2f6f7'); bodyGrad.addColorStop(1, '#93a8b1');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-30, -118);           // nose / cowling top
  ctx.quadraticCurveTo(0, -132, 30, -118);
  ctx.quadraticCurveTo(48, -60, 44, 6);
  ctx.quadraticCurveTo(40, 78, 17, 122);   // tail cone
  ctx.lineTo(-17, 122);
  ctx.quadraticCurveTo(-40, 78, -44, 6);
  ctx.quadraticCurveTo(-48, -60, -30, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(32,64,76,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Orange cheatline + teal belly.
  ctx.fillStyle = '#f26d21';
  ctx.beginPath();
  ctx.moveTo(-45, -6); ctx.quadraticCurveTo(0, 8, 45, -6);
  ctx.lineTo(43, 12); ctx.quadraticCurveTo(0, 26, -43, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#14606e';
  ctx.beginPath();
  ctx.moveTo(-38, 44); ctx.quadraticCurveTo(0, 58, 38, 44);
  ctx.quadraticCurveTo(34, 92, 16, 122); ctx.lineTo(-16, 122);
  ctx.quadraticCurveTo(-34, 92, -38, 44);
  ctx.closePath(); ctx.fill();

  // Canopy with pilot silhouette + glint.
  const canopy = ctx.createLinearGradient(-26, -108, 26, -58);
  canopy.addColorStop(0, '#9fd8e8'); canopy.addColorStop(0.5, '#2c6e8c'); canopy.addColorStop(1, '#173f57');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -82, 27, 34, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,32,40,0.9)';
  ctx.beginPath(); ctx.arc(0, -88, 11, 0, TAU); ctx.fill();      // helmet
  ctx.fillRect(-13, -78, 26, 16);                                 // shoulders
  ctx.fillStyle = '#ffb84d';
  ctx.fillRect(-11, -96, 22, 5);                                  // helmet stripe
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-11, -98, 7, 15, 0.5, 0, TAU); ctx.fill();

  // Engine cowling + prop blur at the nose.
  ctx.fillStyle = '#20404c';
  ctx.beginPath(); ctx.ellipse(0, -120, 30, 17, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f26d21';
  ctx.beginPath(); ctx.ellipse(0, -120, 12, 8, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.translate(0, -122);
  ctx.rotate(p.propPhase);
  ctx.fillStyle = 'rgba(30,40,48,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 96, 15, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(30,40,48,0.34)';
  ctx.beginPath(); ctx.ellipse(0, 0, 92, 7, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -122, 7, 0, TAU);
  ctx.fillStyle = '#d7e2e6'; ctx.fill();

  // Tail feathers (closest to camera): stabiliser + fin with wave logo.
  ctx.fillStyle = '#e9f0f2';
  ctx.beginPath();
  ctx.moveTo(-104, 112); ctx.lineTo(-92, 96); ctx.lineTo(92, 96); ctx.lineTo(104, 112);
  ctx.lineTo(30, 126); ctx.lineTo(-30, 126);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(32,64,76,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#f26d21';
    ctx.beginPath();
    ctx.moveTo(side * 104, 112); ctx.lineTo(side * 92, 96); ctx.lineTo(side * 72, 96); ctx.lineTo(side * 80, 118);
    ctx.closePath(); ctx.fill();
  }
  const finGrad = ctx.createLinearGradient(0, 34, 0, 124);
  finGrad.addColorStop(0, '#f26d21'); finGrad.addColorStop(1, '#c94f12');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(-7, 124); ctx.lineTo(-6, 44); ctx.quadraticCurveTo(0, 32, 9, 44);
  ctx.lineTo(13, 124);
  ctx.closePath(); ctx.fill();
  // White wave (tirta = water) on the fin.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 84);
  ctx.quadraticCurveTo(1, 74, 6, 84);
  ctx.quadraticCurveTo(10, 92, 13, 86);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4, 100);
  ctx.quadraticCurveTo(1, 90, 6, 100);
  ctx.stroke();

  // Belly tank gauge: a lit strip under the fuselage showing the load.
  const frac = p.tank / tankMax(s);
  ctx.fillStyle = 'rgba(10,30,38,0.85)';
  ctx.beginPath(); ctx.roundRect(-34, 130, 68, 11, 5); ctx.fill();
  ctx.fillStyle = frac > 0.92 ? '#53e0ff' : '#2aa8c8';
  ctx.beginPath(); ctx.roundRect(-32, 132, 64 * frac, 7, 3); ctx.fill();
  text(ctx, 'TANK', 0, 152, 10, '#bfe3dd', 'center', 800);

  // Scoop spray streaming off the pontoons / drop cascade from the belly.
  if (p.scooping) {
    ctx.fillStyle = 'rgba(235,250,255,0.75)';
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const t = ((s.t * 3 + i * 0.37) % 1);
      ctx.beginPath();
      ctx.arc(side * (88 + t * 46), 104 + t * 54, 3 + t * 7, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---- HUD -------------------------------------------------------------------

function drawHud(ctx, s, cam) {
  const p = s.plane;
  const deg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;

  // Compass tape, top centre.
  panel(ctx, W / 2 - 230, 14, 460, 44, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W / 2 - 222, 18, 444, 36, 8); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const heading = ((Math.round(deg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (heading - deg > 180 ? heading - deg - 360 : heading - deg < -180 ? heading - deg + 360 : heading - deg) * 2.85;
    if (heading % 45 === 0) {
      text(ctx, compassName(heading), x, 32, 17, heading === 0 ? '#ff7a6b' : INK, 'center', 900);
    } else if (heading % 15 === 0) {
      text(ctx, String(heading).padStart(3, '0'), x, 33, 11, '#9fc6c0', 'center', 700);
    } else {
      ctx.fillStyle = 'rgba(244,234,210,0.5)';
      ctx.fillRect(x - 0.75, 44, 1.5, 7);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 58); ctx.lineTo(W / 2 + 8, 58); ctx.lineTo(W / 2, 68);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(deg)).padStart(3, '0')}° ${compassName(deg)}`, W / 2, 82, 15, INK, 'center', 800);

  // Score + mission, top left.
  panel(ctx, 16, 14, 252, 86);
  text(ctx, 'SCORE', 32, 34, 12, '#9fc6c0', 'left', 800);
  text(ctx, s.score.toLocaleString('en-US'), 32, 58, 27, AMBER, 'left', 900);
  text(ctx, s.combo > 1 ? `COMBO ×${s.combo}` : s.drops ? `${s.hits}/${s.drops} drops on target` : 'no drops yet', 32, 84, 13, '#bfe3dd', 'left', 700);
  text(ctx, s.difficulty.name, 252, 34, 12, '#9fc6c0', 'right', 700);

  // Mission panel, top right: fronts remaining with intensity pips.
  const mission = MISSIONS[s.missionIndex];
  panel(ctx, W - 330, 14, 314, 52 + s.fires.length * 21);
  text(ctx, mission.name, W - 314, 36, 14.5, AMBER, 'left', 900);
  s.fires.forEach((f, i) => {
    const y = 60 + i * 21;
    text(ctx, f.out ? '✓' : '🔥', W - 314, y, 12, f.out ? '#9fe8b0' : '#ff9a4d', 'left', 800);
    text(ctx, f.name, W - 292, y, 12.5, f.out ? '#7fa89b' : INK, 'left', 600);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(W - 104, y - 4, 76, 8);
    ctx.fillStyle = f.out ? '#3f9e5f' : f.intensity > 78 ? '#ff4444' : '#ff8a2a';
    ctx.fillRect(W - 104, y - 4, 76 * (f.out ? 1 : f.intensity / 100), 8);
  });

  // Flight instruments, left: airspeed + altitude tapes, lit.
  panel(ctx, 16, 300, 148, 196);
  text(ctx, 'AIRSPEED', 90, 322, 11, '#9fc6c0', 'center', 800);
  text(ctx, String(Math.round(p.knots)), 90, 352, 38, p.stalled ? '#ff5544' : INK, 'center', 900);
  text(ctx, 'knots', 90, 378, 12, '#9fc6c0', 'center', 700);
  ctx.strokeStyle = 'rgba(255,184,77,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(32, 394); ctx.lineTo(148, 394); ctx.stroke();
  text(ctx, 'ALTITUDE', 90, 410, 11, '#9fc6c0', 'center', 800);
  text(ctx, Math.round(p.alt * 3.281).toLocaleString('en-US'), 90, 440, 34, INK, 'center', 900);
  text(ctx, 'feet', 90, 466, 12, '#9fc6c0', 'center', 700);
  const groundFt = Math.round((p.alt - elevation(p.x, p.y)) * 3.281);
  text(ctx, `${groundFt} ft above ground`, 90, 484, 11, groundFt < 120 ? '#ffb84d' : '#7fa89b', 'center', 700);

  // Tank / fuel / hull / throttle, bottom left.
  panel(ctx, 16, H - 148, 316, 132);
  bar(ctx, 30, H - 132, 288, 20, p.tank / tankMax(s), '#35b6d9', 'TANK', `${Math.round(p.tank)} hL`);
  bar(ctx, 30, H - 102, 288, 20, p.fuel / PLANE.fuelMax, p.fuel < 22 ? '#ff5544' : '#ffb84d', 'FUEL', `${Math.round(p.fuel)}%`);
  bar(ctx, 30, H - 72, 288, 20, p.hull / hullMax(s), p.hull < 30 ? '#ff5544' : '#5fd68a', 'HULL', `${Math.round(p.hull)}`);
  bar(ctx, 30, H - 42, 288, 16, p.throttle, '#e8e2d2', 'THR', `${Math.round(p.throttle * 100)}%`);

  // Wind + target arrow, bottom centre-left of minimap.
  const windDeg = Math.round(((s.wind.dir * 180 / Math.PI) % 360 + 360) % 360);
  panel(ctx, W - 330, H - 196, 150, 66);
  text(ctx, 'MONSOON WIND', W - 255, H - 178, 11, '#9fc6c0', 'center', 800);
  text(ctx, `${compassName(windDeg)} ${Math.round(s.wind.speed + s.wind.gust)} kt`, W - 255, H - 154, 19, INK, 'center', 900);
  const target = targetFire(s);
  if (target) {
    const bearing = Math.atan2(target.fire.x - p.x, -(target.fire.y - p.y));
    let rel = bearing - p.heading;
    while (rel > Math.PI) rel -= TAU;
    while (rel < -Math.PI) rel += TAU;
    ctx.save();
    ctx.translate(W - 255, H - 118);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${(target.dist / 1000).toFixed(1)} km to front`, W - 255, H - 96, 12, '#ffd34d', 'center', 700);
  }

  drawMinimap(ctx, s);

  // Centre reticle + predicted splash marker.
  ctx.strokeStyle = 'rgba(255,211,77,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, 330, 17, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 30, 330); ctx.lineTo(W / 2 - 10, 330);
  ctx.moveTo(W / 2 + 10, 330); ctx.lineTo(W / 2 + 30, 330);
  ctx.moveTo(W / 2, 300); ctx.lineTo(W / 2, 320);
  ctx.stroke();
  if (p.tank >= 8 && s.screen === 'fly' && !p.scooping) {
    const pred = dropPrediction(s);
    const pt = cam.project(pred.x, pred.y, elevation(pred.x, pred.y) + 2);
    if (pt && pt.y < H - 30) {
      ctx.strokeStyle = '#53e0ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, 30, 11, 0, 0, TAU); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pt.x - 9, pt.y - 5); ctx.lineTo(pt.x + 9, pt.y + 5);
      ctx.moveTo(pt.x + 9, pt.y - 5); ctx.lineTo(pt.x - 9, pt.y + 5);
      ctx.stroke();
      text(ctx, 'DROP', pt.x, pt.y + 22, 11, '#53e0ff', 'center', 800);
    }
  }

  // Warnings + message line.
  const warnings = [];
  if (p.stalled) warnings.push('STALL — nose down, add throttle');
  if (p.fuel < 20 && p.fuel > 0) warnings.push('LOW FUEL — Danau Tirta strip');
  if (s.fires.some((f) => !f.out && f.intensity > 84)) warnings.push('A FRONT IS ABOUT TO TAKE ITS VILLAGE');
  if (warnings.length && (s.t % 1) < 0.72) {
    panel(ctx, W / 2 - 260, 104, 520, 34, 8);
    text(ctx, '⚠ ' + warnings[0], W / 2, 121, 15, '#ff7a6b', 'center', 900);
  }
  if (s.messageTimer > 0 && s.message) {
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    const w = Math.min(880, ctx.measureText(s.message).width + 44);
    panel(ctx, W / 2 - w / 2, H - 58, w, 40, 10);
    text(ctx, s.message, W / 2, H - 38, 16, INK, 'center', 700);
  }
  if (p.scooping) text(ctx, 'SCOOPING…', W / 2, 392, 17, '#53e0ff', 'center', 900);
  if (p.onStrip) text(ctx, 'ON THE STRIP — REFUELLING + REPAIRING', W / 2, 392, 16, '#9fe8b0', 'center', 900);
}

function drawMinimap(ctx, s) {
  const cx = W - 96, cy = H - 96, r = 78;
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, TAU);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  ctx.fillStyle = '#1d6f83'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const map = (x, y) => [cx + (x / 2500) * r, cy + ((y + 120) / 2500) * r];
  // Island blob + volcano.
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.88, r * 0.92, 0, 0, TAU);
  ctx.fillStyle = '#4d8a4a'; ctx.fill();
  const [vx, vy] = map(WORLD.volcano.x, WORLD.volcano.y);
  ctx.beginPath(); ctx.arc(vx, vy, 13, 0, TAU);
  ctx.fillStyle = '#8a7a68'; ctx.fill();
  ctx.beginPath(); ctx.arc(vx, vy, 5, 0, TAU);
  ctx.fillStyle = '#35b6d9'; ctx.fill();
  for (const lake of LAKES) {
    const [lx, ly] = map(lake.x, lake.y);
    ctx.beginPath();
    ctx.ellipse(lx, ly, (lake.rx / 2500) * r, (lake.ry / 2500) * r, 0, 0, TAU);
    ctx.fillStyle = '#35b6d9'; ctx.fill();
  }
  // Rain cell.
  const [rx2, ry2] = map(s.rainCell.x, s.rainCell.y);
  ctx.beginPath(); ctx.arc(rx2, ry2, (s.rainCell.r / 2500) * r, 0, TAU);
  ctx.fillStyle = 'rgba(160,200,230,0.4)'; ctx.fill();
  // Fires pulse.
  for (const f of s.fires) {
    const [fx2, fy2] = map(f.x, f.y);
    ctx.beginPath(); ctx.arc(fx2, fy2, f.out ? 3 : 4.5 + Math.sin(s.t * 5) * 1.4, 0, TAU);
    ctx.fillStyle = f.out ? '#5fd68a' : '#ff5a26'; ctx.fill();
  }
  // Plane arrow.
  const [px, py] = map(s.plane.x, s.plane.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(s.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', cx, cy - r - 13, 12, INK, 'center', 900);
}

// ---- screens ---------------------------------------------------------------

function button(ctx, rect, label, active = false, size = 19) {
  ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fillStyle = active ? '#f26d21' : 'rgba(8,34,40,0.85)';
  ctx.fill();
  ctx.strokeStyle = active ? '#ffd34d' : PANEL_EDGE;
  ctx.lineWidth = active ? 2.5 : 1.5;
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, size, active ? '#ffffff' : INK, 'center', 900);
}

function drawTitle(ctx, s) {
  // Title block over the live island; plane and HUD stay in frame.
  panel(ctx, 240, 62, 800, 316, 18);
  text(ctx, 'TIRTA', W / 2, 132, 84, '#ffffff', 'center', 900);
  text(ctx, 'WATER-BOMBER OF THE VOLCANO LAKES', W / 2, 190, 23, AMBER, 'center', 900);
  text(ctx, 'Six scoop lakes · twelve fire fronts · one seaplane between the villages and the burn.', W / 2, 224, 16.5, INK, 'center', 600);
  text(ctx, 'Skim a lake to fill the belly tank, climb through monsoon gusts, and drop', W / 2, 254, 16, '#cfe8e2', 'center', 600);
  text(ctx, 'on the gold ring before each front reaches its village.', W / 2, 278, 16, '#cfe8e2', 'center', 600);
  const lines = [
    '← → / A D  bank & turn        ↑ ↓  climb / descend        W / S  throttle',
    'SPACE or CLICK  drop water        mouse steers · wheel = throttle',
    'Land slow on the Danau Tirta buoy strip to refuel + repair',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, 308 + i * 24, 15, '#9fc6c0', 'center', 700));
  // Difficulty + start.
  const names = ['Calm Season', 'Fire Season', 'Monsoon Fury'];
  UI.difficulty.forEach((rect, i) => button(ctx, rect, `${i + 1} · ${names[i]}`, s.difficultyIndex === i, 16));
  button(ctx, UI.start, '▶  TAKE OFF  (Enter)', true, 21);
  text(ctx, 'H help · M mute · P pause', W / 2, 676, 13, 'rgba(244,234,210,0.85)', 'center', 700);
}

function drawHelp(ctx) {
  panel(ctx, 290, 84, 700, 552, 18);
  text(ctx, 'HOW TO FLY THE KAKATUA', W / 2, 126, 30, AMBER, 'center', 900);
  const rows = [
    ['Bank / turn', '← →  or  A / D  (or move the mouse)'],
    ['Climb / descend', '↑ / ↓  (arcade style: up climbs)'],
    ['Throttle', 'W / S, Shift / Ctrl, or mouse wheel'],
    ['Drop water', 'SPACE or click — watch the blue DROP marker'],
    ['Scoop', 'Skim any lake low (under ~85 ft) at 70–150 kt'],
    ['Refuel / repair', 'Settle slow on the orange buoy strip, Danau Tirta'],
    ['Pause / mute', 'P  ·  M'],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, 340, 172 + i * 36, 16, INK, 'left', 800);
    text(ctx, b, 560, 172 + i * 36, 15.5, '#cfe8e2', 'left', 600);
  });
  text(ctx, 'Fire fronts grow every second and end the run at 100%. A full tank', W / 2, 442, 15.5, '#cfe8e2', 'center', 600);
  text(ctx, 'dropped in the gold ring knocks a front down hard; partial loads', W / 2, 466, 15.5, '#cfe8e2', 'center', 600);
  text(ctx, 'still help. The drifting rain cell douses whatever it covers —', W / 2, 490, 15.5, '#cfe8e2', 'center', 600);
  text(ctx, 'use it. Between missions, pick one refit from the ground crew.', W / 2, 514, 15.5, '#cfe8e2', 'center', 600);
  text(ctx, 'The crater lake (Danau Kawah) is the closest scoop to the high fires —', W / 2, 552, 15, AMBER, 'center', 700);
  text(ctx, 'but it sits at 1,220 ft in thin, gusty air. Press H or Enter to fly.', W / 2, 576, 15, AMBER, 'center', 700);
}

function drawUpgrade(ctx, s) {
  panel(ctx, 150, 120, 980, 150, 18);
  text(ctx, 'ALL FRONTS OUT — THE VALLEY BREATHES', W / 2, 168, 32, '#9fe8b0', 'center', 900);
  text(ctx, `Score ${s.score.toLocaleString('en-US')} · the ground crew can fit ONE refit before the next mission. Press 1–3 or click.`, W / 2, 212, 16.5, INK, 'center', 600);
  text(ctx, MISSIONS[s.missionIndex + 1].name + ' is next.', W / 2, 242, 16, AMBER, 'center', 800);
  s.upgradeChoices.forEach((u, i) => {
    const rect = UI.upgrade[i];
    panel(ctx, rect.x, rect.y, rect.w, rect.h, 16);
    text(ctx, String(i + 1), rect.x + rect.w / 2, rect.y + 42, 34, AMBER, 'center', 900);
    text(ctx, u.name, rect.x + rect.w / 2, rect.y + 92, 21, '#ffffff', 'center', 900);
    // Wrap the description by hand into two centred lines.
    const words = u.desc.split(' ');
    let line1 = '', line2 = '';
    for (const w of words) {
      if ((line1 + ' ' + w).trim().length <= 30) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    }
    text(ctx, line1, rect.x + rect.w / 2, rect.y + 132, 15, '#cfe8e2', 'center', 600);
    text(ctx, line2, rect.x + rect.w / 2, rect.y + 156, 15, '#cfe8e2', 'center', 600);
  });
}

function drawEnd(ctx, s) {
  const won = s.screen === 'win';
  panel(ctx, 290, 130, 700, 400, 18);
  text(ctx, won ? 'THE RAINS CAME' : 'THE ISLAND BURNS ON', W / 2, 196, 40, won ? '#9fe8b0' : '#ff7a6b', 'center', 900);
  text(ctx, won
    ? 'Every front is out. The Kakatua settles onto Danau Tirta as the monsoon breaks over the crater.'
    : (s.loseReason || 'The run ended.'), W / 2, 248, 16, INK, 'center', 600);
  const mins = Math.floor(s.stats.time / 60), secs = Math.floor(s.stats.time % 60);
  const rows = [
    ['Final score', s.score.toLocaleString('en-US')],
    ['Villages saved', String(s.stats.villagesSaved)],
    ['Drops on target', `${s.hits} / ${s.drops}`],
    ['Water dropped', `${Math.round(s.stats.waterDropped)} hL`],
    ['Time aloft', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Refits fitted', s.upgrades.length ? s.upgrades.join(', ') : 'none'],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, 430, 300 + i * 32, 16, '#9fc6c0', 'left', 700);
    text(ctx, b, 850, 300 + i * 32, 16, INK, 'right', 800);
  });
  button(ctx, UI.restart, '↻  FLY AGAIN  (R / Enter)', true, 19);
}

function drawPause(ctx) {
  panel(ctx, 440, 220, 400, 330, 18);
  text(ctx, 'PAUSED', W / 2, 282, 38, AMBER, 'center', 900);
  text(ctx, 'The fires wait for no one — except now.', W / 2, 326, 15, '#cfe8e2', 'center', 600);
  button(ctx, UI.resume, '▶  RESUME  (P)', true, 18);
  button(ctx, UI.restart, '↻  RESTART  (R)', false, 18);
}

// ---- frame -----------------------------------------------------------------

export function render(ctx, s) {
  const cam = makeCamera(s);
  ctx.save();
  if (s.shake > 0) {
    ctx.translate((Math.sin(s.t * 61) * 9) * s.shake, (Math.cos(s.t * 53) * 7) * s.shake);
  }
  drawSky(ctx, s, cam);
  drawTerrain(ctx, s, cam);
  drawObjects(ctx, s, cam);
  drawPlane(ctx, s);
  ctx.restore();

  // Vignette for depth.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,20,28,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  drawHud(ctx, s, cam);
  if (s.screen === 'title') drawTitle(ctx, s);
  else if (s.screen === 'help') drawHelp(ctx);
  else if (s.screen === 'upgrade') drawUpgrade(ctx, s);
  else if (s.screen === 'pause') drawPause(ctx);
  else if (s.screen === 'win' || s.screen === 'lose') drawEnd(ctx, s);
}

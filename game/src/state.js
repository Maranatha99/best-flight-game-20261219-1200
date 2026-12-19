// Game state and simulation: flight model, scoop-and-drop loop, fire
// spread, wind gusts, fuel/hull, missions, score and upgrades.
// Rendering reads this state; input writes control intents into it.

import { DIFFICULTIES, FIRES, MISSIONS, PLANE, UPGRADES, WORLD } from './config.js';
import { elevation, lakeAt } from './world.js';
import { clamp, makeRng, angleDelta, TAU } from './random.js';

export function newGame(difficultyIndex = 1, seed = 20261219) {
  const s = {
    screen: 'title',            // title | help | fly | pause | upgrade | win | lose
    difficulty: DIFFICULTIES[difficultyIndex],
    difficultyIndex,
    t: 0,
    rng: makeRng(seed),
    missionIndex: 0,
    score: 0,
    combo: 0, comboTimer: 0,
    drops: 0, hits: 0, scoops: 0,
    upgrades: [],               // ids taken
    upgradeChoices: [],
    message: '', messageTimer: 0,
    shake: 0,
    plane: null,
    fires: [],
    particles: [],              // spray, splash, smoke, embers, rain streaks
    dropsInFlight: [],          // falling water loads
    wind: { dir: 0.6, speed: 6, gust: 0 },
    rainCell: { x: 900, y: -1400, r: 420 }, // monsoon cell drifts over the island
    stats: { time: 0, waterDropped: 0, villagesSaved: 0 },
  };
  resetPlane(s);
  startMission(s, 0, true);
  return s;
}

export function resetPlane(s) {
  s.plane = {
    x: -760, y: 980, alt: 190,        // south of Danau Tirta, heading north
    heading: 0.12, bank: 0, pitch: 0, // radians; pitch > 0 climbs
    knots: 118, throttle: 0.62,
    tank: 0, fuel: PLANE.fuelMax, hull: PLANE.hullMax,
    scooping: false, onStrip: false, stalled: false,
    propPhase: 0,
  };
}

export const hasUpgrade = (s, id) => s.upgrades.includes(id);
export const tankMax = (s) => PLANE.tankMax * (hasUpgrade(s, 'tank') ? 1.45 : 1);
export const hullMax = (s) => PLANE.hullMax + (hasUpgrade(s, 'hull') ? 40 : 0);

export function startMission(s, index, silent = false) {
  s.missionIndex = index;
  const m = MISSIONS[index];
  s.fires = m.fires.map((fi, i) => ({
    ...FIRES[fi], id: fi,
    intensity: 36 + s.rng() * 22 + i * 3,   // 0..100, out at <= 0
    radius: 95 + s.rng() * 45,
    phase: s.rng() * TAU,
    out: false,
  }));
  s.wind.dir = s.rng() * TAU;
  if (!silent) say(s, `${m.name} — ${m.brief}`, 6);
}

export function say(s, text, seconds = 3.5) {
  s.message = text;
  s.messageTimer = seconds;
}

export const activeFires = (s) => s.fires.filter((f) => !f.out);

// Nearest burning front — the target ring and HUD arrow track it.
export function targetFire(s) {
  let best = null, bestD = Infinity;
  for (const f of s.fires) {
    if (f.out) continue;
    const d = Math.hypot(f.x - s.plane.x, f.y - s.plane.y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best ? { fire: best, dist: bestD } : null;
}

// Predicted splash point if the load is released now (ballistic fall
// from belly height, carried by plane velocity and wind drift).
export function dropPrediction(s) {
  const p = s.plane;
  const ground = elevation(p.x, p.y);
  const fall = Math.sqrt(Math.max(0, 2 * (p.alt - ground)) / 9.8);
  const v = p.knots * 0.514; // knots -> m/s
  const drift = hasUpgrade(s, 'sight') ? 1 : 0.55;
  return {
    x: p.x + Math.sin(p.heading) * v * fall + Math.sin(s.wind.dir) * s.wind.speed * fall * drift,
    y: p.y - Math.cos(p.heading) * v * fall - Math.cos(s.wind.dir) * s.wind.speed * fall * drift,
    fall,
  };
}

export function releaseDrop(s) {
  const p = s.plane;
  if (s.screen !== 'fly' || p.tank < 8) {
    if (s.screen === 'fly') say(s, 'Tank nearly empty — skim a lake to scoop.', 2.5);
    return false;
  }
  const amount = p.tank;
  p.tank = 0;
  s.drops++;
  s.stats.waterDropped += amount;
  const pred = dropPrediction(s);
  s.dropsInFlight.push({
    x: p.x, y: p.y, alt: p.alt - 6,
    vx: Math.sin(p.heading) * p.knots * 0.514,
    vy: -Math.cos(p.heading) * p.knots * 0.514,
    vz: 0, amount, tx: pred.x, ty: pred.y,
  });
  return true;
}

function splash(s, drop) {
  const ground = elevation(drop.x, drop.y);
  spawnParticles(s, drop.x, drop.y, ground + 4, 90, 'splash', 130);
  let bestHit = 0;
  for (const f of s.fires) {
    if (f.out) continue;
    const d = Math.hypot(f.x - drop.x, f.y - drop.y);
    const reach = f.radius + 90;
    if (d < reach) {
      const strength = (drop.amount / PLANE.tankMax) * 62 * (1 - d / reach * 0.75);
      f.intensity -= strength;
      bestHit = Math.max(bestHit, strength);
      spawnParticles(s, f.x, f.y, elevation(f.x, f.y) + 10, 50, 'steam', 90);
      if (f.intensity <= 0) {
        f.out = true;
        s.combo++;
        s.comboTimer = 14;
        const points = Math.round((600 + s.combo * 250) * s.difficulty.scoreMul);
        s.score += points;
        s.stats.villagesSaved++;
        say(s, `${f.name} OUT — ${f.village} saved  +${points}${s.combo > 1 ? `  (combo ×${s.combo})` : ''}`, 4.5);
      }
    }
  }
  if (bestHit > 6) {
    s.hits++;
    const points = Math.round(bestHit * 6 * s.difficulty.scoreMul);
    s.score += points;
    if (activeFires(s).length) say(s, `Direct hit — front knocked down  +${points}`, 2.6);
  } else {
    s.combo = 0;
    say(s, 'Splash missed the front. Lead the reticle into the ring.', 2.6);
  }
}

export function spawnParticles(s, x, y, alt, n, kind, spread) {
  for (let i = 0; i < n; i++) {
    if (s.particles.length > 1400) s.particles.shift();
    const a = s.rng() * TAU, r = s.rng() * spread;
    s.particles.push({
      x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alt: alt + s.rng() * 14,
      vx: (s.rng() - 0.5) * 26, vy: (s.rng() - 0.5) * 26,
      vz: kind === 'smoke' ? 9 + s.rng() * 8 : kind === 'steam' ? 14 + s.rng() * 12 : 22 + s.rng() * 30,
      life: 0, maxLife: kind === 'smoke' ? 5 + s.rng() * 4 : 1.1 + s.rng() * 1.3,
      kind, size: 3 + s.rng() * 7,
    });
  }
}

// One simulation step. `input` = {bank, pitch, throttleDelta, drop,
// mouseBank, mousePitch} with axes in -1..1 (see input.js).
export function update(s, dt, input) {
  s.t += dt;
  if (s.messageTimer > 0) s.messageTimer -= dt;
  updateParticles(s, dt);
  if (s.screen !== 'fly') return;
  s.stats.time += dt;
  const p = s.plane;
  const m = MISSIONS[s.missionIndex];
  const diff = s.difficulty;

  // --- wind: steady monsoon flow plus slow gusts that shove the plane
  s.wind.speed = m.wind * diff.windMul * (0.75 + 0.45 * Math.sin(s.t * 0.23) + 0.3 * Math.sin(s.t * 0.71 + 2));
  s.wind.gust = Math.max(0, Math.sin(s.t * 0.9) - 0.55) * m.gust * diff.windMul;
  const windPush = (s.wind.speed + s.wind.gust) * dt;
  p.x += Math.sin(s.wind.dir) * windPush * 0.55;
  p.y -= Math.cos(s.wind.dir) * windPush * 0.55;

  // --- flight model (arcade, forgiving, readable)
  const bankTarget = clamp(input.bank + (input.mouseBank || 0), -1, 1) * 0.95;
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.2);
  const pitchTarget = clamp(input.pitch + (input.mousePitch || 0), -1, 1) * 0.42;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.6);
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  const thrust = hasUpgrade(s, 'engine') ? 1.18 : 1;
  const targetKnots = (52 + p.throttle * 128 * thrust) - Math.sin(p.pitch) * 46 - (p.tank / tankMax(s)) * 9;
  p.knots += (targetKnots - p.knots) * Math.min(1, dt * 0.55);
  p.knots = clamp(p.knots, 34, PLANE.maxKnots * thrust);
  p.stalled = p.knots < PLANE.stallKnots && p.alt > elevation(p.x, p.y) + 30;

  const turnRate = Math.tan(p.bank) * 0.42 * clamp(p.knots / 110, 0.55, 1.25);
  p.heading = (p.heading + turnRate * dt + TAU) % TAU;
  const v = p.knots * 0.514;
  p.x += Math.sin(p.heading) * v * dt;
  p.y -= Math.cos(p.heading) * v * dt;
  let climb = Math.sin(p.pitch) * v * 0.62 * thrust;
  if (p.stalled) climb -= 26;
  p.alt += climb * dt;
  p.propPhase += dt * (14 + p.throttle * 46);

  // Soft world edge: the monsoon wall turns you back.
  const dCentre = Math.hypot(p.x, p.y + 120);
  if (dCentre > 2650) {
    const back = Math.atan2(-p.x, p.y + 120);
    p.heading += angleDelta(p.heading, back) * dt * 1.4;
    say(s, 'Monsoon wall — turning back to the island.', 2);
  }
  p.alt = Math.min(p.alt, 980);

  // --- ground, water, scoop, strip
  const ground = elevation(p.x, p.y);
  const lake = lakeAt(p.x, p.y);
  const surface = lake ? lake.level : Math.max(ground, 0);
  const heightAbove = p.alt - surface;
  p.scooping = false;
  p.onStrip = false;

  if (lake && heightAbove < 26 && p.knots > 68 && p.knots < 150) {
    // Skim: pontoons bite, tank fills, spray flies, speed bleeds.
    p.scooping = true;
    const rate = (hasUpgrade(s, 'scoop') ? 46 : 27) * clamp(1 - Math.abs(heightAbove - 12) / 22, 0.25, 1);
    const before = p.tank;
    p.tank = Math.min(tankMax(s), p.tank + rate * dt);
    p.knots -= dt * 5.5;
    p.alt += (surface + 13 - p.alt) * Math.min(1, dt * 2.2);
    if (s.rng() < 0.85) spawnParticles(s, p.x, p.y, surface + 2, 3, 'spray', 26);
    if (before < tankMax(s) && p.tank >= tankMax(s)) {
      s.scoops++;
      say(s, `Tank full over ${lake.name} — climb and drop on the ring.`, 3);
    }
  } else if (lake && heightAbove <= 9 && p.knots <= 86) {
    // Settled on the water. On the buoy strip: fuel + repairs.
    p.alt = surface + 7;
    p.knots = Math.max(0, p.knots - dt * 26);
    const strip = WORLD.strip;
    const nearStrip = Math.hypot(p.x - strip.x, p.y - strip.y) < 380;
    if (nearStrip) {
      p.onStrip = true;
      const crew = hasUpgrade(s, 'crew') ? 2 : 1;
      p.fuel = Math.min(PLANE.fuelMax, p.fuel + dt * 13 * crew);
      p.hull = Math.min(hullMax(s), p.hull + dt * 9 * crew);
      if (p.fuel >= PLANE.fuelMax && p.hull >= hullMax(s)) say(s, 'Fuelled and patched. Throttle up (W) to take off.', 2.5);
    }
  } else if (heightAbove < 10) {
    // Terrain strike: bounce, damage scaled by sink and speed.
    const impact = clamp((10 - heightAbove) * 1.6 + Math.max(0, -climb) * 0.55, 4, 42);
    p.hull -= impact;
    p.alt = surface + 16;
    p.pitch = Math.max(p.pitch, 0.16);
    p.knots *= 0.82;
    s.shake = Math.min(1, s.shake + 0.7);
    say(s, lake ? 'Hard water! Hull damaged.' : 'Terrain strike! Hull damaged.', 3);
    spawnParticles(s, p.x, p.y, surface + 4, 36, 'splash', 60);
  }

  // --- fuel
  if (!p.onStrip) p.fuel -= dt * (0.32 + p.throttle * 0.85) * diff.fuelMul;
  if (p.fuel <= 0) {
    p.fuel = 0;
    p.throttle = Math.max(0, p.throttle - dt * 0.4);
    if (heightAbove < 24) return lose(s, 'Out of fuel over the island. The strip on Danau Tirta was the lifeline.');
    say(s, 'FUEL EMPTY — glide to Danau Tirta strip!', 2);
  }
  if (p.hull <= 0) return lose(s, 'The Kakatua broke up. The island crews will fish her out of the lake.');

  // --- falling water
  for (let i = s.dropsInFlight.length - 1; i >= 0; i--) {
    const d = s.dropsInFlight[i];
    d.vz -= 9.8 * dt * 2.6; // slightly heroic gravity, reads better
    d.x += (d.vx + Math.sin(s.wind.dir) * s.wind.speed * 0.8) * dt;
    d.y += (d.vy - Math.cos(s.wind.dir) * s.wind.speed * 0.8) * dt;
    d.alt += d.vz * dt;
    if (s.rng() < 0.9) spawnParticles(s, d.x, d.y, d.alt, 2, 'droplet', 16);
    if (d.alt <= elevation(d.x, d.y) + 3) {
      splash(s, d);
      s.dropsInFlight.splice(i, 1);
    }
  }

  // --- fires grow, breathe smoke, and rain cell drifts
  const rain = s.rainCell;
  rain.x += Math.sin(s.wind.dir) * dt * 14;
  rain.y -= Math.cos(s.wind.dir) * dt * 14;
  if (Math.hypot(rain.x, rain.y) > 2400) { rain.x = -Math.sin(s.wind.dir) * 2000; rain.y = Math.cos(s.wind.dir) * 2000; }
  for (const f of s.fires) {
    if (f.out) continue;
    const rained = Math.hypot(f.x - rain.x, f.y - rain.y) < rain.r;
    f.intensity = clamp(f.intensity + dt * m.spread * diff.spreadMul * (rained ? -1.6 : 1), 0, 100);
    f.radius = 80 + f.intensity * 0.85;
    if (s.rng() < f.intensity / 130) {
      spawnParticles(s, f.x, f.y, elevation(f.x, f.y) + 16, 2, 'smoke', f.radius * 0.7);
    }
    if (f.intensity >= 100) {
      return lose(s, `${f.name} reached ${f.village}. The front was left too long.`);
    }
  }
  if (s.comboTimer > 0) { s.comboTimer -= dt; if (s.comboTimer <= 0) s.combo = 0; }
  s.shake = Math.max(0, s.shake - dt * 1.8);

  // --- mission complete?
  if (activeFires(s).length === 0) {
    if (s.missionIndex >= MISSIONS.length - 1) {
      s.screen = 'win';
      s.score += Math.round((p.hull + p.fuel) * 10 * diff.scoreMul);
    } else {
      const pool = UPGRADES.filter((u) => !hasUpgrade(s, u.id));
      s.upgradeChoices = [];
      while (s.upgradeChoices.length < Math.min(3, pool.length)) {
        const pick = pool[Math.floor(s.rng() * pool.length)];
        if (!s.upgradeChoices.includes(pick)) s.upgradeChoices.push(pick);
      }
      s.screen = 'upgrade';
    }
  }
}

function updateParticles(s, dt) {
  for (let i = s.particles.length - 1; i >= 0; i--) {
    const pt = s.particles[i];
    pt.life += dt;
    if (pt.life > pt.maxLife) { s.particles.splice(i, 1); continue; }
    pt.x += (pt.vx + Math.sin(s.wind.dir) * s.wind.speed * 0.7) * dt;
    pt.y += (pt.vy - Math.cos(s.wind.dir) * s.wind.speed * 0.7) * dt;
    pt.alt += pt.vz * dt;
    if (pt.kind === 'splash' || pt.kind === 'spray' || pt.kind === 'droplet') pt.vz -= 34 * dt;
    if (pt.kind === 'smoke' || pt.kind === 'steam') { pt.vz *= 1 - dt * 0.25; pt.size += dt * 9; }
  }
}

function lose(s, reason) {
  s.screen = 'lose';
  s.loseReason = reason;
}

export function chooseUpgrade(s, index) {
  const pick = s.upgradeChoices[index];
  if (!pick) return;
  s.upgrades.push(pick.id);
  if (pick.id === 'hull') s.plane.hull = hullMax(s);
  startMission(s, s.missionIndex + 1);
  s.screen = 'fly';
  say(s, `${pick.name} fitted. ${MISSIONS[s.missionIndex].name}`, 5);
}

export function restart(s) {
  const fresh = newGame(s.difficultyIndex);
  Object.assign(s, fresh);
  s.screen = 'fly';
  say(s, `${MISSIONS[0].name} — skim Danau Tirta to fill the tank.`, 5);
}

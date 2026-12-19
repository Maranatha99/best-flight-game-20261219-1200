// Deterministic screenshot scenes (?shot=cover|title|scoop|drop).
// Each poses a real game state mid-action — same simulation, same
// renderer, fixed seed and clock — so the screenshots are honest frames
// of the game itself, never composites.

import { newGame, spawnParticles, startMission } from './state.js';
import { elevation } from './world.js';

function pose(s, { x, y, alt, heading, bank, pitch, knots, throttle, tank, fuel, hull, score, combo }) {
  Object.assign(s.plane, { x, y, alt, heading, bank, pitch, knots, throttle, tank, fuel, hull });
  s.score = score;
  s.combo = combo;
  s.t = 12.34; // fixed clock: flames, glints and blink lights are stable
  s.messageTimer = 0;
  return s;
}

export function shotState(name) {
  const s = newGame(1, 20261219);

  if (name === 'title') {
    // Title over the home lake, volcano and a smoke column ahead.
    pose(s, {
      x: -760, y: 1080, alt: 300, heading: 0.18, bank: 0.14, pitch: 0.03,
      knots: 124, throttle: 0.66, tank: 0, fuel: 100, hull: 100, score: 0, combo: 0,
    });
    s.screen = 'title';
    return s;
  }

  if (name === 'scoop') {
    // Low skim across Danau Tirta toward the buoy strip, spray flying,
    // tank three-quarters full, Pine Ridge smoke on the horizon.
    startMission(s, 0, true);
    pose(s, {
      x: -600, y: 790, alt: 24, heading: -0.52, bank: -0.12, pitch: 0.02,
      knots: 112, throttle: 0.78, tank: 74, fuel: 88, hull: 96, score: 2450, combo: 1,
    });
    s.screen = 'fly';
    s.drops = 3; s.hits = 3;
    s.rainCell = { x: 1600, y: -1500, r: 420 };
    s.plane.scooping = true;
    spawnParticles(s, s.plane.x, s.plane.y + 30, 14, 70, 'spray', 60);
    s.message = 'Tank filling over Danau Tirta — hold the skim…';
    s.messageTimer = 9;
    return s;
  }

  if (name === 'drop') {
    // Banking drop run on the Terrace Edge Fire: cascade falling,
    // steam bursting, combo alive, terraces and Danau Sari below.
    startMission(s, 1, true);
    s.fires[0].out = true;
    s.fires[3].intensity = 34;
    s.rainCell = { x: -1700, y: 1400, r: 420 };
    pose(s, {
      x: -10, y: 610, alt: 262, heading: 0.48, bank: 0.3, pitch: -0.06,
      knots: 138, throttle: 0.72, tank: 0, fuel: 71, hull: 88, score: 9875, combo: 2,
    });
    s.screen = 'fly';
    s.drops = 5; s.hits = 4;
    s.dropsInFlight.push({
      x: 205, y: 425, alt: 175, vx: 24, vy: -52, vz: -18,
      amount: 100, tx: 330, ty: 210,
    });
    spawnParticles(s, 330, 210, elevation(330, 210) + 14, 60, 'steam', 90);
    s.message = 'Direct hit — front knocked down  +412';
    s.messageTimer = 9;
    return s;
  }

  // cover (default): the money shot. Banking over the terraces toward
  // Pine Ridge Front with the volcano and crater lake beyond, tank full,
  // gold target ring ahead, full HUD and mission panel lit.
  startMission(s, 0, true);
  s.fires[0].intensity = 64; // Pine Ridge Front, dead ahead
  s.fires[2].out = true; // Coffee Slope already saved — combo alive
  s.rainCell = { x: 1500, y: -1600, r: 420 };
  pose(s, {
    x: -240, y: 580, alt: 272, heading: -0.14, bank: 0.22, pitch: 0.04,
    knots: 142, throttle: 0.8, tank: 100, fuel: 82, hull: 94, score: 12450, combo: 2,
  });
  s.screen = 'fly';
  s.drops = 7; s.hits = 6;
  s.message = 'Tank full over Danau Tirta — climb and drop on the ring.';
  s.messageTimer = 9;
  return s;
}

export const SHOT_NAMES = ['cover', 'title', 'scoop', 'drop'];
